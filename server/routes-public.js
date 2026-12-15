'use strict';
// API công khai + tài khoản + "của tôi"
const express = require('express');
const { db, audit, activeEnrollment, enrollmentState, courseOutline, enrollmentProgress, toDbDate } = require('./db');
const A = require('./auth');

const r = express.Router();

// Chống dò mật khẩu: chỉ đếm lần đăng nhập SAI. Cả lớp dùng chung một địa chỉ IP vẫn đăng nhập bình thường.
const loginFails = new Map();
const FAIL_WINDOW = 15 * 60e3;
setInterval(() => { const now = Date.now(); for (const [k, v] of loginFails) if (now - v.start > FAIL_WINDOW) loginFails.delete(k); }, FAIL_WINDOW).unref();
function failCount(k) { const v = loginFails.get(k); return v && Date.now() - v.start <= FAIL_WINDOW ? v.n : 0; }
function addFail(k) { const now = Date.now(); let v = loginFails.get(k); if (!v || now - v.start > FAIL_WINDOW) { v = { start: now, n: 0 }; loginFails.set(k, v); } v.n++; }
const redeemLimiter = A.rateLimiter({ windowMs: 15 * 60e3, max: 10, key: req => 'redeem:' + (req.user ? req.user.id : req.ip) });
const publicLimiter = A.rateLimiter({ windowMs: 60e3, max: 1200, key: req => 'pub:' + req.ip });

// ---------- Tài khoản ----------
r.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const uname = String(username || '').trim().toLowerCase();
  const kUser = 'u:' + uname + '|' + req.ip, kIp = 'ip:' + req.ip;
  if (failCount(kUser) >= 8 || failCount(kIp) >= 200) return res.status(429).json({ error: 'Nhập sai mật khẩu quá nhiều lần. Hãy đợi 15 phút hoặc nhờ thầy cô đặt lại mật khẩu.' });
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(uname);
  if (!u || !A.checkPassword(String(password || ''), u.password_hash)) {
    addFail(kUser); addFail(kIp);
    return res.status(400).json({ error: 'Tên đăng nhập hoặc mật khẩu chưa đúng.' });
  }
  loginFails.delete(kUser);
  if (u.status !== 'active') return res.status(403).json({ error: 'Tài khoản đang bị khóa. Hãy liên hệ trung tâm.' });
  A.createSession(res, u.id);
  db.prepare("UPDATE users SET last_login_at=datetime('now') WHERE id=?").run(u.id);
  res.json({ ok: true, user: { id: u.id, username: u.username, role: u.role, display_name: u.display_name, must_change_password: !!u.must_change_password } });
});

