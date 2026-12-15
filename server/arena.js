'use strict';
// Lôi Đài – các cuộc thi code: đề bài, nộp bài, chấm tự động trên máy chủ, bảng xếp hạng.
const express = require('express');
const { db, audit, parseDbDate, toDbDate } = require('./db');
const A = require('./auth');
const judge = require('./judge');

const r = express.Router();
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const LANGS = ['python', 'cpp'];
const MAX_CODE = 64 * 1024, MAX_INPUT = 64 * 1024;
const DIFF = ['de', 'vua', 'kho'];
// detail_json: bản cũ là mảng test; bản 3 là { tests, groups }
function parseDetail(j) { let v; try { v = JSON.parse(j || '[]'); } catch (_) { v = []; } return Array.isArray(v) ? { tests: v, groups: [] } : { tests: v.tests || [], groups: v.groups || [] }; }

function stateOf(a, now = new Date()) {
  const s = parseDbDate(a.starts_at), e = parseDbDate(a.ends_at);
  return now < s ? 'upcoming' : now > e ? 'ended' : 'live';
}
// Tên hiển thị công khai: tên gọi + chữ cái đầu của họ + lớp (không lộ họ tên đầy đủ của học sinh)
function publicName(u) {
  const parts = String(u.full_name || u.display_name || u.username).trim().split(/\s+/);
  const first = parts[parts.length - 1];
  const init = parts.length > 1 ? ' ' + parts[0][0].toUpperCase() + '.' : '';
  return first + init;
}

// Bảng xếp hạng một Lôi Đài
function leaderboard(arena) {
  const start = parseDbDate(arena.starts_at).getTime();
  const rows = db.prepare(`SELECT s.user_id, s.problem_id, s.score, s.time_ms, s.created_at FROM arena_submissions s
                           WHERE s.arena_id=? AND s.practice=0 AND s.status='done' ORDER BY s.created_at, s.id`).all(arena.id);
  const users = new Map();
  for (const x of rows) {
    if (!users.has(x.user_id)) users.set(x.user_id, { user_id: x.user_id, best: {}, at: {}, ms: {}, tries: 0 });
    const u = users.get(x.user_id); u.tries++;
    const cur = u.best[x.problem_id] ?? -1;
    if (cur < x.score) { u.best[x.problem_id] = x.score; u.at[x.problem_id] = parseDbDate(x.created_at).getTime(); u.ms[x.problem_id] = x.time_ms; }
    else if (cur === x.score && x.score > 0) u.ms[x.problem_id] = Math.min(u.ms[x.problem_id] ?? Infinity, x.time_ms); // cùng điểm: lấy lần chạy nhanh nhất
  }
  const info = users.size ? Object.fromEntries(db.prepare(`SELECT u.id, u.username, u.display_name, p.full_name, p.school_grade, p.school FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id WHERE u.id IN (${[...users.keys()].map(() => '?').join(',')})`).all(...users.keys()).map(x => [x.id, x])) : {};
  const list = [...users.values()].map(u => {
    const total = Object.values(u.best).reduce((a, b) => a + b, 0);
    const penalty = Object.entries(u.best).filter(([, v]) => v > 0).reduce((a, [pid]) => a + Math.max(0, Math.round((u.at[pid] - start) / 60000)), 0);
    const solved = Object.values(u.best).filter(v => v > 0).length;
    const runtime = Object.entries(u.best).filter(([, v]) => v > 0).reduce((a, [pid]) => a + (u.ms[pid] || 0), 0);
    const i = info[u.user_id] || {};
    return { user_id: u.user_id, name: publicName(i), grade: i.school_grade || '', total: Math.round(total * 100) / 100, penalty, runtime, solved, tries: u.tries, best: u.best, ms: u.ms };
  }).filter(u => u.total > 0 || u.tries > 0);
  // xếp hạng: điểm cao → giải nhanh hơn (ít phút) → chương trình chạy nhanh hơn (tổng ms)
  list.sort((a, b) => b.total - a.total || a.penalty - b.penalty || a.runtime - b.runtime || a.user_id - b.user_id);
  let rank = 0, prev = null;
  list.forEach((u, i) => { if (!prev || prev.total !== u.total || prev.penalty !== u.penalty || prev.runtime !== u.runtime) rank = i + 1; u.rank = rank; prev = u; });
  return list;
}

