'use strict';
// Ghi nhận người dùng (ẩn danh, không lưu IP) để thống kê: người dùng thử, người đang dùng…
// Mỗi trình duyệt có một mã ngẫu nhiên trong cookie jc_vid. Mỗi ngày chỉ ghi 1 dòng cho mỗi (trình duyệt, loại hoạt động).
const crypto = require('crypto');
const express = require('express');
const { db, toDbDate } = require('./db');
const A = require('./auth');

const TZ = Number(process.env.TZ_OFFSET_HOURS || 7); // giờ Việt Nam
const BOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python-requests|headless/i;
const ONLINE_MS = 5 * 60e3;
const presence = new Map();      // vid -> { t, userId }
const seenUser = new Map();      // userId -> lần cập nhật last_seen_at gần nhất

const vnDay = (d = new Date()) => new Date(d.getTime() + TZ * 3600e3).toISOString().slice(0, 10);
const insAct = db.prepare('INSERT OR IGNORE INTO activity (day, vid, kind, user_id) VALUES (?,?,?,?)');

function record(req, kind) {
  if (!req.vid) return;
  try { insAct.run(vnDay(), req.vid, kind, req.user ? req.user.id : null); } catch (_) { /* bỏ qua */ }
}

const PAGE_KIND = [[/^\/thu-code/, 'try'], [/^\/hoc\//, 'learn'], [/^\/loi-dai/, 'arena']];

function middleware(req, res, next) {
  if (BOT.test(req.get('user-agent') || '')) return next();
  let vid = req.cookies && req.cookies.jc_vid;
  if (!vid || !/^[a-f0-9]{24}$/.test(vid)) {
    vid = crypto.randomBytes(12).toString('hex');
    res.cookie('jc_vid', vid, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 2 * 365 * 86400e3 });
  }
  req.vid = vid;
  const isApi = req.path.startsWith('/api/');
  const isPage = req.method === 'GET' && !isApi && !/\.[a-z0-9]{2,5}$/i.test(req.path) && !req.path.startsWith('/vendor/');
  if (isApi || isPage) {
    const now = Date.now();
    presence.set(vid, { t: now, userId: req.user ? req.user.id : null });
    if (req.user) {
      const last = seenUser.get(req.user.id) || 0;
      if (now - last > 60e3) { seenUser.set(req.user.id, now); try { db.prepare('UPDATE users SET last_seen_at=? WHERE id=?').run(toDbDate(new Date()), req.user.id); } catch (_) { /* bỏ qua */ } }
    }
  }
  if (isPage) {
    record(req, 'visit');
    for (const [re, kind] of PAGE_KIND) if (re.test(req.path)) record(req, kind);
  }
  next();
}
setInterval(() => { const lim = Date.now() - ONLINE_MS; for (const [k, v] of presence) if (v.t < lim) presence.delete(k); }, 60e3).unref();

function online() {
  const lim = Date.now() - ONLINE_MS;
  const users = new Set(); let guests = 0;
  for (const v of presence.values()) { if (v.t < lim) continue; if (v.userId) users.add(v.userId); else guests++; }
  return { users: users.size, guests, total: users.size + guests };
}

// ---------- API ----------
const r = express.Router();
// Studio gọi khi em bấm Chạy (tối đa 1 lần/phút) → tính là "dùng thử"
r.post('/track', (req, res) => {
  const k = String((req.body || {}).kind || '');
  if (k === 'run') record(req, 'try');
  res.json({ ok: true });
});

// Các mốc thời gian (theo giờ Việt Nam) cho từng kiểu thống kê
function buckets(period) {
  const today = new Date(vnDay() + 'T00:00:00Z');
  const out = [];
  const iso = d => d.toISOString().slice(0, 10);
  if (period === 'week') {
    const dow = (today.getUTCDay() + 6) % 7; // thứ Hai = 0
    const mon = new Date(today.getTime() - dow * 86400e3);
    for (let i = 11; i >= 0; i--) { const s = new Date(mon.getTime() - i * 7 * 86400e3); const e = new Date(s.getTime() + 6 * 86400e3); out.push({ key: iso(s), from: iso(s), to: iso(e), label: `${iso(s).slice(8, 10)}/${iso(s).slice(5, 7)}` }); }
  } else if (period === 'month') {
    for (let i = 11; i >= 0; i--) { const s = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1)); const e = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0)); out.push({ key: iso(s).slice(0, 7), from: iso(s), to: iso(e), label: `T${s.getUTCMonth() + 1}/${String(s.getUTCFullYear()).slice(2)}` }); }
  } else if (period === 'year') {
    for (let i = 4; i >= 0; i--) { const y = today.getUTCFullYear() - i; out.push({ key: String(y), from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) }); }
  } else {
    for (let i = 29; i >= 0; i--) { const s = iso(new Date(today.getTime() - i * 86400e3)); out.push({ key: s, from: s, to: s, label: `${s.slice(8, 10)}/${s.slice(5, 7)}` }); }
  }
  return out;
}
// Đổi giờ UTC lưu trong CSDL ("YYYY-MM-DD HH:MM:SS") sang ngày Việt Nam
const utcToDay = s => vnDay(new Date(String(s).replace(' ', 'T') + 'Z'));

