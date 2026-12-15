'use strict';
// Màn hình Học: nội dung bài CHỈ trả về khi có ghi danh hiệu lực đúng khóa (kiểm tra ở máy chủ).
const express = require('express');
const { db, activeEnrollment, enrollmentState, courseOutline, enrollmentProgress } = require('./db');
const A = require('./auth');
const judge = require('./judge');

function parseExtras(j) { try { const v = JSON.parse(j || '{}'); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; } }
// Gửi cho trình duyệt: đề, ví dụ, số test – KHÔNG gửi test ẩn (máy chủ chấm)
function publicExtras(lesson) {
  const x = parseExtras(lesson.extras_json);
  return {
    summary: x.summary || '', notes: x.notes || '', examples: x.examples || [],
    exercises: (x.exercises || []).map(e => ({ id: e.id, title: e.title, statement: e.statement, input_desc: e.input_desc, output_desc: e.output_desc, hint: e.hint,
      langs: e.langs, starter: e.starter, samples: e.samples || [], test_count: (e.samples || []).length + (e.tests || []).length, time_limit_ms: e.time_limit_ms })),
  };
}

const r = express.Router();

function lockedResponse(res, course, lesson, reason, user) {
  let state = 'none';
  if (user) {
    const e = db.prepare('SELECT * FROM enrollments WHERE user_id=? AND course_id=?').get(user.id, course.id);
    state = enrollmentState(e);
  }
  return res.status(403).json({
    locked: true,
    reason, // login | not_enrolled | sequence
    enrollment: state,
    course: { id: course.id, slug: course.slug, title: course.title, cover_emoji: course.cover_emoji, is_free: course.is_free },
    lesson: lesson ? { id: lesson.id, title: lesson.title, minutes: lesson.minutes, level: lesson.level } : null,
    outline: courseOutline(course.id),
  });
}

r.get('/learn/:slug/lessons/:lessonId', (req, res) => {
  const course = db.prepare("SELECT * FROM courses WHERE slug=?").get(req.params.slug);
  if (!course || (course.status !== 'published' && !(req.user && req.user.role === 'admin'))) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
  const lesson = db.prepare('SELECT * FROM lessons WHERE id=? AND course_id=?').get(req.params.lessonId, course.id);
  if (!lesson) return res.status(404).json({ error: 'Không tìm thấy bài học.' });

  const isAdmin = req.user && req.user.role === 'admin';
  if (!req.user) return lockedResponse(res, course, lesson, 'login', null);
  const enrollment = activeEnrollment(req.user.id, course.id);
  if (!enrollment && !isAdmin) return lockedResponse(res, course, lesson, 'not_enrolled', req.user);

  const outline = courseOutline(course.id);
  const progress = enrollment ? enrollmentProgress(enrollment) : { lessonDone: {}, stepDone: [], percent: 0 };

  // Học tuần tự: chỉ mở bài khi các bài trước đã xong
  if (course.sequential && enrollment && !isAdmin) {
    const idx = outline.lessons.findIndex(l => l.id === lesson.id);
    const blocked = outline.lessons.slice(0, idx).some(l => !progress.lessonDone[l.id]);
    if (blocked) return lockedResponse(res, course, lesson, 'sequence', req.user);
  }

  const steps = db.prepare('SELECT * FROM lesson_steps WHERE lesson_id=? ORDER BY sort, id').all(lesson.id).map(s => ({
    id: s.id, type: s.type, title: s.title, body: s.body, video_id: s.video_id,
    checkpoints: JSON.parse(s.checkpoints_json || '[]'), checks: JSON.parse(s.checks_json || '[]'), is_required: !!s.is_required,
  }));
  const stepProgress = enrollment ? db.prepare('SELECT step_id, done, video_ratio, segments_json, last_position FROM step_progress WHERE enrollment_id=?')
    .all(enrollment.id).filter(p => steps.some(s => s.id === p.step_id))
    .map(p => ({ step_id: p.step_id, done: !!p.done, video_ratio: p.video_ratio, segments: JSON.parse(p.segments_json), last_position: p.last_position })) : [];

  // Dự án riêng của bài: tạo từ dự án khởi đầu lần đầu vào bài
  let project = db.prepare('SELECT * FROM projects WHERE owner_id=? AND lesson_id=?').get(req.user.id, lesson.id);
  if (!project) {
    const data = lesson.starter_json || JSON.stringify({ version: 1, level: lesson.level });
    const id = db.prepare('INSERT INTO projects (owner_id, lesson_id, enrollment_id, title, data_json) VALUES (?,?,?,?,?)')
      .run(req.user.id, lesson.id, enrollment ? enrollment.id : null, lesson.title, data).lastInsertRowid;
    project = db.prepare('SELECT * FROM projects WHERE id=?').get(id);
  }

  const idx = outline.lessons.findIndex(l => l.id === lesson.id);
  const exProgress = db.prepare('SELECT ex_id, passed, best, total, attempts, lang FROM exercise_progress WHERE user_id=? AND lesson_id=?').all(req.user.id, lesson.id);
  res.json({
    course: { id: course.id, slug: course.slug, title: course.title, sequential: !!course.sequential, code_mode: course.code_mode || 'text', ai_enabled: !!course.ai_enabled },
    extras: publicExtras(lesson), exProgress,
    lesson: { id: lesson.id, title: lesson.title, minutes: lesson.minutes, level: lesson.level, module_id: lesson.module_id,
      starter: lesson.starter_json ? JSON.parse(lesson.starter_json) : null },
    steps, stepProgress,
    project: { id: project.id, data: JSON.parse(project.data_json), revision: project.revision },
    outline, progress: { lessonDone: progress.lessonDone, percent: progress.percent },
    prevId: idx > 0 ? outline.lessons[idx - 1].id : null,
    nextId: idx >= 0 && idx < outline.lessons.length - 1 ? outline.lessons[idx + 1].id : null,
    enrollmentId: enrollment ? enrollment.id : null,
    preview: !enrollment && isAdmin,
  });
});

