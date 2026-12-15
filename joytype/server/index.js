require('dotenv').config();
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const db = require('./db');
const seed = require('./seed');
const attachHeoOnline = require('./heo-online');
const attachHeoTts = require('./heo-tts');
const { rng, shuffle, drill, VI_WORDS, EN_WORDS, VI_SENT, EN_SENT, W1K, HOME, BASE_WPM } = require('./curriculum');

const PORT = Number(process.env.PORT || 3000);
const SESSION_DAYS = Number(process.env.SESSION_DAYS || 30);
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const MODE_MUL = { kids: 0.8, student: 1, pro: 1.4 };
const CHARACTERS = ['joy', 'mia', 'botty'];
const PETS = { cat: 0, dog: 50, bunny: 80, panda: 120, fox: 150, dragon: 200 };
const BADGES = ['first', 'star3', 'acc100', 'wpm15', 'wpm30', 'streak3', 'w1', 'robot', 'race', 'space'];

const app = express();
app.set('trust proxy', process.env.TRUST_PROXY === 'false' ? false : 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", req => (req.originalUrl.startsWith('/heo-phu-ho') ? "'unsafe-inline'" : "'self'")],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      mediaSrc: ["'self'", 'data:', 'blob:', 'https://translate.google.com'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      upgradeInsecureRequests: COOKIE_SECURE ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(compression());
app.use(express.json({ limit: '300kb' }));
app.use(cookieParser());

/* ---------------- tiện ích ---------------- */
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const now = () => Date.now();
const dayStr = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const int = v => Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const level = xp => Math.floor(Math.sqrt((xp || 0) / 60)) + 1;
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Giới hạn tần suất đơn giản trong bộ nhớ (đủ cho 1 tiến trình; nhiều tiến trình nên dùng Redis).
const buckets = new Map();
function rateLimit(name, max, windowMs) {
  return (req, res, next) => {
    const k = name + ':' + req.ip; const t = now();
    let b = buckets.get(k);
    if (!b || b.reset < t) { b = { n: 0, reset: t + windowMs }; buckets.set(k, b); }
    if (++b.n > max) return res.status(429).json({ error: 'Bạn thao tác quá nhanh, hãy thử lại sau ít phút.' });
    next();
  };
}
setInterval(() => { const t = now(); for (const [k, b] of buckets) if (b.reset < t) buckets.delete(k); }, 60000).unref();

/* ---------------- xác thực ---------------- */
async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await db.run('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?,?,?,?)', [sha256(token), userId, now() + SESSION_DAYS * 864e5, now()]);
  res.cookie('jt_sess', token, { httpOnly: true, sameSite: 'lax', secure: COOKIE_SECURE, maxAge: SESSION_DAYS * 864e5, path: '/' });
}
async function auth(req, res, next) {
  try {
    const token = req.cookies.jt_sess;
    if (!token) throw new HttpError(401, 'Bạn cần đăng nhập.');
    const s = await db.get('SELECT s.user_id, s.expires_at, u.email, u.display_name, u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?', [sha256(token)]);
    if (!s || Number(s.expires_at) < now()) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn.');
    req.user = { id: s.user_id, email: s.email, name: s.display_name, role: s.role };
    next();
  } catch (e) { next(e); }
}
const adminOnly = (req, res, next) => req.user.role === 'admin' ? next() : next(new HttpError(403, 'Chỉ quản trị viên được truy cập.'));

async function loadPlayer(req) {
  const pid = int(req.params.pid || req.body.player_id);
  const p = await db.get('SELECT * FROM player_profiles WHERE id=? AND user_id=?', [pid, req.user.id]);
  if (!p) throw new HttpError(404, 'Không tìm thấy hồ sơ người chơi.');
  return p;
}
function publicPlayer(p) {
  return {
    id: p.id, nickname: p.nickname, character: p.character_code, pet: p.pet, pets_owned: JSON.parse(p.pets_owned || '["cat"]'),
    lang: p.lang, accent: !!Number(p.accent), mode: p.mode, sound: !!Number(p.sound), unlock_all: !!Number(p.unlock_all),
    has_pin: !!p.pin_hash, xp: Number(p.xp), coins: Number(p.coins), level: level(Number(p.xp)),
  };
}

const api = express.Router();

api.post('/auth/register', rateLimit('auth', 20, 15 * 60000), wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const name = String(req.body.display_name || '').trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) throw new HttpError(400, 'Email chưa đúng định dạng.');
  if (password.length < 8) throw new HttpError(400, 'Mật khẩu cần ít nhất 8 ký tự.');
  if (!name) throw new HttpError(400, 'Hãy nhập tên phụ huynh hoặc giáo viên.');
  if (await db.get('SELECT id FROM users WHERE email=?', [email])) throw new HttpError(409, 'Email này đã có tài khoản.');
  const hasAdmin = await db.get("SELECT id FROM users WHERE role='admin'");
  const role = (!hasAdmin || ADMIN_EMAILS.includes(email)) ? 'admin' : 'parent';
  const hash = await bcrypt.hash(password, 10);
  const r = await db.run('INSERT INTO users (email, password_hash, display_name, role, created_at) VALUES (?,?,?,?,?) RETURNING id', [email, hash, name, role, now()]);
  await createSession(res, r.rows[0].id);
  res.json({ ok: true });
}));