// Bảng vàng: cộng điểm cao nhất của mọi Lôi Đài đã công bố
function hallOfFame(limit = 10) {
  const arenas = db.prepare("SELECT * FROM arenas WHERE status='published'").all();
  const agg = new Map();
  for (const a of arenas) for (const u of leaderboard(a)) {
    if (!agg.has(u.user_id)) agg.set(u.user_id, { user_id: u.user_id, name: u.name, grade: u.grade, total: 0, solved: 0, arenas: 0 });
    const g = agg.get(u.user_id); g.total += u.total; g.solved += u.solved; g.arenas++;
  }
  return [...agg.values()].filter(x => x.total > 0).sort((a, b) => b.total - a.total || b.solved - a.solved).slice(0, limit)
    .map((x, i) => ({ ...x, rank: i + 1, total: Math.round(x.total * 100) / 100 }));
}

function arenaSummary(a, userId) {
  const probs = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(points),0) pts FROM arena_problems WHERE arena_id=?').get(a.id);
  const players = db.prepare('SELECT COUNT(DISTINCT user_id) n FROM arena_submissions WHERE arena_id=? AND practice=0').get(a.id).n;
  return { id: a.id, slug: a.slug, title: a.title, description: a.description, starts_at: a.starts_at, ends_at: a.ends_at, state: stateOf(a), problem_count: probs.n, max_points: probs.pts, players, status: a.status };
}
const publicArena = slug => db.prepare("SELECT * FROM arenas WHERE slug=? AND status='published'").get(slug);
const canSeeProblems = (a, user) => stateOf(a) !== 'upcoming' || (user && user.role === 'admin');

// ---------- Công khai ----------
r.get('/arena', (req, res) => {
  const arenas = db.prepare("SELECT * FROM arenas WHERE status='published' ORDER BY starts_at DESC").all().map(a => arenaSummary(a));
  res.json({ arenas, hall: hallOfFame(20), now: toDbDate(new Date()) });
});

// Dữ liệu cho trang chủ: Lôi Đài đang diễn ra (hoặc sắp tới) + top 5 + bảng vàng
r.get('/arena/home', (req, res) => {
  const all = db.prepare("SELECT * FROM arenas WHERE status='published' ORDER BY starts_at").all();
  const live = all.filter(a => stateOf(a) === 'live');
  const next = all.filter(a => stateOf(a) === 'upcoming');
  const feature = live[0] || next[0] || all.filter(a => stateOf(a) === 'ended').slice(-1)[0] || null;
  res.json({
    feature: feature ? { ...arenaSummary(feature), top: leaderboard(feature).slice(0, 5).map(({ best, ms, ...u }) => u) } : null,
    live: live.map(a => arenaSummary(a)), upcoming: next.slice(0, 3).map(a => arenaSummary(a)),
    hall: hallOfFame(5), now: toDbDate(new Date()),
  });
});

