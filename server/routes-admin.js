'use strict';
// Quản trị: học sinh, ghi danh, mã kích hoạt, khóa học, nhật ký
const express = require('express');
const { db, audit, enrollmentState, enrollmentProgress, courseOutline, toDbDate, parseDbDate } = require('./db');
const A = require('./auth');
const { upsertEnrollment } = require('./routes-public');

const r = express.Router();
r.use(A.requireAdmin);

const str = (v, max = 200) => (v == null ? '' : String(v).trim().slice(0, max));
const intOrNull = v => (v === '' || v == null || isNaN(+v) ? null : Math.round(+v));

// ============ HỌC SINH ============
function slugUser(fullName) {
  const base = fullName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd')
    .toLowerCase().replace(/[^a-z\s]/g, '').trim().split(/\s+/);
  if (!base[0]) return 'hs';
  const last = base[base.length - 1];
  const initials = base.slice(0, -1).map(w => w[0]).join('');
  return (last + initials).slice(0, 16) || 'hs';
}
function uniqueUsername(base) {
  let u = base, n = 1;
  while (db.prepare('SELECT 1 FROM users WHERE username=?').get(u)) { n++; u = base + n; }
  return u;
}
function createStudent(p, actorId) {
  const fullName = str(p.full_name, 120);
  if (!fullName) throw new Error('Thiếu họ tên học sinh.');
  const username = p.username ? str(p.username, 40).toLowerCase().replace(/[^a-z0-9_.]/g, '') : uniqueUsername(slugUser(fullName));
  if (!username) throw new Error('Tên đăng nhập không hợp lệ.');
  if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) throw new Error(`Tên đăng nhập "${username}" đã có.`);
  const password = p.password ? String(p.password) : A.tempPassword();
  const displayName = str(p.display_name, 60) || fullName.split(/\s+/).slice(-1)[0];
  const id = db.prepare('INSERT INTO users (username, password_hash, role, display_name, must_change_password) VALUES (?,?,?,?,1)')
    .run(username, A.hashPassword(password), 'student', displayName).lastInsertRowid;
  const consent = p.consent_account ? 1 : 0;
  db.prepare(`INSERT INTO student_profiles (user_id, full_name, birth_year, school_grade, guardian_name, guardian_contact, consent_account, consent_at, internal_note, school, email)
              VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, fullName, intOrNull(p.birth_year), str(p.school_grade, 30) || null, str(p.guardian_name, 120) || null,
      str(p.guardian_contact, 120) || null, consent, consent ? toDbDate(new Date()) : null, str(p.internal_note, 1000) || null, str(p.school, 120), str(p.email, 120));
  audit(actorId, 'student.create', 'user:' + id, { username });
  return { id, username, password, full_name: fullName };
}

r.get('/students', (req, res) => {
  const q = '%' + str(req.query.q, 60).toLowerCase() + '%';
  const courseId = intOrNull(req.query.course);
  const status = str(req.query.status, 20);
  let sql = `SELECT u.id, u.username, u.display_name, u.status, u.last_login_at, u.created_at,
                    p.full_name, p.birth_year, p.consent_account, p.guardian_name, p.guardian_contact, p.school_grade, p.school, p.email, u.signup_source,
                    (SELECT COUNT(*) FROM enrollments e WHERE e.user_id=u.id AND e.status IN ('active','completed')) AS course_count
             FROM users u JOIN student_profiles p ON p.user_id=u.id
             WHERE u.role='student' AND (lower(p.full_name) LIKE ? OR u.username LIKE ? OR lower(p.school) LIKE ? OR p.guardian_contact LIKE ? OR lower(p.email) LIKE ?)`;
  const args = [q, q, q, q, q];
  if (status === 'locked' || status === 'active') { sql += ' AND u.status=?'; args.push(status); }
  if (status === 'no_consent') sql += ' AND p.consent_account=0';
  if (status === 'self') sql += " AND u.signup_source='self'";
  if (courseId) { sql += ' AND EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=u.id AND e.course_id=?)'; args.push(courseId); }
  sql += ' ORDER BY u.created_at DESC LIMIT 500';
  res.json({ students: db.prepare(sql).all(...args) });
});

r.post('/students', (req, res) => {
  try { res.json({ student: createStudent(req.body || {}, req.user.id) }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// Nhập hàng loạt: mỗi dòng "Họ tên, Năm sinh, Lớp, Phụ huynh, Liên hệ"
r.post('/students/import', (req, res) => {
  const text = String((req.body || {}).csv || '');
  const consent = !!(req.body || {}).consent_account;
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length > 500) return res.status(400).json({ error: 'Mỗi lần nhập tối đa 500 dòng.' });
  const created = [], errors = [];
  lines.forEach((line, i) => {
    const cols = line.split(/[,;\t]/).map(s => s.trim());
    if (i === 0 && /họ\s*tên|ho\s*ten/i.test(cols[0])) return; // bỏ dòng tiêu đề
    try {
      created.push(createStudent({ full_name: cols[0], birth_year: cols[1], school_grade: cols[2], guardian_name: cols[3], guardian_contact: cols[4], consent_account: consent }, req.user.id));
    } catch (e) { errors.push({ line: i + 1, text: line, error: e.message }); }
  });
  res.json({ created, errors });
});

r.get('/students/:id', (req, res) => {
  const u = db.prepare(`SELECT u.id, u.username, u.display_name, u.status, u.last_login_at, u.created_at, p.*
                        FROM users u JOIN student_profiles p ON p.user_id=u.id WHERE u.id=?`).get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  const enrollments = db.prepare(`SELECT e.*, c.title, c.slug FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.user_id=? ORDER BY e.enrolled_at DESC`)
    .all(u.id).map(e => ({ ...e, state: enrollmentState(e), ...(() => { const p = enrollmentProgress(e); return { percent: p.percent, completed: p.completed, required: p.required }; })() }));
  const projects = db.prepare('SELECT id, title, lesson_id, updated_at FROM projects WHERE owner_id=? ORDER BY updated_at DESC LIMIT 50').all(u.id);
  const week = db.prepare(`SELECT COUNT(*) AS n FROM step_progress sp JOIN enrollments e ON e.id=sp.enrollment_id
                           WHERE e.user_id=? AND sp.updated_at > datetime('now','-7 days')`).get(u.id).n;
  res.json({ student: u, enrollments, projects, activity: { steps_last_7_days: week } });
});

r.patch('/students/:id', (req, res) => {
  const b = req.body || {};
  const u = db.prepare("SELECT * FROM users WHERE id=? AND role='student'").get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  const p = db.prepare('SELECT * FROM student_profiles WHERE user_id=?').get(u.id);
  if ('status' in b && ['active', 'locked'].includes(b.status)) {
    db.prepare('UPDATE users SET status=? WHERE id=?').run(b.status, u.id);
    if (b.status === 'locked') db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
  }
  if ('display_name' in b) db.prepare('UPDATE users SET display_name=? WHERE id=?').run(str(b.display_name, 60) || u.display_name, u.id);
  const f = {
    full_name: 'full_name' in b ? str(b.full_name, 120) || p.full_name : p.full_name,
    birth_year: 'birth_year' in b ? intOrNull(b.birth_year) : p.birth_year,
    school_grade: 'school_grade' in b ? str(b.school_grade, 30) || null : p.school_grade,
    guardian_name: 'guardian_name' in b ? str(b.guardian_name, 120) || null : p.guardian_name,
    guardian_contact: 'guardian_contact' in b ? str(b.guardian_contact, 120) || null : p.guardian_contact,
    internal_note: 'internal_note' in b ? str(b.internal_note, 1000) || null : p.internal_note,
    consent_account: 'consent_account' in b ? (b.consent_account ? 1 : 0) : p.consent_account,
    school: 'school' in b ? str(b.school, 120) : p.school,
    email: 'email' in b ? str(b.email, 120) : p.email,
  };
  const consentAt = f.consent_account && !p.consent_account ? toDbDate(new Date()) : (f.consent_account ? p.consent_at : null);
  db.prepare(`UPDATE student_profiles SET full_name=?, birth_year=?, school_grade=?, guardian_name=?, guardian_contact=?, internal_note=?, consent_account=?, consent_at=?, school=?, email=? WHERE user_id=?`)
    .run(f.full_name, f.birth_year, f.school_grade, f.guardian_name, f.guardian_contact, f.internal_note, f.consent_account, consentAt, f.school || '', f.email || '', u.id);
  audit(req.user.id, 'student.update', 'user:' + u.id, Object.keys(b));
  res.json({ ok: true });
});

r.post('/students/:id/reset-password', (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id=? AND role='student'").get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  const pw = A.tempPassword();
  db.prepare('UPDATE users SET password_hash=?, must_change_password=1 WHERE id=?').run(A.hashPassword(pw), u.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
  audit(req.user.id, 'student.reset_password', 'user:' + u.id);
  res.json({ username: u.username, password: pw });
});

r.delete('/students/:id', (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id=? AND role='student'").get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  db.prepare('DELETE FROM users WHERE id=?').run(u.id);
  audit(req.user.id, 'student.delete', 'user:' + u.id, { username: u.username });
  res.json({ ok: true });
});

// ============ GHI DANH ============
r.post('/enrollments', (req, res) => {
  const { userIds, courseId, days } = req.body || {};
  const c = db.prepare('SELECT * FROM courses WHERE id=?').get(courseId);
  if (!c) return res.status(400).json({ error: 'Chưa chọn khóa học.' });
  const ids = (Array.isArray(userIds) ? userIds : []).map(Number).filter(Boolean);
  const results = [];
  db.transaction(() => {
    for (const uid of ids) {
      const u = db.prepare("SELECT u.id, p.consent_account FROM users u JOIN student_profiles p ON p.user_id=u.id WHERE u.id=?").get(uid);
      if (!u) continue;
      if (!u.consent_account) { results.push({ userId: uid, error: 'Chưa có đồng ý của phụ huynh' }); continue; }
      upsertEnrollment(uid, c.id, 'admin', intOrNull(days) || c.access_days, req.user.id);
      results.push({ userId: uid, ok: true });
    }
  })();
  audit(req.user.id, 'enroll.admin', 'course:' + c.id, { users: ids });
  res.json({ results });
});

r.patch('/enrollments/:id', (req, res) => {
  const e = db.prepare('SELECT * FROM enrollments WHERE id=?').get(req.params.id);
  if (!e) return res.status(404).json({ error: 'Không tìm thấy ghi danh.' });
  const { status, extendDays } = req.body || {};
  if (status && ['active', 'paused', 'cancelled'].includes(status)) db.prepare('UPDATE enrollments SET status=? WHERE id=?').run(status, e.id);
  if (extendDays) {
    const base = e.expires_at && new Date(e.expires_at.replace(' ', 'T') + 'Z') > new Date() ? new Date(e.expires_at.replace(' ', 'T') + 'Z') : new Date();
    db.prepare('UPDATE enrollments SET expires_at=? WHERE id=?').run(toDbDate(new Date(base.getTime() + Number(extendDays) * 86400e3)), e.id);
  }
  audit(req.user.id, 'enroll.update', 'enrollment:' + e.id, req.body);
  res.json({ ok: true });
});

// ============ MÃ KÍCH HOẠT ============
r.get('/codes', (req, res) => {
  const rows = db.prepare('SELECT id, code_hint, code_plain, course_ids, batch_label, max_uses, used_count, access_days, expires_at, revoked_at, created_at FROM enrollment_codes ORDER BY id DESC LIMIT 5000').all();
  const titles = Object.fromEntries(db.prepare('SELECT id, title FROM courses').all().map(c => [c.id, c.title]));
  const uses = db.prepare(`SELECT r.code_id, r.redeemed_at, u.id AS user_id, u.username, u.display_name, p.full_name, p.school_grade, p.school
      FROM code_redemptions r JOIN users u ON u.id = r.user_id LEFT JOIN student_profiles p ON p.user_id = u.id ORDER BY r.redeemed_at`).all();
  const byCode = new Map();
  for (const u of uses) { if (!byCode.has(u.code_id)) byCode.set(u.code_id, []); byCode.get(u.code_id).push(u); }
  const now = new Date();
  res.json({ codes: rows.map(r0 => {
    const users = byCode.get(r0.id) || [];
    const state = r0.revoked_at ? 'revoked' : (r0.expires_at && parseDbDate(r0.expires_at) < now) ? 'expired' : r0.used_count >= r0.max_uses ? 'used' : r0.used_count > 0 ? 'partial' : 'unused';
    return { ...r0, code: r0.code_plain || null, state, users, courses: JSON.parse(r0.course_ids).map(id => titles[id] || ('#' + id)) };
  }) });
});

r.patch('/codes/:id/restore', (req, res) => {
  db.prepare('UPDATE enrollment_codes SET revoked_at=NULL WHERE id=?').run(req.params.id);
  audit(req.user.id, 'code.restore', 'code:' + req.params.id);
  res.json({ ok: true });
});

r.post('/codes', (req, res) => {
  const { courseIds, count, maxUses, expiresDays, accessDays, batch } = req.body || {};
  const ids = (Array.isArray(courseIds) ? courseIds : [courseIds]).map(Number).filter(id => db.prepare('SELECT 1 FROM courses WHERE id=?').get(id));
  if (!ids.length) return res.status(400).json({ error: 'Chọn ít nhất một khóa học.' });
  const n = Math.min(Math.max(parseInt(count, 10) || 1, 1), 500);
  const exp = intOrNull(expiresDays) ? toDbDate(new Date(Date.now() + intOrNull(expiresDays) * 86400e3)) : null;
  const codes = [];
  const ins = db.prepare('INSERT INTO enrollment_codes (code_hash, code_hint, code_plain, course_ids, batch_label, max_uses, access_days, expires_at, created_by) VALUES (?,?,?,?,?,?,?,?,?)');
  db.transaction(() => {
    while (codes.length < n) {
      const c = A.newActivationCode();
      try {
        ins.run(A.hashCode(c), c.slice(-4), c, JSON.stringify(ids), str(batch, 60), Math.max(parseInt(maxUses, 10) || 1, 1), intOrNull(accessDays), exp, req.user.id);
        codes.push(c);
      } catch (_) { /* trùng mã (rất hiếm) – sinh lại */ }
    }
  })();
  audit(req.user.id, 'code.create', 'courses:' + ids.join(','), { count: n, batch });
  res.json({ codes });
});

r.patch('/codes/:id/revoke', (req, res) => {
  db.prepare("UPDATE enrollment_codes SET revoked_at=datetime('now') WHERE id=?").run(req.params.id);
  audit(req.user.id, 'code.revoke', 'code:' + req.params.id);
  res.json({ ok: true });
});

// ============ KHÓA HỌC ============
r.get('/courses', (req, res) => {
  res.json({ courses: db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM lessons l WHERE l.course_id=c.id) AS lesson_count,
      (SELECT COUNT(*) FROM enrollments e WHERE e.course_id=c.id AND e.status IN ('active','completed')) AS enrolled
      FROM courses c ORDER BY c.sort, c.id`).all() });
});