// ---------- Học sinh tự đăng ký ----------
const signupLimiter = A.rateLimiter({ windowMs: 60 * 60e3, max: Number(process.env.SIGNUPS_PER_HOUR_PER_IP) || 80, key: req => 'signup:' + req.ip, message: 'Máy này đã tạo quá nhiều tài khoản trong một giờ. Hãy thử lại sau.' });
r.get('/auth/username-check', publicLimiter, (req, res) => {
  const u = String(req.query.u || '').trim().toLowerCase();
  res.json({ ok: /^[a-z0-9._]{3,30}$/.test(u) && !db.prepare('SELECT 1 FROM users WHERE username=?').get(u) });
});
r.post('/auth/register', signupLimiter, (req, res) => {
  if (process.env.ALLOW_SIGNUP === '0') return res.status(403).json({ error: 'Trang đang tạm dừng đăng ký. Hãy liên hệ trung tâm để được cấp tài khoản.' });
  const b = req.body || {};
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const fullName = clean(b.full_name, 80), grade = clean(b.school_grade, 30), school = clean(b.school, 120);
  const phone = clean(b.guardian_phone, 20).replace(/[\s.-]/g, ''), email = clean(b.email, 120).toLowerCase();
  const username = clean(b.username, 30).toLowerCase(), password = String(b.password || '');
  const errs = {};
  if (fullName.length < 2 || !/\p{L}/u.test(fullName)) errs.full_name = 'Hãy nhập họ và tên.';
  if (!grade) errs.school_grade = 'Hãy nhập lớp (ví dụ: 5A, Lớp 7).';
  if (!school) errs.school = 'Hãy nhập tên trường.';
  if (!/^(\+?84|0)\d{8,10}$/.test(phone)) errs.guardian_phone = 'Số điện thoại phụ huynh chưa đúng (ví dụ: 0912345678).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errs.email = 'Email chưa đúng (ví dụ: ten@gmail.com).';
  if (!/^[a-z0-9._]{3,30}$/.test(username)) errs.username = 'Tên đăng nhập 3–30 ký tự: chữ không dấu, số, dấu chấm hoặc gạch dưới.';
  else if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) errs.username = 'Tên đăng nhập này đã có người dùng. Hãy chọn tên khác.';
  if (password.length < 6) errs.password = 'Mật khẩu cần ít nhất 6 ký tự.';
  if (!b.consent) errs.consent = 'Cần phụ huynh đồng ý trước khi tạo tài khoản.';
  if (Object.keys(errs).length) return res.status(400).json({ error: Object.values(errs)[0], fields: errs });
  const id = db.transaction(() => {
    const uid = db.prepare("INSERT INTO users (username, password_hash, role, display_name, signup_source) VALUES (?,?,'student',?,'self')")
      .run(username, A.hashPassword(password), fullName.split(' ').slice(-1)[0]).lastInsertRowid;
    db.prepare(`INSERT INTO student_profiles (user_id, full_name, school_grade, school, guardian_contact, email, consent_account, consent_at)
                VALUES (?,?,?,?,?,?,1,?)`).run(uid, fullName, grade, school, phone, email, toDbDate(new Date()));
    return uid;
  })();
  audit(id, 'student.signup', 'user:' + id, { username });
  A.createSession(res, id);
  db.prepare("UPDATE users SET last_login_at=datetime('now') WHERE id=?").run(id);
  const u = db.prepare('SELECT id, username, role, display_name FROM users WHERE id=?').get(id);
  res.json({ ok: true, user: u });
});

r.post('/auth/logout', (req, res) => { A.destroySession(req, res); res.json({ ok: true }); });

r.get('/me', (req, res) => res.json({ user: req.user || null }));

r.post('/me/password', A.requireLogin, (req, res) => {
  const { current, next } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!A.checkPassword(String(current || ''), u.password_hash)) return res.status(400).json({ error: 'Mật khẩu hiện tại chưa đúng.' });
  if (String(next || '').length < 6) return res.status(400).json({ error: 'Mật khẩu mới cần ít nhất 6 ký tự.' });
  db.prepare('UPDATE users SET password_hash=?, must_change_password=0 WHERE id=?').run(A.hashPassword(next), u.id);
  res.json({ ok: true });
});

// ---------- Danh mục công khai (ai cũng xem được) ----------
r.get('/public/courses', publicLimiter, (req, res) => {
  const rows = db.prepare(`SELECT c.id, c.slug, c.title, c.summary, c.cover_emoji, c.age_min, c.age_max, c.language, c.level, c.is_free,
      (SELECT COUNT(*) FROM lessons l WHERE l.course_id=c.id) AS lesson_count,
      (SELECT COALESCE(SUM(minutes),0) FROM lessons l WHERE l.course_id=c.id) AS minutes
    FROM courses c WHERE c.status='published' ORDER BY c.sort, c.id`).all();
  if (req.user) {
    for (const c of rows) {
      const e = db.prepare('SELECT * FROM enrollments WHERE user_id=? AND course_id=?').get(req.user.id, c.id);
      c.enrollment = enrollmentState(e);
      if (e && activeEnrollment(req.user.id, c.id)) c.percent = enrollmentProgress(e).percent;
    }
  }
  res.json({ courses: rows });
});

