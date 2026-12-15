// Máy chủ giọng đọc cô quản trò cho game "Heo Phú Hộ ver 2.2" (/heo-phu-ho/tts & /tts).
// - Bản ver 2.2 dùng thống nhất giọng đọc từ máy chủ (VO.eng() -> 'srv' khi tts/ping trả { ok: true }).
// - Ưu tiên Microsoft Edge Neural TTS (vi-VN-HoaiMyNeural), tự động dự phòng Google Vietnamese TTS.
// - Lưu cache 2 tầng: RAM (LRU) + đĩa (data/tts-cache/*.mp3) và hỗ trợ HTTP Byte-Range cho Safari/iOS.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CACHE_MAX = 300;
const CACHE_DIR = path.join(__dirname, '..', 'data', 'tts-cache');
const memCache = new Map(); // hash -> Buffer (audio/mpeg)
let hoaiMyReady = false;
let ttsAvailable = true;

try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
} catch {}

function keyHash(text) {
  return crypto.createHash('sha1').update('vi:' + text).digest('hex');
}

function getCached(hash) {
  if (memCache.has(hash)) {
    const buf = memCache.get(hash);
    memCache.delete(hash);
    memCache.set(hash, buf);
    return buf;
  }
  const file = path.join(CACHE_DIR, hash + '.mp3');
  try {
    if (fs.existsSync(file)) {
      const buf = fs.readFileSync(file);
      if (buf.length > 128) {
        putMemCache(hash, buf);
        return buf;
      }
    }
  } catch {}
  return null;
}

function putMemCache(hash, buf) {
  if (memCache.has(hash)) memCache.delete(hash);
  memCache.set(hash, buf);
  if (memCache.size > CACHE_MAX) {
    memCache.delete(memCache.keys().next().value);
  }
}

function saveCache(hash, buf) {
  putMemCache(hash, buf);
  const file = path.join(CACHE_DIR, hash + '.mp3');
  fs.promises.writeFile(file, buf).catch(() => {});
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

function sendAudio(req, res, buf) {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=86400',
  });
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(parseInt(m[2], 10), buf.length - 1) : buf.length - 1;
      if (start <= end && start < buf.length) {
        res.status(206).set({
          'Content-Range': `bytes ${start}-${end}/${buf.length}`,
          'Content-Length': String(end - start + 1),
        });
        return res.end(buf.subarray(start, end + 1));
      }
    }
  }
  res.set('Content-Length', String(buf.length));
  return res.end(buf);
}

function attachHeoTts(app) {
  // Khởi động dò sẵn giọng đọc và nạp câu chào vào cache.
  setTimeout(async () => {
    const welcome = 'Chào con! Cô sẽ dẫn trò chơi và đọc các thẻ cho con nghe nhé.';
    const h = keyHash(welcome);
    let buf = await synthHoaiMy(welcome, 3500);
    if (buf) {
      hoaiMyReady = true;
      ttsAvailable = true;
      saveCache(h, buf);
      return;
    }
    try {
      buf = getCached(h) || await synthGoogleFallback(welcome);
      if (buf) {
        ttsAvailable = true;
        saveCache(h, buf);
      }
    } catch {
      // Nếu lúc mở server chưa có mạng, vẫn để ping thử lại khi có request.
    }
  }, 150).unref();

  const handlePing = (req, res) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    res.json({
      ok: ttsAvailable,
      engine: hoaiMyReady ? 'hoaimy' : 'google-vi',
    });
  };

  const handleTts = async (req, res) => {
    const text = String(req.query.t || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!text) return res.status(400).end();

    const h = keyHash(text);
    const hit = getCached(h);
    if (hit) return sendAudio(req, res, hit);

    try {
      let buf = hoaiMyReady ? await synthHoaiMy(text, 4500) : null;
      if (!buf) {
        if (hoaiMyReady) hoaiMyReady = false;
        buf = await synthGoogleFallback(text);
      }
      if (!buf || !buf.length) return res.status(503).end();
      ttsAvailable = true;
      saveCache(h, buf);
      return sendAudio(req, res, buf);
    } catch {
      return res.status(502).end();
    }
  };

  app.get(['/heo-phu-ho/tts/ping', '/tts/ping'], handlePing);
  app.get(['/heo-phu-ho/tts', '/tts'], handleTts);
}

module.exports = attachHeoTts;