r.get('/admin/stats/series', A.requireAdmin, (req, res) => {
  const period = ['day', 'week', 'month', 'year'].includes(req.query.period) ? req.query.period : 'day';
  const bs = buckets(period);
  const start = bs[0].from, end = bs[bs.length - 1].to;
  const find = day => { for (const b of bs) if (day >= b.from && day <= b.to) return b.key; return null; };
  const sets = Object.fromEntries(['trial', 'active', 'signups', 'buyers', 'submissions'].map(k => [k, Object.fromEntries(bs.map(b => [b.key, new Set()]))]));
  const signupSelf = Object.fromEntries(bs.map(b => [b.key, 0]));
  for (const a of db.prepare('SELECT day, vid, kind, user_id FROM activity WHERE day BETWEEN ? AND ?').iterate(start, end)) {
    const k = find(a.day); if (!k) continue;
    sets.active[k].add(a.user_id ? 'u' + a.user_id : a.vid);
    if (a.kind === 'try' && !a.user_id) sets.trial[k].add(a.vid);
  }
  // từ ngày đầu (giờ VN) lùi 1 ngày theo UTC cho chắc, rồi lọc lại bằng find()
  const since = new Date(new Date(start + 'T00:00:00Z').getTime() - 86400e3).toISOString().slice(0, 19).replace('T', ' ');
  for (const u of db.prepare("SELECT id, created_at, signup_source FROM users WHERE role='student' AND created_at >= ?").iterate(since)) {
    const k = find(utcToDay(u.created_at)); if (!k) continue;
    sets.signups[k].add(u.id); if (u.signup_source === 'self') signupSelf[k]++;
  }
  for (const e of db.prepare(`SELECT e.user_id, e.enrolled_at FROM enrollments e JOIN courses c ON c.id = e.course_id
                              WHERE c.is_free = 0 AND e.source IN ('code','admin') AND e.enrolled_at >= ?`).iterate(since)) {
    const k = find(utcToDay(e.enrolled_at)); if (k) sets.buyers[k].add(e.user_id);
  }
  for (const s of db.prepare('SELECT id, created_at FROM arena_submissions WHERE created_at >= ?').iterate(since)) {
    const k = find(utcToDay(s.created_at)); if (k) sets.submissions[k].add(s.id);
  }
  const series = bs.map(b => ({ key: b.key, label: b.label, from: b.from, to: b.to,
    trial: sets.trial[b.key].size, signups: sets.signups[b.key].size, signups_self: signupSelf[b.key],
    buyers: sets.buyers[b.key].size, active: sets.active[b.key].size, submissions: sets.submissions[b.key].size }));
  const totals = {
    students: db.prepare("SELECT COUNT(*) n FROM users WHERE role='student'").get().n,
    self_signups: db.prepare("SELECT COUNT(*) n FROM users WHERE role='student' AND signup_source='self'").get().n,
    buyers: db.prepare(`SELECT COUNT(DISTINCT e.user_id) n FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE c.is_free=0 AND e.source IN ('code','admin')`).get().n,
    learning: db.prepare(`SELECT COUNT(DISTINCT e.user_id) n FROM enrollments e WHERE e.status='active' AND (e.expires_at IS NULL OR e.expires_at > datetime('now'))`).get().n,
    trial_all: db.prepare("SELECT COUNT(DISTINCT vid) n FROM activity WHERE kind='try' AND user_id IS NULL").get().n,
  };
  res.json({ period, series, online: online(), totals, today: vnDay() });
});

module.exports = { middleware, router: r, online, vnDay };