// Nội dung mặt Code của bài: tóm tắt, ghi chú, ví dụ, bài tập vào/ra
function parseExtras(j) { try { const v = JSON.parse(j || '{}'); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; } }
function cleanExtras(x) {
  x = x && typeof x === 'object' ? x : {};
  const MAX_IO = 1000000; // test lớn hơn sẽ bị từ chối thay vì cắt (cắt làm hỏng test)
  let tooBig = '';
  const io = t => { const o = { input: String(t.input ?? '').replace(/\r/g, ''), output: String(t.output ?? '').replace(/\r/g, '') }; if (o.input.length > MAX_IO || o.output.length > MAX_IO) tooBig = tooBig || 'x'; return o; };
  const examples = (Array.isArray(x.examples) ? x.examples : []).slice(0, 20).map(e => ({ title: str(e.title, 160), lang: e.lang === 'cpp' ? 'cpp' : 'python', code: String(e.code || '').slice(0, 8000), explain: str(e.explain, 3000) })).filter(e => e.code.trim() || e.title);
  const seen = new Set();
  const exercises = (Array.isArray(x.exercises) ? x.exercises : []).slice(0, 20).map((e, i) => {
    let id = str(e.id, 40).replace(/[^\w-]/g, '') || 'bt' + (i + 1);
    while (seen.has(id)) id += 'x';
    seen.add(id);
    const langs = (Array.isArray(e.langs) ? e.langs : ['python', 'cpp']).filter(l => l === 'python' || l === 'cpp');
    return { id, title: str(e.title, 160) || 'Bài tập ' + (i + 1), statement: str(e.statement, 8000), input_desc: str(e.input_desc, 2000), output_desc: str(e.output_desc, 2000),
      hint: str(e.hint, 2000), langs: langs.length ? langs : ['python', 'cpp'], starter: { python: String((e.starter || {}).python || '').slice(0, 8000), cpp: String((e.starter || {}).cpp || '').slice(0, 8000) },
      samples: (Array.isArray(e.samples) ? e.samples : []).slice(0, 10).map(io), tests: (Array.isArray(e.tests) ? e.tests : []).slice(0, 50).map(io),
      time_limit_ms: Math.max(200, Math.min(10000, parseInt(e.time_limit_ms, 10) || 2000)) };
  });
  if (tooBig) return { error: 'Có test bài tập dài hơn 1 000 000 ký tự. Bài tập trong bài học nên dùng test nhỏ hơn (test rất lớn hãy đưa vào Lôi Đài).' };
  for (const e of exercises) if (!e.samples.length && !e.tests.length) return { error: `Bài tập “${e.title}” chưa có test nào (ví dụ hoặc test ẩn).` };
  return { value: { summary: str(x.summary, 20000), notes: str(x.notes, 20000), examples, exercises } };
}

