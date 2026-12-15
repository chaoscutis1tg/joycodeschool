'use strict';
// Cơ sở dữ liệu SQLite cho bản demo JOYCODER.
// Một file duy nhất (data/joycoder.db) – sao lưu bằng cách copy file khi máy chủ đang tắt
// hoặc dùng lệnh `sqlite3 data/joycoder.db ".backup backup.db"`.
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, 'joycoder.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',          -- admin | student
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',         -- active | locked
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);
-- Hồ sơ học sinh tách khỏi users để giới hạn quyền xem (mục 6.11 đề án)
CREATE TABLE IF NOT EXISTS student_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  birth_year INTEGER,
  school_grade TEXT,
  guardian_name TEXT,
  guardian_contact TEXT,
  consent_account INTEGER NOT NULL DEFAULT 0,    -- đồng ý của phụ huynh cho tài khoản & học tập
  consent_at TEXT,
  internal_note TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  cover_emoji TEXT NOT NULL DEFAULT '🎮',
  intro_video_id TEXT NOT NULL DEFAULT '',
  age_min INTEGER, age_max INTEGER,
  language TEXT NOT NULL DEFAULT 'Khối + Python',
  level TEXT NOT NULL DEFAULT 'Cơ bản',
  is_free INTEGER NOT NULL DEFAULT 0,
  access_days INTEGER NOT NULL DEFAULT 365,
  sequential INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',          -- draft | published | hidden
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS course_modules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id INTEGER REFERENCES course_modules(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 15,
  is_required INTEGER NOT NULL DEFAULT 1,
  level INTEGER NOT NULL DEFAULT 2,              -- bậc thang ①–④
  starter_json TEXT,                             -- dự án khởi đầu của bài
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS lesson_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                            -- video | reading | code_task
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',                 -- nội dung đọc / nhiệm vụ
  video_id TEXT NOT NULL DEFAULT '',
  checkpoints_json TEXT NOT NULL DEFAULT '[]',   -- [{t, task, starter?}]
  checks_json TEXT NOT NULL DEFAULT '[]',        -- bộ kiểm tra tự động
  is_required INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS enrollments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  source TEXT NOT NULL,                          -- admin | code | self
  status TEXT NOT NULL DEFAULT 'active',         -- active | paused | cancelled | completed
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT,
  completed_at TEXT,
  created_by INTEGER,
  UNIQUE(user_id, course_id)
);
CREATE TABLE IF NOT EXISTS enrollment_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash TEXT NOT NULL UNIQUE,
  code_hint TEXT NOT NULL,                       -- 4 ký tự cuối để tra cứu, không lưu mã gốc
  course_ids TEXT NOT NULL,                      -- JSON mảng id khóa (combo)
  batch_label TEXT NOT NULL DEFAULT '',
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  access_days INTEGER,
  expires_at TEXT,
  revoked_at TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS code_redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_id INTEGER NOT NULL REFERENCES enrollment_codes(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  redeemed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS step_progress (
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  step_id INTEGER NOT NULL REFERENCES lesson_steps(id) ON DELETE CASCADE,
  done INTEGER NOT NULL DEFAULT 0,
  video_ratio REAL NOT NULL DEFAULT 0,
  segments_json TEXT NOT NULL DEFAULT '[]',
  last_position REAL NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (enrollment_id, step_id)
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id INTEGER REFERENCES lessons(id) ON DELETE CASCADE,
  enrollment_id INTEGER REFERENCES enrollments(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'Dự án mới',
  data_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_projects_lesson ON projects(owner_id, lesson_id) WHERE lesson_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_projects_owner ON projects(owner_id, updated_at);
CREATE INDEX IF NOT EXISTS ix_enroll_course ON enrollments(course_id, status);
CREATE INDEX IF NOT EXISTS ix_lessons_course ON lessons(course_id, sort);
CREATE INDEX IF NOT EXISTS ix_steps_lesson ON lesson_steps(lesson_id, sort);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS ai_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  step_id INTEGER,
  mode TEXT NOT NULL,
  level INTEGER,
  language TEXT,
  question TEXT,
  answer TEXT,
  provider TEXT,
  tokens_in INTEGER DEFAULT 0,
  tokens_out INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',             -- ok | blocked | error
  flagged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_ai_user_day ON ai_messages(user_id, created_at);
`);
// Bổ sung cột cho cơ sở dữ liệu tạo từ bản trước
const courseCols = db.prepare('PRAGMA table_info(courses)').all().map(c => c.name);
if (!courseCols.includes('ai_enabled')) db.exec('ALTER TABLE courses ADD COLUMN ai_enabled INTEGER NOT NULL DEFAULT 1');

// ---- Bản 2.2: đăng ký tự do, mã hiện rõ, thống kê, Lôi Đài ----
const addCol = (table, col, def) => {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
};
addCol('student_profiles', 'school', "TEXT NOT NULL DEFAULT ''");
addCol('student_profiles', 'email', "TEXT NOT NULL DEFAULT ''");
addCol('users', 'signup_source', "TEXT NOT NULL DEFAULT 'admin'");   // admin | self
addCol('users', 'last_seen_at', 'TEXT');
addCol('enrollment_codes', 'code_plain', 'TEXT');                     // mã đầy đủ để quản trị xem lại (mã tạo trước bản 2.2 chỉ còn 4 ký tự cuối)
db.exec(`
CREATE TABLE IF NOT EXISTS activity (
  day TEXT NOT NULL,                 -- YYYY-MM-DD theo giờ Việt Nam
  vid TEXT NOT NULL,                 -- mã trình duyệt ẩn danh (cookie)
  kind TEXT NOT NULL,                -- visit | try | learn | arena
  user_id INTEGER,
  PRIMARY KEY (day, vid, kind)
);
CREATE INDEX IF NOT EXISTS ix_activity_day ON activity(day, kind);
CREATE TABLE IF NOT EXISTS arenas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',          -- draft | published
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS arena_problems (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  arena_id INTEGER NOT NULL REFERENCES arenas(id) ON DELETE CASCADE,
  sort INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  statement TEXT NOT NULL DEFAULT '',
  input_desc TEXT NOT NULL DEFAULT '',
  output_desc TEXT NOT NULL DEFAULT '',
  points INTEGER NOT NULL DEFAULT 100,
  time_limit_ms INTEGER NOT NULL DEFAULT 2000,
  langs TEXT NOT NULL DEFAULT 'python,cpp',
  samples_json TEXT NOT NULL DEFAULT '[]',       -- [{input, output}] hiện cho học sinh
  tests_json TEXT NOT NULL DEFAULT '[]'          -- [{input, output}] test ẩn để chấm
);
CREATE TABLE IF NOT EXISTS arena_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  arena_id INTEGER NOT NULL REFERENCES arenas(id) ON DELETE CASCADE,
  problem_id INTEGER NOT NULL REFERENCES arena_problems(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',        -- pending | judging | done
  verdict TEXT,                                  -- AC | WA | TLE | RE | CE | PART
  passed INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  time_ms INTEGER NOT NULL DEFAULT 0,
  practice INTEGER NOT NULL DEFAULT 0,           -- nộp ngoài giờ thi: không tính điểm
  detail_json TEXT NOT NULL DEFAULT '[]',
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_sub_arena ON arena_submissions(arena_id, user_id, problem_id);
CREATE INDEX IF NOT EXISTS ix_sub_status ON arena_submissions(status);
`);

// ---- Bản 3: mặt Code chỉ viết code + bài tập vào/ra; Lôi Đài nhóm test ----
addCol('lessons', 'extras_json', "TEXT NOT NULL DEFAULT '{}'");          // {summary, notes, examples[], exercises[]}
addCol('courses', 'code_mode', "TEXT NOT NULL DEFAULT 'text'");          // text = chỉ viết code; blocks = giữ khối lệnh
addCol('arena_problems', 'groups_json', "TEXT NOT NULL DEFAULT '[]'");   // [{name, desc, points}] – test có trường g = số thứ tự nhóm
addCol('arena_problems', 'editorial', "TEXT NOT NULL DEFAULT ''");       // lời giải nhiều cách, hiện khi đạt trọn điểm hoặc hết giờ
addCol('arena_problems', 'difficulty', "TEXT NOT NULL DEFAULT 'vua'");   // de | vua | kho
addCol('arena_problems', 'tags', "TEXT NOT NULL DEFAULT ''");
addCol('arena_submissions', 'total_ms', 'INTEGER NOT NULL DEFAULT 0');
db.exec(`
CREATE TABLE IF NOT EXISTS exercise_progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  ex_id TEXT NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  best INTEGER NOT NULL DEFAULT 0,          -- số test đúng nhiều nhất
  total INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  lang TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, lesson_id, ex_id)
);`);

function parseDbDate(s) { return s ? new Date(String(s).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z')) : null; }
function toDbDate(d) { return d.toISOString().slice(0, 19).replace('T', ' '); }

function audit(actorId, action, target, detail) {
  db.prepare('INSERT INTO audit_logs (actor_id, action, target, detail) VALUES (?,?,?,?)')
    .run(actorId || null, action, target || null, detail ? JSON.stringify(detail) : null);
}

// Ghi danh còn hiệu lực = active/completed và chưa hết hạn
function activeEnrollment(userId, courseId) {
  const e = db.prepare('SELECT * FROM enrollments WHERE user_id=? AND course_id=?').get(userId, courseId);
  if (!e) return null;
  if (!['active', 'completed'].includes(e.status)) return null;
  if (e.expires_at && parseDbDate(e.expires_at) < new Date()) return null;
  return e;
}

function enrollmentState(e) {
  if (!e) return 'none';
  if (e.status === 'paused') return 'paused';
  if (e.status === 'cancelled') return 'cancelled';
  if (e.expires_at && parseDbDate(e.expires_at) < new Date()) return 'expired';
  return e.status; // active | completed
}

function courseOutline(courseId) {
  const modules = db.prepare('SELECT id, title, sort FROM course_modules WHERE course_id=? ORDER BY sort, id').all(courseId);
  const lessons = db.prepare('SELECT id, module_id, title, minutes, is_required, level, sort FROM lessons WHERE course_id=? ORDER BY sort, id').all(courseId);
  return { modules, lessons: orderLessons(modules, lessons) };
}

// Thứ tự bài: theo chương, rồi theo sort trong chương
function orderLessons(modules, lessons) {
  const mIndex = new Map(modules.map((m, i) => [m.id, i]));
  return lessons.slice().sort((a, b) => {
    const ma = mIndex.has(a.module_id) ? mIndex.get(a.module_id) : 9999;
    const mb = mIndex.has(b.module_id) ? mIndex.get(b.module_id) : 9999;
    return ma - mb || a.sort - b.sort || a.id - b.id;
  });
}

// Tiến độ của một ghi danh: số bài bắt buộc đã xong / tổng
function enrollmentProgress(enrollment) {
  const { lessons } = courseOutline(enrollment.course_id);
  const steps = db.prepare(`SELECT s.id, s.lesson_id, s.is_required FROM lesson_steps s
                            JOIN lessons l ON l.id = s.lesson_id WHERE l.course_id=?`).all(enrollment.course_id);
  const done = new Set(db.prepare('SELECT step_id FROM step_progress WHERE enrollment_id=? AND done=1')
    .all(enrollment.id).map(r => r.step_id));
  const lessonDone = {};
  for (const l of lessons) {
    const req = steps.filter(s => s.lesson_id === l.id && s.is_required);
    lessonDone[l.id] = req.length > 0 ? req.every(s => done.has(s.id)) : true; // bài không có bước bắt buộc không chặn học tuần tự
  }
  const required = lessons.filter(l => l.is_required);
  const completed = required.filter(l => lessonDone[l.id]).length;
  const next = lessons.find(l => !lessonDone[l.id]) || lessons[lessons.length - 1] || null;
  return {
    lessonDone,
    stepDone: [...done],
    completed,
    required: required.length,
    percent: required.length ? Math.round((completed / required.length) * 100) : 0,
    nextLessonId: next ? next.id : null,
  };
}

module.exports = { db, parseDbDate, toDbDate, audit, activeEnrollment, enrollmentState, courseOutline, orderLessons, enrollmentProgress };