// Lưu tiến độ một bước (gọi theo lô 15–30 giây hoặc khi xong bước)
r.put('/learn/progress', A.requireLogin, (req, res) => {
  const { stepId, done, videoRatio, segments, position, attempt } = req.body || {};
  const step = db.prepare(`SELECT s.*, l.course_id FROM lesson_steps s JOIN lessons l ON l.id=s.lesson_id WHERE s.id=?`).get(stepId);
  if (!step) return res.status(404).json({ error: 'Không tìm thấy bước học.' });
  const e = activeEnrollment(req.user.id, step.course_id);
  if (!e) return res.status(403).json({ error: 'Chưa ghi danh khóa học này.' });
  const cur = db.prepare('SELECT * FROM step_progress WHERE enrollment_id=? AND step_id=?').get(e.id, step.id);
  const segs = Array.isArray(segments) ? JSON.stringify(segments.slice(0, 200)) : (cur ? cur.segments_json : '[]');
  const ratio = typeof videoRatio === 'number' ? Math.max(0, Math.min(1, videoRatio)) : (cur ? cur.video_ratio : 0);
  const isDone = (cur && cur.done) || !!done ? 1 : 0;
  db.prepare(`INSERT INTO step_progress (enrollment_id, step_id, done, video_ratio, segments_json, last_position, attempts, done_at, updated_at)
              VALUES (?,?,?,?,?,?,?, CASE WHEN ?=1 THEN datetime('now') END, datetime('now'))
              ON CONFLICT(enrollment_id, step_id) DO UPDATE SET
                done=excluded.done, video_ratio=MAX(step_progress.video_ratio, excluded.video_ratio), segments_json=excluded.segments_json,
                last_position=excluded.last_position, attempts=step_progress.attempts + ?,
                done_at=COALESCE(step_progress.done_at, excluded.done_at), updated_at=datetime('now')`)
    .run(e.id, step.id, isDone, ratio, segs, Number(position) || 0, attempt ? 1 : 0, isDone, attempt ? 1 : 0);
  const p = enrollmentProgress(e);
  // Hoàn thành khóa khi đủ bài bắt buộc
  if (p.required > 0 && p.completed === p.required && e.status !== 'completed') {
    db.prepare("UPDATE enrollments SET status='completed', completed_at=datetime('now') WHERE id=?").run(e.id);
  }
  res.json({ ok: true, percent: p.percent, lessonDone: p.lessonDone });
});

