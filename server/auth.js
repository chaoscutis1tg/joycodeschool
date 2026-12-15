'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { db, toDbDate } = require('./db');

const COOKIE = 'jc_sid';
const SESSION_DAYS = 14;
const SECRET = process.env.SESSION_SECRET || 'doi-chuoi-bi-mat-nay-khi-trien-khai';
if (!process.env.SESSION_SECRET && process.env.NODE_ENV === 'production') console.warn('⚠️  Chưa đặt SESSION_SECRET – hãy đặt trong file .env');

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function hashToken(t) { return sha256(SECRET + ':' + t); }

function hashPassword(pw) { return bcrypt.hashSync(pw, 10); }
function checkPassword(pw, hash) { return bcrypt.compareSync(pw, hash); }

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400e3);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)')
    .run(hashToken(token), userId, toDbDate(expires));
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    expires,
    path: '/',
  });
}

function destroySession(req, res) {
  const t = req.cookies && req.cookies[COOKIE];
  if (t) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(t));
  res.clearCookie(COOKIE, { path: '/' });
}

// Gắn req.user nếu cookie hợp lệ
function loadUser(req, _res, next) {
  req.user = null;
  const t = req.cookies && req.cookies[COOKIE];
  if (t) {
    const row = db.prepare(`SELECT u.id, u.username, u.role, u.display_name, u.status, u.must_change_password
                            FROM sessions s JOIN users u ON u.id = s.user_id
                            WHERE s.token_hash=? AND s.expires_at > datetime('now')`).get(hashToken(t));
    if (row && row.status === 'active') req.user = row;
  }
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Cần đăng nhập.' });
  next();
}
function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Cần đăng nhập.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Chỉ quản trị viên được thực hiện thao tác này.' });
  next();
}

// Giới hạn tần suất đơn giản trong bộ nhớ (đủ cho một máy chủ)
function rateLimiter({ windowMs, max, key, message }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    let h = hits.get(k);
    if (!h || now - h.start > windowMs) { h = { start: now, n: 0 }; hits.set(k, h); }
    h.n++;
    if (h.n > max) return res.status(429).json({ error: message || 'Thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.' });
    next();
  };
}

// Mật khẩu tạm dễ đọc cho học sinh nhỏ: 2 chữ + 4 số
function tempPassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  let s = '';
  for (let i = 0; i < 2; i++) s += letters[crypto.randomInt(letters.length)];
  for (let i = 0; i < 4; i++) s += crypto.randomInt(10);
  return s;
}

// Mã kích hoạt: JOY-XXXX-XXXX, bỏ các ký tự dễ nhầm (0/O, 1/I/L)
const CODE_ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newActivationCode() {
  const part = () => Array.from({ length: 4 }, () => CODE_ALPHA[crypto.randomInt(CODE_ALPHA.length)]).join('');
  return `JOY-${part()}-${part()}`;
}
function normalizeCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function hashCode(c) { return sha256(SECRET + ':code:' + normalizeCode(c)); }

module.exports = {
  COOKIE, hashPassword, checkPassword, createSession, destroySession, loadUser,
  requireLogin, requireAdmin, rateLimiter, tempPassword, newActivationCode, hashCode, normalizeCode,
};