r.get('/arena/:slug', (req, res) => {
  const a = publicArena(req.params.slug);
  if (!a) return res.status(404).json({ error: 'Không tìm thấy Lôi Đài này.' });
  const board = leaderboard(a);
  const see = canSeeProblems(a, req.user);
  const problems = see ? db.prepare('SELECT id, sort, title, points, time_limit_ms, langs, difficulty, tags, groups_json FROM arena_problems WHERE arena_id=? ORDER BY sort, id').all(a.id)
    .map(({ groups_json, ...p }) => ({ ...p, groups: JSON.parse(groups_json || '[]').length })) : [];
  const mine = req.user ? board.find(u => u.user_id === req.user.id) : null;
  for (const p of problems) {
    p.solved_by = board.filter(u => (u.best[p.id] || 0) >= p.points).length;
    p.tried_by = board.filter(u => p.id in u.best).length;
    p.my_score = mine ? (mine.best[p.id] ?? null) : null;
  }
  res.json({ arena: arenaSummary(a), problems, board: board.slice(0, 100).map(({ best, ms, ...u }) => ({ ...u, me: !!(req.user && u.user_id === req.user.id), scores: best })),
    me: mine ? { rank: mine.rank, total: mine.total, solved: mine.solved } : null, now: toDbDate(new Date()) });
});

r.get('/arena/:slug/problems/:pid', (req, res) => {
  const a = publicArena(req.params.slug);
  if (!a) return res.status(404).json({ error: 'Không tìm thấy Lôi Đài này.' });
  if (!canSeeProblems(a, req.user)) return res.status(403).json({ error: 'Lôi Đài chưa bắt đầu. Đề bài sẽ hiện khi giờ thi bắt đầu.' });
  const p = db.prepare('SELECT * FROM arena_problems WHERE id=? AND arena_id=?').get(req.params.pid, a.id);
  if (!p) return res.status(404).json({ error: 'Không có bài này.' });
  const others = db.prepare('SELECT id, sort, title FROM arena_problems WHERE arena_id=? ORDER BY sort, id').all(a.id);
  const subs = req.user ? db.prepare('SELECT id, lang, status, verdict, passed, total, score, time_ms, total_ms, practice, message, detail_json, created_at FROM arena_submissions WHERE problem_id=? AND user_id=? ORDER BY id DESC LIMIT 30').all(p.id, req.user.id)
    .map(s => ({ ...s, detail: parseDetail(s.detail_json), detail_json: undefined })) : [];
  const groups = JSON.parse(p.groups_json || '[]');
  const hidden = JSON.parse(p.tests_json || '[]');
  const myBest = subs.reduce((m, x) => Math.max(m, x.score || 0), 0);
  const maxPts = groups.length ? groups.reduce((t, g) => t + (g.points || 0), 0) : p.points;
  const showEditorial = !!p.editorial && (stateOf(a) === 'ended' || myBest >= maxPts || (req.user && req.user.role === 'admin'));
  // Bảng tốc độ: những bạn đạt trọn điểm, xếp theo thời gian chạy (ms) của lần nhanh nhất
  const speed = db.prepare(`SELECT s.user_id, s.lang, MIN(s.time_ms) ms, MIN(s.created_at) at FROM arena_submissions s
      WHERE s.problem_id=? AND s.status='done' AND s.score >= ? AND s.practice=0 GROUP BY s.user_id, s.lang ORDER BY ms, at LIMIT 10`).all(p.id, maxPts)
    .map(x => { const u = db.prepare('SELECT u.username, u.display_name, sp.full_name, sp.school_grade FROM users u LEFT JOIN student_profiles sp ON sp.user_id=u.id WHERE u.id=?').get(x.user_id) || {};
      return { name: publicName(u), grade: u.school_grade || '', lang: x.lang, ms: x.ms, me: !!(req.user && req.user.id === x.user_id) }; });
  const last = req.user ? db.prepare('SELECT lang, code FROM arena_submissions WHERE problem_id=? AND user_id=? ORDER BY id DESC LIMIT 1').get(p.id, req.user.id) : null;
  res.json({
    arena: arenaSummary(a),
    problem: { id: p.id, title: p.title, statement: p.statement, input_desc: p.input_desc, output_desc: p.output_desc, points: maxPts, time_limit_ms: p.time_limit_ms,
      difficulty: p.difficulty, tags: p.tags, langs: p.langs.split(',').filter(l => LANGS.includes(l)), samples: JSON.parse(p.samples_json || '[]'),
      test_count: JSON.parse(p.samples_json || '[]').length + hidden.length,
      groups: groups.map((g, gi) => ({ name: g.name, desc: g.desc || '', points: g.points, tests: hidden.filter(t => (t.g ?? 0) === gi).length })),
      editorial: showEditorial ? p.editorial : null, has_editorial: !!p.editorial, my_best: myBest },
    problems: others, submissions: subs, last, speed, py_factor: judge.PY_FACTOR, now: toDbDate(new Date()),
  });
});