r.get('/public/courses/:slug', publicLimiter, (req, res) => {
  const c = db.prepare(`SELECT id, slug, title, summary, description, cover_emoji, intro_video_id, age_min, age_max, language, level,
                        is_free, access_days, sequential, status FROM courses WHERE slug=?`).get(req.params.slug);
  if (!c || (c.status !== 'published' && !(req.user && req.user.role === 'admin'))) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
  const outline = courseOutline(c.id); // chỉ tên bài, thời lượng – KHÔNG có nội dung bài
  let enrollment = null;
  if (req.user) {
    const e = db.prepare('SELECT * FROM enrollments WHERE user_id=? AND course_id=?').get(req.user.id, c.id);
    if (e) {
      enrollment = { id: e.id, state: enrollmentState(e), expires_at: e.expires_at };
      if (activeEnrollment(req.user.id, c.id)) Object.assign(enrollment, enrollmentProgress(e));
    }
  }
  res.json({ course: c, ...outline, enrollment });
});

// ---------- Ghi danh ----------
function consentOk(userId) {
  const p = db.prepare('SELECT consent_account FROM student_profiles WHERE user_id=?').get(userId);
  return !p || p.consent_account === 1; // tài khoản admin không có hồ sơ học sinh
}

function upsertEnrollment(userId, courseId, source, days, actorId) {
  const exp = days ? toDbDate(new Date(Date.now() + days * 86400e3)) : null;
  const e = db.prepare('SELECT * FROM enrollments WHERE user_id=? AND course_id=?').get(userId, courseId);
  if (e) {
    // ghi danh lại: nối tiếp tiến độ cũ, gia hạn
    db.prepare("UPDATE enrollments SET status=CASE WHEN status='completed' THEN 'completed' ELSE 'active' END, expires_at=?, source=? WHERE id=?")
      .run(exp, source, e.id);
    return e.id;
  }
  return db.prepare('INSERT INTO enrollments (user_id, course_id, source, expires_at, created_by) VALUES (?,?,?,?,?)')
    .run(userId, courseId, source, exp, actorId || userId).lastInsertRowid;
}

r.post('/enroll/redeem', A.requireLogin, redeemLimiter, (req, res) => {
  if (!consentOk(req.user.id)) return res.status(403).json({ error: 'Tài khoản chưa có xác nhận đồng ý của phụ huynh. Hãy liên hệ trung tâm.' });
  const code = String((req.body || {}).code || '');
  const row = db.prepare('SELECT * FROM enrollment_codes WHERE code_hash=?').get(A.hashCode(code));
  if (!row) return res.status(400).json({ error: 'Mã kích hoạt không đúng. Hãy kiểm tra lại từng ký tự.' });
  if (row.revoked_at) return res.status(400).json({ error: 'Mã này đã bị thu hồi.' });
  if (row.expires_at && new Date(row.expires_at.replace(' ', 'T') + 'Z') < new Date()) return res.status(400).json({ error: 'Mã này đã hết hạn.' });
  const already = db.prepare('SELECT 1 FROM code_redemptions WHERE code_id=? AND user_id=?').get(row.id, req.user.id);
  if (!already && row.used_count >= row.max_uses) return res.status(400).json({ error: 'Mã này đã được dùng hết lượt.' });
  const courseIds = JSON.parse(row.course_ids);
  const titles = [];
  db.transaction(() => {
    for (const cid of courseIds) {
      const c = db.prepare('SELECT id, title, access_days FROM courses WHERE id=?').get(cid);
      if (!c) continue;
      upsertEnrollment(req.user.id, c.id, 'code', row.access_days || c.access_days, req.user.id);
      titles.push(c.title);
    }
    if (!already) {
      db.prepare('UPDATE enrollment_codes SET used_count=used_count+1 WHERE id=?').run(row.id);
      db.prepare('INSERT INTO code_redemptions (code_id, user_id) VALUES (?,?)').run(row.id, req.user.id);
    }
  })();
  audit(req.user.id, 'code.redeem', 'code:' + row.id, { courses: courseIds });
  res.json({ ok: true, courses: titles });
});