api.post('/auth/login', rateLimit('auth', 20, 15 * 60000), wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const u = await db.get('SELECT id, password_hash FROM users WHERE email=?', [email]);
  const ok = u && await bcrypt.compare(String(req.body.password || ''), u.password_hash);
  if (!ok) throw new HttpError(401, 'Email hoặc mật khẩu chưa đúng.');
  await createSession(res, u.id);
  res.json({ ok: true });
}));

api.post('/auth/logout', wrap(async (req, res) => {
  const token = req.cookies.jt_sess;
  if (token) await db.run('DELETE FROM sessions WHERE token_hash=?', [sha256(token)]);
  res.clearCookie('jt_sess', { path: '/' });
  res.json({ ok: true });
}));

api.get('/auth/me', auth, wrap(async (req, res) => {
  const ps = await db.all('SELECT * FROM player_profiles WHERE user_id=? ORDER BY id', [req.user.id]);
  res.json({ user: req.user, players: ps.map(publicPlayer) });
}));

/* ---------------- hồ sơ người chơi ---------------- */
function readProfileBody(b, partial) {
  const out = {};
  if (!partial || b.nickname !== undefined) {
    const n = String(b.nickname || '').trim().slice(0, 24);
    if (!n) throw new HttpError(400, 'Hãy đặt biệt danh cho bạn nhỏ.');
    out.nickname = n;
  }
  if (b.character !== undefined) { if (!CHARACTERS.includes(b.character)) throw new HttpError(400, 'Nhân vật không hợp lệ.'); out.character_code = b.character; }
  if (b.lang !== undefined) { if (!['vi', 'en'].includes(b.lang)) throw new HttpError(400, 'Ngôn ngữ không hợp lệ.'); out.lang = b.lang; }
  if (b.mode !== undefined) { if (!MODE_MUL[b.mode]) throw new HttpError(400, 'Chế độ không hợp lệ.'); out.mode = b.mode; }
  if (b.accent !== undefined) out.accent = b.accent ? 1 : 0;
  if (b.sound !== undefined) out.sound = b.sound ? 1 : 0;
  if (b.unlock_all !== undefined) out.unlock_all = b.unlock_all ? 1 : 0;
  return out;
}

api.post('/players', auth, wrap(async (req, res) => {
  const cnt = await db.get('SELECT COUNT(*) AS n FROM player_profiles WHERE user_id=?', [req.user.id]);
  if (Number(cnt.n) >= 12) throw new HttpError(400, 'Mỗi tài khoản tối đa 12 hồ sơ.');
  const f = readProfileBody(req.body, false);
  let pin = null;
  if (req.body.pin) { if (!/^\d{4}$/.test(String(req.body.pin))) throw new HttpError(400, 'Mã PIN cần đúng 4 chữ số.'); pin = await bcrypt.hash(String(req.body.pin), 8); }
  const r = await db.run(`INSERT INTO player_profiles (user_id, nickname, character_code, lang, accent, mode, sound, pin_hash, created_at)
    VALUES (?,?,?,?,?,?,1,?,?) RETURNING *`, [req.user.id, f.nickname, f.character_code || 'joy', f.lang || 'vi', f.accent ?? 1, f.mode || 'kids', pin, now()]);
  res.json({ player: publicPlayer(r.rows[0]) });
}));

api.patch('/players/:pid', auth, wrap(async (req, res) => {
  const p = await loadPlayer(req);
  const f = readProfileBody(req.body, true);
  if (req.body.pet !== undefined) {
    const owned = JSON.parse(p.pets_owned || '["cat"]');
    if (!owned.includes(req.body.pet)) throw new HttpError(400, 'Bạn chưa có thú cưng này.');
    f.pet = req.body.pet;
  }
  if (req.body.pin !== undefined) {
    if (req.body.pin === '' || req.body.pin === null) f.pin_hash = null;
    else if (/^\d{4}$/.test(String(req.body.pin))) f.pin_hash = await bcrypt.hash(String(req.body.pin), 8);
    else throw new HttpError(400, 'Mã PIN cần đúng 4 chữ số.');
  }
  const keys = Object.keys(f);
  if (keys.length) await db.run(`UPDATE player_profiles SET ${keys.map(k => k + '=?').join(', ')} WHERE id=?`, [...keys.map(k => f[k]), p.id]);
  const np = await db.get('SELECT * FROM player_profiles WHERE id=?', [p.id]);
  res.json({ player: publicPlayer(np) });
}));