const submitLimiter = A.rateLimiter({ windowMs: 60e3, max: Number(process.env.ARENA_SUBMITS_PER_MIN) || 6, key: req => 'asub:' + req.user.id, message: 'Em nộp bài hơi nhanh. Đợi một chút (tối đa 6 lần mỗi phút) rồi nộp lại nhé.' });
r.post('/arena/:slug/problems/:pid/submit', A.requireLogin, submitLimiter, (req, res) => {
  const a = publicArena(req.params.slug);
  if (!a) return res.status(404).json({ error: 'Không tìm thấy Lôi Đài này.' });
  const st = stateOf(a);
  if (st === 'upcoming' && req.user.role !== 'admin') return res.status(403).json({ error: 'Lôi Đài chưa bắt đầu.' });
  const p = db.prepare('SELECT * FROM arena_problems WHERE id=? AND arena_id=?').get(req.params.pid, a.id);
  if (!p) return res.status(404).json({ error: 'Không có bài này.' });
  const lang = String((req.body || {}).lang || ''), code = String((req.body || {}).code || '');
  if (!p.langs.split(',').includes(lang)) return res.status(400).json({ error: 'Bài này không nhận ngôn ngữ đó.' });
  if (!code.trim()) return res.status(400).json({ error: 'Em chưa viết code.' });
  if (code.length > MAX_CODE) return res.status(400).json({ error: 'Code dài quá (tối đa 64 KB).' });
  const practice = st === 'ended' || req.user.role === 'admin' ? 1 : 0;
  const id = db.prepare('INSERT INTO arena_submissions (arena_id, problem_id, user_id, lang, code, practice) VALUES (?,?,?,?,?,?)').run(a.id, p.id, req.user.id, lang, code, practice).lastInsertRowid;
  judge.enqueue(Number(id));
  res.json({ ok: true, id, practice: !!practice, position: judge.position(Number(id)) });
});

r.get('/arena/submissions/:id', A.requireLogin, (req, res) => {
  const s = db.prepare('SELECT * FROM arena_submissions WHERE id=?').get(req.params.id);
  if (!s || (s.user_id !== req.user.id && req.user.role !== 'admin')) return res.status(404).json({ error: 'Không có bài nộp này.' });
  res.json({ submission: { id: s.id, lang: s.lang, status: s.status, verdict: s.verdict, passed: s.passed, total: s.total, score: s.score, time_ms: s.time_ms, total_ms: s.total_ms, practice: s.practice, message: s.message, detail: parseDetail(s.detail_json), created_at: s.created_at, code: s.code }, position: judge.position(s.id) });
});