// Tự đăng ký khóa miễn phí
r.post('/courses/:id/enroll', A.requireLogin, (req, res) => {
  const c = db.prepare("SELECT * FROM courses WHERE id=? AND status='published'").get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
  if (!c.is_free) return res.status(403).json({ error: 'Khóa này cần mã kích hoạt hoặc do trung tâm ghi danh.' });
  if (!consentOk(req.user.id)) return res.status(403).json({ error: 'Tài khoản chưa có xác nhận đồng ý của phụ huynh. Hãy liên hệ trung tâm.' });
  upsertEnrollment(req.user.id, c.id, 'self', c.access_days, req.user.id);
  audit(req.user.id, 'enroll.self', 'course:' + c.id);
  res.json({ ok: true });
});

// ---------- Khóa học của tôi ----------
r.get('/me/enrollments', A.requireLogin, (req, res) => {
  const rows = db.prepare(`SELECT e.*, c.slug, c.title, c.cover_emoji, c.language FROM enrollments e
                           JOIN courses c ON c.id=e.course_id WHERE e.user_id=? ORDER BY e.enrolled_at DESC`).all(req.user.id);
  const out = rows.map(e => {
    const state = enrollmentState(e);
    const p = enrollmentProgress(e);
    const next = p.nextLessonId ? db.prepare('SELECT id, title FROM lessons WHERE id=?').get(p.nextLessonId) : null;
    return { id: e.id, course_id: e.course_id, slug: e.slug, title: e.title, cover_emoji: e.cover_emoji, language: e.language,
      state, expires_at: e.expires_at, percent: p.percent, completed: p.completed, required: p.required, next };
  });
  res.json({ enrollments: out });
});

// ---------- Dự án của tôi (sân chơi khi đã đăng nhập) ----------
r.get('/me/projects', A.requireLogin, (req, res) => {
  res.json({ projects: db.prepare('SELECT id, title, updated_at FROM projects WHERE owner_id=? AND lesson_id IS NULL ORDER BY updated_at DESC').all(req.user.id) });
});
r.get('/me/projects/:id', A.requireLogin, (req, res) => {
  const p = db.prepare('SELECT * FROM projects WHERE id=? AND owner_id=?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy dự án.' });
  res.json({ project: { id: p.id, title: p.title, data: JSON.parse(p.data_json), revision: p.revision } });
});
r.post('/me/projects', A.requireLogin, (req, res) => {
  const { title, data } = req.body || {};
  const json = JSON.stringify(data || {});
  if (json.length > 2e6) return res.status(413).json({ error: 'Dự án quá lớn.' });
  const id = db.prepare('INSERT INTO projects (owner_id, title, data_json) VALUES (?,?,?)').run(req.user.id, String(title || 'Dự án mới').slice(0, 120), json).lastInsertRowid;
  res.json({ id, revision: 1 });
});
r.put('/me/projects/:id', A.requireLogin, (req, res) => {
  const { title, data, revision } = req.body || {};
  const p = db.prepare('SELECT * FROM projects WHERE id=? AND owner_id=?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy dự án.' });
  if (revision && revision !== p.revision) return res.status(409).json({ error: 'Dự án vừa được sửa ở máy khác. Tải lại để xem bản mới nhất.', revision: p.revision });
  const json = JSON.stringify(data || {});
  if (json.length > 2e6) return res.status(413).json({ error: 'Dự án quá lớn.' });
  db.prepare("UPDATE projects SET title=?, data_json=?, revision=revision+1, updated_at=datetime('now') WHERE id=?")
    .run(String(title || p.title).slice(0, 120), json, p.id);
  res.json({ ok: true, revision: p.revision + 1 });
});
r.delete('/me/projects/:id', A.requireLogin, (req, res) => {
  db.prepare('DELETE FROM projects WHERE id=? AND owner_id=? AND lesson_id IS NULL').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

module.exports = { router: r, upsertEnrollment };