function courseFields(b) {
  return {
    slug: str(b.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, ''),
    title: str(b.title, 160), summary: str(b.summary, 300), description: str(b.description, 5000),
    cover_emoji: str(b.cover_emoji, 8) || '🎮', intro_video_id: parseYouTubeId(b.intro_video_id),
    age_min: intOrNull(b.age_min), age_max: intOrNull(b.age_max), language: str(b.language, 40) || 'Khối + Python',
    level: str(b.level, 40) || 'Cơ bản', is_free: b.is_free ? 1 : 0, access_days: intOrNull(b.access_days) || 365,
    sequential: b.sequential ? 1 : 0, ai_enabled: b.ai_enabled === undefined ? 1 : (b.ai_enabled ? 1 : 0), status: ['draft', 'published', 'hidden'].includes(b.status) ? b.status : 'draft', sort: intOrNull(b.sort) || 0,
    code_mode: b.code_mode === 'blocks' ? 'blocks' : 'text',
  };
}

function parseYouTubeId(v) {
  const s = str(v, 300);
  if (!s) return '';
  const m = s.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : '';
}

r.post('/courses', (req, res) => {
  const f = courseFields(req.body || {});
  if (!f.title || !f.slug) return res.status(400).json({ error: 'Cần tên khóa học và đường dẫn (slug).' });
  try {
    const id = db.prepare(`INSERT INTO courses (slug,title,summary,description,cover_emoji,intro_video_id,age_min,age_max,language,level,is_free,access_days,sequential,ai_enabled,status,sort,code_mode)
      VALUES (@slug,@title,@summary,@description,@cover_emoji,@intro_video_id,@age_min,@age_max,@language,@level,@is_free,@access_days,@sequential,@ai_enabled,@status,@sort,@code_mode)`).run(f).lastInsertRowid;
    audit(req.user.id, 'course.create', 'course:' + id);
    res.json({ id });
  } catch (e) { res.status(400).json({ error: 'Đường dẫn (slug) đã được dùng cho khóa khác.' }); }
});