api.delete('/players/:pid', auth, wrap(async (req, res) => {
  const p = await loadPlayer(req);
  await db.tx(async q => {
    for (const t of ['player_progress', 'typing_attempts', 'typing_errors', 'player_daily_stats', 'player_rewards']) await q.run(`DELETE FROM ${t} WHERE player_id=?`, [p.id]);
    await q.run('DELETE FROM player_profiles WHERE id=?', [p.id]);
  });
  res.json({ ok: true });
}));

api.post('/players/:pid/unlock', auth, rateLimit('pin', 30, 10 * 60000), wrap(async (req, res) => {
  const p = await loadPlayer(req);
  if (!p.pin_hash) return res.json({ ok: true });
  const ok = await bcrypt.compare(String(req.body.pin || ''), p.pin_hash);
  if (!ok) throw new HttpError(401, 'Mã PIN chưa đúng.');
  res.json({ ok: true });
}));

api.post('/players/:pid/shop/buy', auth, wrap(async (req, res) => {
  const p = await loadPlayer(req);
  const pet = String(req.body.pet || '');
  if (!(pet in PETS)) throw new HttpError(400, 'Vật phẩm không tồn tại.');
  const owned = JSON.parse(p.pets_owned || '["cat"]');
  if (owned.includes(pet)) throw new HttpError(400, 'Bạn đã có thú cưng này rồi.');
  const r = await db.run('UPDATE player_profiles SET coins=coins-?, pets_owned=?, pet=? WHERE id=? AND coins>=?', [PETS[pet], JSON.stringify([...owned, pet]), pet, p.id, PETS[pet]]);
  if (!r.changes) throw new HttpError(400, 'Chưa đủ xu. Chơi thêm để kiếm xu nhé!');
  res.json({ player: publicPlayer(await db.get('SELECT * FROM player_profiles WHERE id=?', [p.id])) });
}));

/* ---------------- nội dung ---------------- */
api.get('/courses', wrap(async (req, res) => {
  const worlds = await db.all('SELECT * FROM worlds ORDER BY sort_order');
  const lessons = await db.all('SELECT id, world_id, num, title_vi, title_en, game, input_mode, new_keys, goal, target_wpm FROM lessons WHERE published=1 ORDER BY world_id, num');
  const games = await db.all('SELECT * FROM mini_games ORDER BY code');
  res.json({ worlds, lessons, games, pets: PETS });
}));

function contentFor(lesson, p) {
  const c = JSON.parse(lesson.content);
  if (lesson.input_mode === 'key') return { text: String(c.text || '').toLowerCase() };
  const words = (c[p.lang] || c.vi || c.en || []).filter(Boolean);
  return { words };
}
async function progressMap(pid) {
  const rows = await db.all('SELECT lesson_id, stars, best_wpm, best_acc, plays FROM player_progress WHERE player_id=?', [pid]);
  const m = {}; rows.forEach(r => { m[r.lesson_id] = { s: Number(r.stars), w: Number(r.best_wpm), a: Number(r.best_acc), n: Number(r.plays) }; });
  return m;
}
function isUnlocked(prog, p, w, n) {
  if (Number(p.unlock_all)) return true;
  if (w === 1 && n === 1) return true;
  const done = id => (prog[id] && prog[id].s > 0);
  if (n > 1) return done(`${w}-${n - 1}`);
  return done(`${w - 1}-20`);
}
function currentWorld(prog, p) { for (let w = 6; w >= 1; w--) if (isUnlocked(prog, p, w, 1)) return w; return 1; }
const targetFor = (base, p) => Math.max(4, Math.round(base * (MODE_MUL[p.mode] || 1)));

api.get('/lessons/:id', auth, wrap(async (req, res) => {
  const p = await loadPlayer({ ...req, params: { pid: req.query.player } });
  const L = await db.get('SELECT * FROM lessons WHERE id=? AND published=1', [String(req.params.id)]);
  if (!L) throw new HttpError(404, 'Không tìm thấy bài học.');
  const prog = await progressMap(p.id);
  if (!isUnlocked(prog, p, Number(L.world_id), Number(L.num))) throw new HttpError(403, 'Bài này đang khóa. Hãy hoàn thành bài trước nhé!');
  res.json({ lesson: { id: L.id, world_id: L.world_id, num: L.num, title: p.lang === 'en' ? L.title_en : L.title_vi, title_vi: L.title_vi, game: L.game, input_mode: L.input_mode, new_keys: L.new_keys, goal: L.goal, target_wpm: targetFor(L.target_wpm, p), ...contentFor(L, p) }, best: prog[L.id] || null });
}));

