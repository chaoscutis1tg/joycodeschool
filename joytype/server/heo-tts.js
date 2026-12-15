// Endpoint TTS cho game "Heo Phú Hộ ver 2.1" (/heo-phu-ho/tts/ping & /heo-phu-ho/tts).
// - Khi Edge Neural TTS (vi-VN-HoaiMyNeural) khả dụng hoặc bật HEO_TTS_SERVER=true:
//   /heo-phu-ho/tts/ping trả { ok: true } để mọi trình duyệt dùng chung giọng server (có cache RAM).
// - Khi Edge Neural TTS bị chặn trên mạng hiện tại:
//   /heo-phu-ho/tts/ping trả { ok: false } để Edge/Safari ưu tiên giọng nữ bản địa ('local') 0ms,
//   còn Chrome dùng Google TTS ('gg') mượt qua <meta name="referrer" content="no-referrer">.

const CACHE_MAX = 200;
const cache = new Map(); // text -> Buffer (audio/mpeg)
let hoaiMyReady = false;

function putCache(key, buf) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, buf);
  if (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
}

function splitChunks(text, max = 180) {
  const parts = [];
  const raw = String(text || '').match(/[^.!?;:,]+[.!?;:,]*/g) || [String(text || '')];
  for (let c of raw) {
    c = c.trim();
    if (!c) continue;
    while (c.length > max) {
      const k = c.lastIndexOf(' ', max);
      parts.push(c.slice(0, k > 0 ? k : max));
      c = c.slice(k > 0 ? k + 1 : max).trim();
    }
    if (parts.length && (parts[parts.length - 1] + ' ' + c).length <= max) {
      parts[parts.length - 1] += ' ' + c;
    } else if (c) {
      parts.push(c);
    }
  }
  return parts;
}

async function synthHoaiMy(text, timeoutMs = 3500) {
  let pkg;
  try { pkg = require('edge-tts-universal'); } catch { return null; }
  const { EdgeTTS } = pkg;
  if (!EdgeTTS) return null;
  const job = (async () => {
    const tts = new EdgeTTS(text, 'vi-VN-HoaiMyNeural', { rate: '+8%', pitch: '+4Hz' });
    const res = await tts.synthesize();
    const buf = Buffer.from(await res.audio.arrayBuffer());
    return buf.length > 256 ? buf : null;
  })();
  const timer = new Promise(resolve => setTimeout(() => resolve(null), timeoutMs));
  try {
    return await Promise.race([job, timer]);
  } catch {
    return null;
  }
}

async function synthGoogleFallback(text) {
  const chunks = splitChunks(text, 180);
  const bufs = [];
  for (const c of chunks) {
    const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + encodeURIComponent(c);
    const r = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new Error('Google TTS HTTP ' + r.status);
    bufs.push(Buffer.from(await r.arrayBuffer()));
  }
  return bufs.length ? Buffer.concat(bufs) : null;
}

function attachHeoTts(app) {
  // Dò nền giọng HoaiMy khi khởi động (không chặn tiến trình mở cổng).
  setTimeout(async () => {
    const buf = await synthHoaiMy('Chào con!', 3500);
    if (buf) {
      hoaiMyReady = true;
      putCache('Chào con!', buf);
    }
  }, 200).unref();

  app.get('/heo-phu-ho/tts/ping', (req, res) => {
    const forceSrv = process.env.HEO_TTS_SERVER === 'true';
    res.set('Cache-Control', 'no-store');
    res.json({ ok: hoaiMyReady || forceSrv, engine: hoaiMyReady ? 'hoaimy' : (forceSrv ? 'google-proxy' : 'client') });
  });

  app.get('/heo-phu-ho/tts', async (req, res) => {
    const text = String(req.query.t || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!text) return res.status(400).end();

    const hit = cache.get(text);
    if (hit) {
      res.set({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' });
      return res.send(hit);
    }

    try {
      let buf = hoaiMyReady ? await synthHoaiMy(text, 4500) : null;
      if (!buf) {
        if (hoaiMyReady) hoaiMyReady = false;
        buf = await synthGoogleFallback(text);
      }
      if (!buf || !buf.length) return res.status(503).end();
      putCache(text, buf);
      res.set({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' });
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });
}

module.exports = attachHeoTts;