r.get('/courses/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM courses WHERE id=?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
  const outline = courseOutline(c.id);
  const lessons = db.prepare('SELECT * FROM lessons WHERE course_id=?').all(c.id);
  const steps = db.prepare('SELECT s.* FROM lesson_steps s JOIN lessons l ON l.id=s.lesson_id WHERE l.course_id=? ORDER BY s.sort, s.id').all(c.id);
  res.json({ course: c, modules: outline.modules,
    lessons: outline.lessons.map(l => {
      const full = lessons.find(x => x.id === l.id);
      return { ...full, starter: full.starter_json ? JSON.parse(full.starter_json) : null, starter_json: undefined, extras: parseExtras(full.extras_json), extras_json: undefined,
        steps: steps.filter(s => s.lesson_id === l.id).map(s => ({ ...s, checkpoints: JSON.parse(s.checkpoints_json), checks: JSON.parse(s.checks_json), checkpoints_json: undefined, checks_json: undefined })) };
    }) });
});

r.put('/courses/:id', (req, res) => {
  const f = courseFields(req.body || {});
  if (!f.title || !f.slug) return res.status(400).json({ error: 'Cần tên khóa học và đường dẫn (slug).' });
  try {
    db.prepare(`UPDATE courses SET slug=@slug,title=@title,summary=@summary,description=@description,cover_emoji=@cover_emoji,intro_video_id=@intro_video_id,
      age_min=@age_min,age_max=@age_max,language=@language,level=@level,is_free=@is_free,access_days=@access_days,sequential=@sequential,ai_enabled=@ai_enabled,status=@status,sort=@sort,code_mode=@code_mode WHERE id=@id`)
      .run({ ...f, id: Number(req.params.id) });
    audit(req.user.id, 'course.update', 'course:' + req.params.id);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: 'Đường dẫn (slug) đã được dùng cho khóa khác.' }); }
});