function freeContent(p, prog, game, weak) {
  const w = currentWorld(prog, p); const r = rng(now() % 1e6);
  const L = { id: null, free: true, world_id: w, num: 0, game, title: 'Chơi tự do', target_wpm: targetFor(BASE_WPM[w - 1], p), new_keys: '' };
  if (weak) {
    L.title = 'Luyện phím yếu'; L.game = 'g2'; L.input_mode = 'key'; L.new_keys = weak; L.text = drill(HOME + weak, weak, 40, r); return L;
  }
  if (['g1', 'g2', 'g3'].includes(game)) {
    L.input_mode = 'key';
    let keys = HOME;
    if (w >= 2) keys = 'abcdefghijklmnopqrstuvwxyz';
    else for (let n = 10; n >= 1; n--) if (isUnlocked(prog, p, 1, n)) { keys = W1K[n - 1]; break; }
    L.text = drill(keys, '', 36, r);
  } else {
    L.input_mode = 'text';
    const vi = p.lang === 'vi'; const WL = vi ? VI_WORDS : EN_WORDS;
    const src = w <= 3 ? WL.slice().sort((a, b) => a.length - b.length).slice(0, w < 3 ? 40 : WL.length) : WL;
    L.words = (w >= 4 && game === 'g4') ? shuffle(vi ? VI_SENT : EN_SENT, r).slice(0, 3).join(' ').split(' ') : shuffle(src, r).slice(0, 14);
  }
  return L;
}

api.get('/players/:pid/freeplay/:game', auth, wrap(async (req, res) => {
  const p = await loadPlayer(req);
  if (!['g1', 'g2', 'g3', 'g4', 'g5'].includes(req.params.game)) throw new HttpError(400, 'Game không tồn tại.');
  res.json({ lesson: freeContent(p, await progressMap(p.id), req.params.game) });
}));

api.get('/players/:pid/practice/weak', auth, wrap(async (req, res) => {
  const p = await loadPlayer(req);
  const keys = (await weakKeys(p.id, 4)).map(k => k.key).filter(k => /^[a-z;,./]$/.test(k)).join('') || 'fj';
  res.json({ lesson: freeContent(p, await progressMap(p.id), 'g2', keys) });
}));

async function weakKeys(pid, n) {
  const rows = await db.all('SELECT key_code, hits, errors FROM typing_errors WHERE player_id=?', [pid]);
  return rows.map(r => ({ key: r.key_code, hits: Number(r.hits), errors: Number(r.errors), rate: Number(r.errors) / Math.max(1, Number(r.hits) + Number(r.errors)) }))
    .filter(r => r.hits + r.errors >= 4 && r.errors > 0).sort((a, b) => b.rate - a.rate).slice(0, n);
}

/* ---------------- tiến độ & thống kê ---------------- */
async function streak(pid) {
  const rows = await db.all('SELECT day FROM player_daily_stats WHERE player_id=? ORDER BY day DESC LIMIT 400', [pid]);
  const set = new Set(rows.map(r => r.day)); const d = new Date(); let c = 0;
  if (!set.has(dayStr(d.getTime()))) d.setDate(d.getDate() - 1);
  while (set.has(dayStr(d.getTime()))) { c++; d.setDate(d.getDate() - 1); }
  return c;
}

api.get('/progress', auth, wrap(async (req, res) => {
  const p = await loadPlayer({ ...req, params: { pid: req.query.player } });
  const prog = await progressMap(p.id);
  const badges = (await db.all('SELECT reward_code FROM player_rewards WHERE player_id=?', [p.id])).map(r => r.reward_code);
  res.json({ player: publicPlayer(p), progress: prog, badges, current_world: currentWorld(prog, p), streak: await streak(p.id) });
}));

api.get('/statistics', auth, wrap(async (req, res) => {
  const p = await loadPlayer({ ...req, params: { pid: req.query.player } });
  const recent = await db.all(`SELECT id, lesson_id, game, wpm, net_wpm, accuracy, duration_ms, stars, xp, errors, correct_chars, finished_at FROM typing_attempts
    WHERE player_id=? AND status='finished' ORDER BY finished_at DESC LIMIT 30`, [p.id]);
  const keys = await db.all('SELECT key_code, hits, errors FROM typing_errors WHERE player_id=?', [p.id]);
  const daily = await db.all('SELECT day, attempts, seconds, xp FROM player_daily_stats WHERE player_id=? ORDER BY day DESC LIMIT 14', [p.id]);
  const tot = await db.get("SELECT COUNT(*) AS n, COALESCE(MAX(wpm),0) AS best, COALESCE(SUM(duration_ms),0) AS ms FROM typing_attempts WHERE player_id=? AND status='finished'", [p.id]);
  const prog = await progressMap(p.id);
  const last10 = recent.slice(0, 10);
  res.json({
    totals: {
      attempts: Number(tot.n), best_wpm: Number(tot.best), minutes: Math.round(Number(tot.ms) / 60000),
      lessons_done: Object.values(prog).filter(x => x.s > 0).length, stars: Object.values(prog).reduce((s, x) => s + x.s, 0),
      avg_acc: last10.length ? Math.round(last10.reduce((s, a) => s + Number(a.accuracy), 0) / last10.length) : 0,
      avg_wpm: last10.length ? Math.round(last10.reduce((s, a) => s + Number(a.wpm), 0) / last10.length) : 0,
      streak: await streak(p.id),
    },
    recent: recent.reverse(), keys, daily: daily.reverse(), weak: await weakKeys(p.id, 5),
  });
}));