const runLimiter = A.rateLimiter({ windowMs: 60e3, max: Number(process.env.ARENA_RUNS_PER_MIN) || 20, key: req => 'arun:' + req.user.id, message: 'Em chạy thử hơi nhiều. Đợi một phút rồi chạy tiếp nhé.' });
r.post('/arena/run', A.requireLogin, runLimiter, async (req, res) => {
  const lang = String((req.body || {}).lang || ''), code = String((req.body || {}).code || ''), input = String((req.body || {}).input || '');
  if (!LANGS.includes(lang)) return res.status(400).json({ error: 'Ngôn ngữ không hợp lệ.' });
  if (!code.trim()) return res.status(400).json({ error: 'Em chưa viết code.' });
  const isAdmin = req.user.role === 'admin';
  if (code.length > MAX_CODE || input.length > (isAdmin ? 8e6 : MAX_INPUT)) return res.status(400).json({ error: 'Code hoặc dữ liệu vào dài quá (tối đa 64 KB).' });
  let limit = 2000;
  const pid = Number((req.body || {}).problemId);
  if (pid) { const p = db.prepare('SELECT time_limit_ms FROM arena_problems WHERE id=?').get(pid); if (p) limit = p.time_limit_ms; }
  if (isAdmin && Number((req.body || {}).timeLimitMs)) limit = Math.min(20000, Number(req.body.timeLimitMs));
  try { res.json(await judge.tryRun(lang, code, input, limit, isAdmin ? 8e6 : 20000)); }
  catch (e) { res.status(500).json({ error: 'Máy chấm đang bận, thử lại sau ít giây.' }); }
});

// ---------- Quản trị ----------
const adm = express.Router();
adm.use(A.requireAdmin);
const slugify = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'loi-dai';
const isoToDb = v => { const d = new Date(v); return isNaN(d) ? null : toDbDate(d); };
// Test viết dạng: các cặp {input, output}; nhận mảng hoặc văn bản "=== vào / === ra"
function parseTests(v, nGroups = 0) {
  if (Array.isArray(v)) return v.map(t => {
    const o = { input: String(t.input ?? '').replace(/\r/g, ''), output: String(t.output ?? '').replace(/\r/g, '') };
    if (nGroups) o.g = Math.max(0, Math.min(nGroups - 1, parseInt(t.g, 10) || 0));
    return o;
  }).filter(t => t.input.trim() || t.output.trim());
  return [];
}
function parseGroups(v) {
  return (Array.isArray(v) ? v : []).slice(0, 10).map(g => ({ name: str(g.name, 80) || 'Nhóm', desc: str(g.desc, 300), points: Math.max(0, Math.min(10000, parseInt(g.points, 10) || 0)) })).filter(g => g.points > 0);
}