// Lưu dự án của bài (nháp)
r.put('/learn/project/:lessonId', A.requireLogin, (req, res) => {
  const { data, revision } = req.body || {};
  const p = db.prepare('SELECT * FROM projects WHERE owner_id=? AND lesson_id=?').get(req.user.id, req.params.lessonId);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy dự án của bài.' });
  if (revision && revision !== p.revision) return res.status(409).json({ error: 'Bài vừa được sửa ở máy khác. Tải lại trang để xem bản mới nhất.', revision: p.revision });
  const json = JSON.stringify(data || {});
  if (json.length > 2e6) return res.status(413).json({ error: 'Dự án quá lớn.' });
  db.prepare("UPDATE projects SET data_json=?, revision=revision+1, updated_at=datetime('now') WHERE id=?").run(json, p.id);
  res.json({ ok: true, revision: p.revision + 1 });
});

// Chấm bài tập vào/ra của bài học (chạy trên máy chủ, cùng máy chấm với Lôi Đài)
const exLimiter = A.rateLimiter({ windowMs: 60e3, max: Number(process.env.EXERCISE_CHECKS_PER_MIN) || 15, key: req => 'exc:' + req.user.id, message: 'Em chấm bài hơi nhanh. Đợi một chút rồi chấm lại nhé.' });
r.post('/learn/exercise/check', A.requireLogin, exLimiter, async (req, res) => {
  const { lessonId, exId, lang, code } = req.body || {};
  const lesson = db.prepare('SELECT l.*, c.status AS cstatus FROM lessons l JOIN courses c ON c.id=l.course_id WHERE l.id=?').get(lessonId);
  if (!lesson) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
  const isAdmin = req.user.role === 'admin';
  if (!isAdmin && !activeEnrollment(req.user.id, lesson.course_id)) return res.status(403).json({ error: 'Em cần ghi danh khóa học để chấm bài tập.' });
  const ex = (parseExtras(lesson.extras_json).exercises || []).find(e => e.id === exId);
  if (!ex) return res.status(404).json({ error: 'Không tìm thấy bài tập.' });
  if (!['python', 'cpp'].includes(lang) || !(ex.langs || ['python', 'cpp']).includes(lang)) return res.status(400).json({ error: 'Bài tập này không nhận ngôn ngữ đó.' });
  const src = String(code || '');
  if (!src.trim()) return res.status(400).json({ error: 'Em chưa viết code.' });
  if (src.length > 64 * 1024) return res.status(400).json({ error: 'Code dài quá (tối đa 64 KB).' });
  const tests = [...(ex.samples || []).map(t => ({ ...t, sample: true })), ...(ex.tests || []).map(t => ({ ...t, sample: false }))];
  let r;
  try { r = await judge.judgeNow({ lang, code: src, tests, timeLimitMs: ex.time_limit_ms || 2000, points: 100 }); }
  catch (e) { return res.status(500).json({ error: 'Máy chấm đang bận, em thử lại sau ít giây.' }); }
  const ok = r.verdict === 'AC';
  db.prepare(`INSERT INTO exercise_progress (user_id, lesson_id, ex_id, passed, best, total, attempts, lang, updated_at) VALUES (?,?,?,?,?,?,1,?,datetime('now'))
              ON CONFLICT(user_id, lesson_id, ex_id) DO UPDATE SET passed=MAX(passed, excluded.passed), best=MAX(best, excluded.best), total=excluded.total,
              attempts=attempts+1, lang=excluded.lang, updated_at=datetime('now')`).run(req.user.id, lesson.id, ex.id, ok ? 1 : 0, r.passed, r.total, lang);
  res.json({ ok, verdict: r.verdict, passed: r.passed, total: r.total, time_ms: r.time_ms, message: r.message || '', detail: r.detail });
});

module.exports = { router: r };