r.delete('/courses/:id', (req, res) => {
  const n = db.prepare("SELECT COUNT(*) AS n FROM enrollments WHERE course_id=? AND status IN ('active','completed')").get(req.params.id).n;
  if (n > 0) return res.status(400).json({ error: `Khóa đang có ${n} học sinh ghi danh. Hãy chuyển sang trạng thái Ẩn thay vì xóa.` });
  db.prepare('DELETE FROM courses WHERE id=?').run(req.params.id);
  audit(req.user.id, 'course.delete', 'course:' + req.params.id);
  res.json({ ok: true });
});

// Chương
r.post('/courses/:id/modules', (req, res) => {
  const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 AS s FROM course_modules WHERE course_id=?').get(req.params.id).s;
  const id = db.prepare('INSERT INTO course_modules (course_id, title, sort) VALUES (?,?,?)').run(req.params.id, str((req.body || {}).title, 160) || 'Chương mới', sort).lastInsertRowid;
  res.json({ id });
});
r.put('/modules/:id', (req, res) => {
  const b = req.body || {};
  const m = db.prepare('SELECT * FROM course_modules WHERE id=?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Không tìm thấy chương.' });
  db.prepare('UPDATE course_modules SET title=?, sort=? WHERE id=?').run(str(b.title, 160) || m.title, intOrNull(b.sort) ?? m.sort, m.id);
  res.json({ ok: true });
});
r.delete('/modules/:id', (req, res) => { db.prepare('DELETE FROM course_modules WHERE id=?').run(req.params.id); res.json({ ok: true }); });