adm.get('/arenas', (req, res) => {
  res.json({ arenas: db.prepare('SELECT * FROM arenas ORDER BY starts_at DESC').all().map(a => ({ ...arenaSummary(a), submissions: db.prepare('SELECT COUNT(*) n FROM arena_submissions WHERE arena_id=?').get(a.id).n })) });
});
adm.post('/arenas', (req, res) => {
  const b = req.body || {};
  const title = str(b.title, 120);
  if (!title) return res.status(400).json({ error: 'Thiếu tên Lôi Đài.' });
  const s = isoToDb(b.starts_at), e = isoToDb(b.ends_at);
  if (!s || !e || e <= s) return res.status(400).json({ error: 'Thời gian bắt đầu / kết thúc chưa đúng.' });
  let slug = slugify(str(b.slug, 60) || title), n = 1;
  while (db.prepare('SELECT 1 FROM arenas WHERE slug=?').get(slug)) slug = slugify(title) + '-' + (++n);
  const id = db.prepare('INSERT INTO arenas (slug, title, description, starts_at, ends_at, status, created_by) VALUES (?,?,?,?,?,?,?)')
    .run(slug, title, str(b.description, 5000), s, e, b.status === 'published' ? 'published' : 'draft', req.user.id).lastInsertRowid;
  audit(req.user.id, 'arena.create', 'arena:' + id);
  res.json({ ok: true, id, slug });
});
adm.get('/arenas/:id', (req, res) => {
  const a = db.prepare('SELECT * FROM arenas WHERE id=?').get(req.params.id);
  if (!a) return res.status(404).json({ error: 'Không có.' });
  const problems = db.prepare('SELECT * FROM arena_problems WHERE arena_id=? ORDER BY sort, id').all(a.id).map(p => ({ ...p, samples: JSON.parse(p.samples_json), tests: JSON.parse(p.tests_json), groups: JSON.parse(p.groups_json || '[]'), samples_json: undefined, tests_json: undefined, groups_json: undefined,
    submissions: db.prepare('SELECT COUNT(*) n FROM arena_submissions WHERE problem_id=?').get(p.id).n }));
  res.json({ arena: { ...a, state: stateOf(a) }, problems, board: leaderboard(a).map(({ best, ms, ...u }) => ({ ...u, scores: best })) });
});
adm.patch('/arenas/:id', (req, res) => {
  const a = db.prepare('SELECT * FROM arenas WHERE id=?').get(req.params.id);
  if (!a) return res.status(404).json({ error: 'Không có.' });
  const b = req.body || {};
  const f = { title: 'title' in b ? str(b.title, 120) || a.title : a.title, description: 'description' in b ? str(b.description, 5000) : a.description,
    starts_at: 'starts_at' in b ? isoToDb(b.starts_at) || a.starts_at : a.starts_at, ends_at: 'ends_at' in b ? isoToDb(b.ends_at) || a.ends_at : a.ends_at,
    status: 'status' in b ? (b.status === 'published' ? 'published' : 'draft') : a.status };
  if (f.ends_at <= f.starts_at) return res.status(400).json({ error: 'Giờ kết thúc phải sau giờ bắt đầu.' });
  db.prepare('UPDATE arenas SET title=?, description=?, starts_at=?, ends_at=?, status=? WHERE id=?').run(f.title, f.description, f.starts_at, f.ends_at, f.status, a.id);
  audit(req.user.id, 'arena.update', 'arena:' + a.id, Object.keys(b));
  res.json({ ok: true });
});
adm.delete('/arenas/:id', (req, res) => {
  db.prepare('DELETE FROM arenas WHERE id=?').run(req.params.id);
  audit(req.user.id, 'arena.delete', 'arena:' + req.params.id);
  res.json({ ok: true });
});
function problemFields(b, old = {}) {
  const groups = 'groups' in b ? parseGroups(b.groups) : JSON.parse(old.groups_json || '[]');
  const ng = groups.length;
  const langs = (Array.isArray(b.langs) ? b.langs : String(b.langs || old.langs || 'python,cpp').split(',')).filter(l => LANGS.includes(l));
  const f = {
    title: 'title' in b ? str(b.title, 120) : old.title, statement: 'statement' in b ? str(b.statement, 20000) : (old.statement || ''),
    input_desc: 'input_desc' in b ? str(b.input_desc, 5000) : (old.input_desc || ''), output_desc: 'output_desc' in b ? str(b.output_desc, 5000) : (old.output_desc || ''),
    points: 'points' in b ? Math.max(1, Math.min(10000, parseInt(b.points, 10) || 100)) : (old.points || 100),
    time_limit_ms: 'time_limit_ms' in b ? Math.max(200, Math.min(10000, parseInt(b.time_limit_ms, 10) || 2000)) : (old.time_limit_ms || 2000),
    langs: (langs.length ? langs : ['python', 'cpp']).join(','), sort: 'sort' in b ? parseInt(b.sort, 10) || 0 : (old.sort || 0),
    samples_json: 'samples' in b ? JSON.stringify(parseTests(b.samples)) : (old.samples_json || '[]'),
    tests_json: 'tests' in b ? JSON.stringify(parseTests(b.tests, ng)) : (old.tests_json || '[]'),
    groups_json: JSON.stringify(groups),
    editorial: 'editorial' in b ? str(b.editorial, 30000) : (old.editorial || ''),
    difficulty: DIFF.includes(b.difficulty) ? b.difficulty : (old.difficulty || 'vua'),
    tags: 'tags' in b ? str(b.tags, 200) : (old.tags || ''),
  };
  if (ng) f.points = groups.reduce((t, g) => t + g.points, 0);
  return f;
}
adm.post('/arenas/:id/problems', (req, res) => {
  const a = db.prepare('SELECT * FROM arenas WHERE id=?').get(req.params.id);
  if (!a) return res.status(404).json({ error: 'Không có.' });
  const f = problemFields(req.body || {});
  if (!f.title) return res.status(400).json({ error: 'Thiếu tên bài.' });
  if (!('sort' in (req.body || {}))) f.sort = (db.prepare('SELECT COALESCE(MAX(sort),0) m FROM arena_problems WHERE arena_id=?').get(a.id).m || 0) + 1;
  const id = db.prepare(`INSERT INTO arena_problems (arena_id, sort, title, statement, input_desc, output_desc, points, time_limit_ms, langs, samples_json, tests_json, groups_json, editorial, difficulty, tags) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(a.id, f.sort, f.title, f.statement, f.input_desc, f.output_desc, f.points, f.time_limit_ms, f.langs, f.samples_json, f.tests_json, f.groups_json, f.editorial, f.difficulty, f.tags).lastInsertRowid;
  audit(req.user.id, 'arena.problem.create', 'problem:' + id);
  res.json({ ok: true, id });
});
adm.patch('/problems/:pid', (req, res) => {
  const p = db.prepare('SELECT * FROM arena_problems WHERE id=?').get(req.params.pid);
  if (!p) return res.status(404).json({ error: 'Không có.' });
  const f = problemFields(req.body || {}, p);
  db.prepare('UPDATE arena_problems SET sort=?, title=?, statement=?, input_desc=?, output_desc=?, points=?, time_limit_ms=?, langs=?, samples_json=?, tests_json=?, groups_json=?, editorial=?, difficulty=?, tags=? WHERE id=?')
    .run(f.sort, f.title || p.title, f.statement, f.input_desc, f.output_desc, f.points, f.time_limit_ms, f.langs, f.samples_json, f.tests_json, f.groups_json, f.editorial, f.difficulty, f.tags, p.id);
  audit(req.user.id, 'arena.problem.update', 'problem:' + p.id);
  res.json({ ok: true });
});
adm.delete('/problems/:pid', (req, res) => {
  db.prepare('DELETE FROM arena_problems WHERE id=?').run(req.params.pid);
  audit(req.user.id, 'arena.problem.delete', 'problem:' + req.params.pid);
  res.json({ ok: true });
});
adm.post('/problems/:pid/rejudge', (req, res) => {
  const ids = db.prepare('SELECT id FROM arena_submissions WHERE problem_id=? ORDER BY id').all(req.params.pid).map(x => x.id);
  db.prepare("UPDATE arena_submissions SET status='pending' WHERE problem_id=?").run(req.params.pid);
  ids.forEach(id => judge.enqueue(id));
  audit(req.user.id, 'arena.rejudge', 'problem:' + req.params.pid, { count: ids.length });
  res.json({ ok: true, count: ids.length });
});
adm.get('/arenas/:id/submissions', (req, res) => {
  const rows = db.prepare(`SELECT s.id, s.problem_id, s.user_id, s.lang, s.status, s.verdict, s.passed, s.total, s.score, s.time_ms, s.practice, s.created_at, u.username, p.full_name, ap.title AS problem_title
      FROM arena_submissions s JOIN users u ON u.id=s.user_id LEFT JOIN student_profiles p ON p.user_id=u.id JOIN arena_problems ap ON ap.id=s.problem_id
      WHERE s.arena_id=? ORDER BY s.id DESC LIMIT 500`).all(req.params.id);
  res.json({ submissions: rows });
});
r.use('/admin', adm);

// chấm tiếp bài còn dở khi máy chủ khởi động lại; khởi động sẵn máy chấm
setTimeout(() => { judge.resume(); if (process.env.JUDGE_WARMUP !== '0') judge.warmup(); }, 1500).unref();

module.exports = { router: r, leaderboard, hallOfFame, stateOf };