/* ---------------- lượt chơi (attempt) ---------------- */
api.post('/attempts', auth, rateLimit('attempt', 120, 10 * 60000), wrap(async (req, res) => {
  const p = await loadPlayer(req);
  const game = String(req.body.game || '');
  if (!['g1', 'g2', 'g3', 'g4', 'g5'].includes(game)) throw new HttpError(400, 'Game không hợp lệ.');
  let lessonId = req.body.lesson_id ? String(req.body.lesson_id) : null;
  if (lessonId) {
    const L = await db.get('SELECT world_id, num FROM lessons WHERE id=? AND published=1', [lessonId]);
    if (!L) throw new HttpError(404, 'Không tìm thấy bài học.');
    if (!isUnlocked(await progressMap(p.id), p, Number(L.world_id), Number(L.num))) throw new HttpError(403, 'Bài này đang khóa.');
  }
  const id = crypto.randomUUID();
  await db.run('INSERT INTO typing_attempts (id, player_id, lesson_id, game, status, started_at) VALUES (?,?,?,?,?,?)', [id, p.id, lessonId, game, 'started', now()]);
  res.json({ attempt_id: id });
}));

api.post('/attempts/:id/finish', auth, rateLimit('attempt', 120, 10 * 60000), wrap(async (req, res) => {
  const att = await db.get('SELECT a.*, p.user_id FROM typing_attempts a JOIN player_profiles p ON p.id=a.player_id WHERE a.id=?', [String(req.params.id)]);
  if (!att || Number(att.user_id) !== req.user.id) throw new HttpError(404, 'Không tìm thấy lượt chơi.');
  if (att.status === 'finished') return res.json(JSON.parse(att.result_json)); // idempotent: gửi lại không cộng thưởng lần hai

  const p = await db.get('SELECT * FROM player_profiles WHERE id=?', [att.player_id]);
  const L = att.lesson_id ? await db.get('SELECT * FROM lessons WHERE id=?', [att.lesson_id]) : null;
  const b = req.body || {};
  const serverMs = now() - Number(att.started_at);
  let dur = clamp(int(b.duration_ms), 0, 3600000);
  if (dur > serverMs + 3000) dur = serverMs; // không tin thời lượng dài hơn thời gian thật trên server
  const correct = clamp(int(b.correct_chars), 0, 20000);
  const errors = clamp(int(b.errors), 0, 20000);
  const fail = !!b.fail; const won = !!b.won;

  let total = 0;
  if (L) { const c = contentFor(L, p); total = L.input_mode === 'key' ? c.text.length : c.words.reduce((s, w) => s + w.length + 1, 0); }
  if (dur < 1500 && correct > 0) throw new HttpError(400, 'Lượt chơi quá ngắn, không thể ghi nhận.');
  const minutes = Math.max(dur, 1) / 60000;
  const wpm = correct ? Math.round(correct / 5 / minutes) : 0;
  if (wpm > 220) throw new HttpError(400, 'Kết quả không hợp lệ.');
  if (L && correct > Math.max(total, 60) * 3) throw new HttpError(400, 'Kết quả không hợp lệ.');
  const acc = (correct + errors) ? Math.round(correct * 100 / (correct + errors)) : 0;
  const net = Math.max(0, Math.round(wpm - errors / minutes));
  const completed = !fail && (!L || L.input_mode !== 'key' || correct >= total);
  const target = targetFor(L ? Number(L.target_wpm) : BASE_WPM[0], p);
  let stars = 0;
  if (completed && correct > 0) { stars = 1; if (acc >= 85) stars = 2; if (acc >= 95 && wpm >= target) stars = 3; }
  let xp = Math.round(correct / 3) + stars * 10 + (won ? 10 : 0);
  if (!L) xp = Math.min(xp, 40);
  const coins = stars * 5 + (won ? 5 : 0);

  // thống kê phím: { "f": [hits, errors] }
  const ks = {};
  if (b.key_stats && typeof b.key_stats === 'object') {
    let hitSum = 0;
    for (const [k, v] of Object.entries(b.key_stats).slice(0, 60)) {
      if (!/^([a-z0-9;,.\/'\[\]\-=`]|space)$/.test(k) || !Array.isArray(v)) continue;
      const h = clamp(int(v[0]), 0, 5000), e = clamp(int(v[1]), 0, 5000); hitSum += h;
      if (hitSum > correct + 10) break;
      ks[k] = [h, e];
    }
  }

  const result = await db.tx(async q => {
    const before = await q.get('SELECT stars FROM player_progress WHERE player_id=? AND lesson_id=?', [p.id, att.lesson_id || '']);
    const firstClear = L && stars > 0 && !(before && Number(before.stars) > 0);
    const upd = await q.run("UPDATE typing_attempts SET status='finished' WHERE id=? AND status='started'", [att.id]);
    if (!upd.changes) return null; // một yêu cầu khác đã hoàn tất lượt này
    if (L) {
      await q.run(`INSERT INTO player_progress (player_id, lesson_id, stars, best_wpm, best_acc, plays, updated_at) VALUES (?,?,?,?,?,1,?)
        ON CONFLICT (player_id, lesson_id) DO UPDATE SET stars=CASE WHEN excluded.stars>player_progress.stars THEN excluded.stars ELSE player_progress.stars END,
        best_wpm=CASE WHEN excluded.best_wpm>player_progress.best_wpm THEN excluded.best_wpm ELSE player_progress.best_wpm END,
        best_acc=CASE WHEN excluded.best_acc>player_progress.best_acc THEN excluded.best_acc ELSE player_progress.best_acc END,
        plays=player_progress.plays+1, updated_at=excluded.updated_at`, [p.id, L.id, stars, completed ? wpm : 0, completed ? acc : 0, now()]);
    }
    for (const [k, [h, e]] of Object.entries(ks)) {
      await q.run(`INSERT INTO typing_errors (player_id, key_code, hits, errors) VALUES (?,?,?,?)
        ON CONFLICT (player_id, key_code) DO UPDATE SET hits=typing_errors.hits+excluded.hits, errors=typing_errors.errors+excluded.errors`, [p.id, k, h, e]);
    }
    const d = dayStr();
    await q.run(`INSERT INTO player_daily_stats (player_id, day, attempts, seconds, xp) VALUES (?,?,1,?,?)
      ON CONFLICT (player_id, day) DO UPDATE SET attempts=player_daily_stats.attempts+1, seconds=player_daily_stats.seconds+excluded.seconds, xp=player_daily_stats.xp+excluded.xp`, [p.id, d, Math.round(dur / 1000), xp]);
    await q.run('UPDATE player_profiles SET xp=xp+?, coins=coins+? WHERE id=?', [xp, coins, p.id]);

    // huy hiệu
    const have = new Set((await q.all('SELECT reward_code FROM player_rewards WHERE player_id=?', [p.id])).map(r => r.reward_code));
    const prog = {}; (await q.all('SELECT lesson_id, stars FROM player_progress WHERE player_id=?', [p.id])).forEach(r => { prog[r.lesson_id] = Number(r.stars); });
    const days = new Set((await q.all('SELECT day FROM player_daily_stats WHERE player_id=?', [p.id])).map(r => r.day));
    let st = 0; { const dd = new Date(); while (days.has(dayStr(dd.getTime()))) { st++; dd.setDate(dd.getDate() - 1); } }
    const flags = b.flags || {};
    const robotsPrev = Number((await q.get("SELECT COALESCE(SUM(CASE WHEN game='g3' THEN 1 ELSE 0 END),0) AS n FROM typing_attempts WHERE player_id=? AND status='finished' AND stars>0", [p.id])).n);
    const earn = {
      first: stars > 0 || Object.values(prog).some(s => s > 0), star3: Object.values(prog).some(s => s >= 3), acc100: acc === 100 && correct >= 20 && completed,
      wpm15: completed && wpm >= 15, wpm30: completed && wpm >= 30, streak3: st >= 3, w1: (prog['1-20'] || 0) > 0,
      robot: att.game === 'g3' && completed && robotsPrev + 1 >= 3, race: att.game === 'g4' && won, space: att.game === 'g5' && won,
    };
    const newBadges = [];
    for (const code of BADGES) if (earn[code] && !have.has(code)) { await q.run('INSERT INTO player_rewards (player_id, reward_code, created_at) VALUES (?,?,?)', [p.id, code, now()]); newBadges.push(code); }

    // gợi ý điều chỉnh độ khó (GDD 6.5) theo 3 lượt gần nhất
    const last = await q.all("SELECT accuracy, wpm FROM typing_attempts WHERE player_id=? AND status='finished' AND accuracy IS NOT NULL ORDER BY finished_at DESC LIMIT 2", [p.id]);
    const accs = [acc, ...last.map(x => Number(x.accuracy))]; const avg = accs.reduce((s, x) => s + x, 0) / accs.length;
    const advice = avg < 80 ? { level: 'down', text: 'Độ chính xác 3 lượt gần đây dưới 80%. Hãy chơi lại thật chậm và luyện thêm các phím hay sai.' }
      : avg <= 90 ? { level: 'keep', text: 'Bạn đang tiến bộ! Giữ độ khó này và luyện thêm vài lượt để tay quen hơn.' }
      : avg <= 95 ? { level: 'next', text: 'Rất ổn rồi! Sang bài tiếp theo để học điều mới nhé.' }
      : (avg > 98 && wpm >= target) ? { level: 'up', text: 'Xuất sắc! Chính xác trên 98% và đạt tốc độ mục tiêu, bạn sẵn sàng lên cấp mới.' }
      : { level: 'up', text: 'Chính xác rất cao! Thử tăng tốc thêm một chút nhé.' };

    const np = await q.get('SELECT * FROM player_profiles WHERE id=?', [p.id]);
    const out = { attempt_id: att.id, lesson_id: att.lesson_id, game: att.game, wpm, net_wpm: net, accuracy: acc, duration_ms: dur, errors, correct_chars: correct,
      stars, xp, coins, won, completed, first_clear: !!firstClear, target_wpm: target, new_badges: newBadges, advice, player: publicPlayer(np) };
    await q.run(`UPDATE typing_attempts SET finished_at=?, duration_ms=?, correct_chars=?, errors=?, wpm=?, net_wpm=?, accuracy=?, stars=?, xp=?, coins=?, won=?, result_json=? WHERE id=?`,
      [now(), dur, correct, errors, wpm, net, acc, stars, xp, coins, won ? 1 : 0, JSON.stringify(out), att.id]);
    return out;
  });
  if (!result) { const again = await db.get('SELECT result_json FROM typing_attempts WHERE id=?', [att.id]); return res.json(JSON.parse(again.result_json || '{}')); }
  res.json(result);
}));

/* ---------------- bảng xếp hạng ---------------- */
api.get('/leaderboard', auth, wrap(async (req, res) => {
  const period = ['week', 'month', 'all'].includes(req.query.period) ? req.query.period : 'week';
  const d = new Date(); let since = 0;
  if (period === 'week') { d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); since = d.getTime(); }
  if (period === 'month') { d.setHours(0, 0, 0, 0); d.setDate(1); since = d.getTime(); }
  const rows = await db.all(`SELECT p.id, p.nickname, p.character_code, p.pet, SUM(a.xp) AS score, MAX(a.wpm) AS best_wpm
    FROM typing_attempts a JOIN player_profiles p ON p.id=a.player_id
    WHERE a.status='finished' AND a.finished_at>=? GROUP BY p.id, p.nickname, p.character_code, p.pet ORDER BY score DESC LIMIT 50`, [since]);
  const mine = new Set((await db.all('SELECT id FROM player_profiles WHERE user_id=?', [req.user.id])).map(r => Number(r.id)));
  res.json({ period, rows: rows.map((r, i) => ({ rank: i + 1, nickname: r.nickname, character: r.character_code, pet: r.pet, score: Number(r.score), best_wpm: Number(r.best_wpm), mine: mine.has(Number(r.id)) })) });
}));

/* ---------------- quản trị (CMS) ---------------- */
api.get('/admin/overview', auth, adminOnly, wrap(async (req, res) => {
  const c = async sql => Number((await db.get(sql)).n);
  const since = now() - 7 * 864e5;
  const lessonStats = await db.all(`SELECT lesson_id, COUNT(*) AS starts, SUM(CASE WHEN status='finished' THEN 1 ELSE 0 END) AS finishes,
    AVG(CASE WHEN status='finished' THEN accuracy END) AS acc, AVG(CASE WHEN status='finished' THEN wpm END) AS wpm
    FROM typing_attempts WHERE lesson_id IS NOT NULL GROUP BY lesson_id`);
  res.json({
    users: await c('SELECT COUNT(*) AS n FROM users'), players: await c('SELECT COUNT(*) AS n FROM player_profiles'),
    attempts_7d: Number((await db.get('SELECT COUNT(*) AS n FROM typing_attempts WHERE started_at>=?', [since])).n),
    finished_7d: Number((await db.get("SELECT COUNT(*) AS n FROM typing_attempts WHERE status='finished' AND finished_at>=?", [since])).n),
    first_lesson_completion: await (async () => {
      const st = Number((await db.get("SELECT COUNT(DISTINCT player_id) AS n FROM typing_attempts WHERE lesson_id='1-1'")).n);
      const dn = Number((await db.get("SELECT COUNT(*) AS n FROM player_progress WHERE lesson_id='1-1' AND stars>0")).n);
      return st ? Math.round(dn * 100 / st) : null;
    })(),
    lessons: lessonStats.map(r => ({ lesson_id: r.lesson_id, starts: Number(r.starts), finishes: Number(r.finishes), acc: r.acc == null ? null : Math.round(Number(r.acc)), wpm: r.wpm == null ? null : Math.round(Number(r.wpm)) })),
  });
}));

api.get('/admin/lessons', auth, adminOnly, wrap(async (req, res) => {
  res.json({ lessons: (await db.all('SELECT * FROM lessons ORDER BY world_id, num')).map(l => ({ ...l, content: JSON.parse(l.content) })) });
}));

function validateLesson(b) {
  const out = {};
  if (b.title_vi !== undefined) out.title_vi = String(b.title_vi).trim().slice(0, 120);
  if (b.title_en !== undefined) out.title_en = String(b.title_en).trim().slice(0, 120);
  if (b.goal !== undefined) out.goal = String(b.goal).slice(0, 240);
  if (b.new_keys !== undefined) out.new_keys = String(b.new_keys).toLowerCase().slice(0, 40);
  if (b.game !== undefined) {
    if (!['g1', 'g2', 'g3', 'g4', 'g5'].includes(b.game)) throw new HttpError(400, 'Game không hợp lệ.');
    out.game = b.game; out.input_mode = ['g1', 'g2', 'g3'].includes(b.game) ? 'key' : 'text';
  }
  if (b.target_wpm !== undefined) out.target_wpm = clamp(int(b.target_wpm), 2, 150);
  if (b.published !== undefined) out.published = b.published ? 1 : 0;
  if (b.content !== undefined) {
    const c = b.content; const mode = out.input_mode || b.input_mode;
    if (mode === 'key') {
      if (typeof c.text !== 'string' || !c.text.trim()) throw new HttpError(400, 'Bài luyện phím cần trường "text".');
      if (!/^[a-z;,.\/' ]+$/.test(c.text.toLowerCase())) throw new HttpError(400, 'Bài luyện phím chỉ dùng chữ thường không dấu, dấu ; , . / và khoảng trắng.');
      out.content = JSON.stringify({ text: c.text.toLowerCase().replace(/\s+/g, ' ').trim() });
    } else {
      const clean = a => Array.isArray(a) ? a.map(x => String(x).normalize('NFC').trim()).filter(Boolean).slice(0, 400) : [];
      const vi = clean(c.vi), en = clean(c.en);
      if (!vi.length && !en.length) throw new HttpError(400, 'Bài gõ từ cần mảng "vi" hoặc "en".');
      out.content = JSON.stringify({ vi, en });
    }
  }
  return out;
}

api.put('/admin/lessons/:id', auth, adminOnly, wrap(async (req, res) => {
  const L = await db.get('SELECT * FROM lessons WHERE id=?', [String(req.params.id)]);
  if (!L) throw new HttpError(404, 'Không tìm thấy bài học.');
  const f = validateLesson({ input_mode: L.input_mode, ...req.body });
  f.updated_at = now();
  const keys = Object.keys(f);
  await db.run(`UPDATE lessons SET ${keys.map(k => k + '=?').join(', ')}, version=version+1 WHERE id=?`, [...keys.map(k => f[k]), L.id]);
  const n = await db.get('SELECT * FROM lessons WHERE id=?', [L.id]);
  res.json({ lesson: { ...n, content: JSON.parse(n.content) } });
}));

api.get('/admin/export', auth, adminOnly, wrap(async (req, res) => {
  const lessons = (await db.all('SELECT * FROM lessons ORDER BY world_id, num')).map(l => ({ ...l, content: JSON.parse(l.content) }));
  res.setHeader('Content-Disposition', 'attachment; filename="joytype-lessons.json"');
  res.json({ exported_at: new Date().toISOString(), lessons });
}));

api.post('/admin/import', auth, adminOnly, express.json({ limit: '3mb' }), wrap(async (req, res) => {
  const list = Array.isArray(req.body.lessons) ? req.body.lessons : [];
  if (!list.length) throw new HttpError(400, 'File không có bài học nào.');
  let updated = 0;
  await db.tx(async q => {
    for (const item of list) {
      const L = await q.get('SELECT * FROM lessons WHERE id=?', [String(item.id)]);
      if (!L) continue;
      const f = validateLesson({ input_mode: L.input_mode, ...item }); f.updated_at = now();
      const keys = Object.keys(f);
      await q.run(`UPDATE lessons SET ${keys.map(k => k + '=?').join(', ')}, version=version+1 WHERE id=?`, [...keys.map(k => f[k]), L.id]);
      updated++;
    }
  });
  res.json({ updated });
}));

api.get('/admin/users', auth, adminOnly, wrap(async (req, res) => {
  const rows = await db.all(`SELECT u.id, u.email, u.display_name, u.role, u.created_at, COUNT(p.id) AS players
    FROM users u LEFT JOIN player_profiles p ON p.user_id=u.id GROUP BY u.id, u.email, u.display_name, u.role, u.created_at ORDER BY u.created_at DESC LIMIT 500`);
  res.json({ users: rows.map(r => ({ ...r, players: Number(r.players) })) });
}));

api.get('/health', (req, res) => res.json({ ok: true, db: db.isPg ? 'postgres' : 'sqlite' }));

app.use('/api/v1', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Không tìm thấy API.' }));
attachHeoTts(app);
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0, index: 'index.html', redirect: true }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Máy chủ gặp lỗi, hãy thử lại sau.' : err.message });
});

const httpServer = http.createServer(app);
attachHeoOnline(httpServer);

(async () => {
  await db.init();
  const r = await seed();
  await db.run('DELETE FROM sessions WHERE expires_at<?', [now()]);
  httpServer.listen(PORT, () => console.log(`JOYTYPE + Heo Phú Hộ đang chạy tại http://localhost:${PORT} (CSDL: ${db.isPg ? 'PostgreSQL' : 'SQLite'}, bài học: ${r.lessons})`));
})().catch(e => { console.error('Không khởi động được:', e); process.exit(1); });