// Bài học
r.post('/courses/:id/lessons', (req, res) => {
  const b = req.body || {};
  const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 AS s FROM lessons WHERE course_id=?').get(req.params.id).s;
  const id = db.prepare('INSERT INTO lessons (course_id, module_id, title, sort) VALUES (?,?,?,?)')
    .run(req.params.id, intOrNull(b.module_id), str(b.title, 160) || 'Bài mới', sort).lastInsertRowid;
  res.json({ id });
});
r.put('/lessons/:id', (req, res) => {
  const b = req.body || {};
  const l = db.prepare('SELECT * FROM lessons WHERE id=?').get(req.params.id);
  if (!l) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
  const starter = 'starter' in b ? (b.starter ? JSON.stringify(b.starter) : null) : l.starter_json;
  if ('extras' in b) {
    const ex = cleanExtras(b.extras);
    if (ex.error) return res.status(400).json({ error: ex.error });
    db.prepare('UPDATE lessons SET extras_json=? WHERE id=?').run(JSON.stringify(ex.value), l.id);
  }
  db.prepare('UPDATE lessons SET title=?, module_id=?, minutes=?, is_required=?, level=?, sort=?, starter_json=? WHERE id=?')
    .run(str(b.title, 160) || l.title, 'module_id' in b ? intOrNull(b.module_id) : l.module_id, intOrNull(b.minutes) ?? l.minutes,
      'is_required' in b ? (b.is_required ? 1 : 0) : l.is_required, Math.min(4, Math.max(1, intOrNull(b.level) ?? l.level)),
      intOrNull(b.sort) ?? l.sort, starter, l.id);
  audit(req.user.id, 'lesson.update', 'lesson:' + l.id);
  res.json({ ok: true });
});
r.delete('/lessons/:id', (req, res) => { db.prepare('DELETE FROM lessons WHERE id=?').run(req.params.id); res.json({ ok: true }); });

// Bước học
r.post('/lessons/:id/steps', (req, res) => {
  const b = req.body || {};
  const type = ['video', 'reading', 'code_task'].includes(b.type) ? b.type : 'reading';
  const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 AS s FROM lesson_steps WHERE lesson_id=?').get(req.params.id).s;
  const titles = { video: 'Xem video', reading: 'Đọc', code_task: 'Thử code' };
  const id = db.prepare('INSERT INTO lesson_steps (lesson_id, type, title, sort) VALUES (?,?,?,?)').run(req.params.id, type, str(b.title, 160) || titles[type], sort).lastInsertRowid;
  res.json({ id });
});
r.put('/steps/:id', (req, res) => {
  const b = req.body || {};
  const s = db.prepare('SELECT * FROM lesson_steps WHERE id=?').get(req.params.id);
  if (!s) return res.status(404).json({ error: 'Không tìm thấy bước học.' });
  const cps = Array.isArray(b.checkpoints) ? b.checkpoints.map(c => ({ t: Number(c.t) || 0, task: str(c.task, 500), ...(c.starter ? { starter: c.starter } : {}) })).sort((a, b2) => a.t - b2.t) : JSON.parse(s.checkpoints_json);
  const checks = Array.isArray(b.checks) ? b.checks.slice(0, 30) : JSON.parse(s.checks_json);
  db.prepare('UPDATE lesson_steps SET title=?, body=?, video_id=?, checkpoints_json=?, checks_json=?, is_required=?, sort=? WHERE id=?')
    .run(str(b.title, 160) || s.title, 'body' in b ? str(b.body, 20000) : s.body, 'video_id' in b ? parseYouTubeId(b.video_id) : s.video_id,
      JSON.stringify(cps), JSON.stringify(checks), 'is_required' in b ? (b.is_required ? 1 : 0) : s.is_required, intOrNull(b.sort) ?? s.sort, s.id);
  res.json({ ok: true, video_id: 'video_id' in b ? parseYouTubeId(b.video_id) : s.video_id });
});
r.delete('/steps/:id', (req, res) => { db.prepare('DELETE FROM lesson_steps WHERE id=?').run(req.params.id); res.json({ ok: true }); });

// ============ AI MENTOR ============
r.get('/ai/messages', (req, res) => {
  const flagged = req.query.flagged === '1';
  const rows = db.prepare(`SELECT m.id, m.mode, m.level, m.language, m.question, m.answer, m.status, m.flagged, m.provider, m.tokens_in, m.tokens_out, m.created_at,
      u.username, s.title AS step_title FROM ai_messages m JOIN users u ON u.id=m.user_id LEFT JOIN lesson_steps s ON s.id=m.step_id
      ${flagged ? 'WHERE m.flagged=1' : ''} ORDER BY m.id DESC LIMIT 200`).all();
  const ai = require('./ai');
  const today = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(tokens_in),0) tin, COALESCE(SUM(tokens_out),0) tout,
      SUM(status='blocked') blocked, SUM(flagged) flagged FROM ai_messages WHERE date(created_at,'+7 hours')=date('now','+7 hours')`).get();
  res.json({ messages: rows, today, provider: ai.PROVIDER, model: ai.MODEL, daily_limit: ai.DAILY });
});

// ============ NHẬT KÝ ============
r.get('/audit', (req, res) => {
  res.json({ logs: db.prepare(`SELECT a.*, u.username FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 300`).all() });
});

r.get('/stats', (req, res) => {
  res.json({
    students: db.prepare("SELECT COUNT(*) n FROM users WHERE role='student'").get().n,
    enrollments: db.prepare("SELECT COUNT(*) n FROM enrollments WHERE status IN ('active','completed')").get().n,
    courses: db.prepare("SELECT COUNT(*) n FROM courses WHERE status='published'").get().n,
    codes_unused: db.prepare("SELECT COALESCE(SUM(max_uses-used_count),0) n FROM enrollment_codes WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > datetime('now'))").get().n,
  });
});

module.exports = { router: r, parseYouTubeId };
