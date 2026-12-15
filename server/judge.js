'use strict';
// Máy chấm Lôi Đài: chạy bài nộp trên máy chủ, so kết quả với test, ghi điểm.
// Python: Pyodide trong worker_threads. C++: biên dịch ra WebAssembly (cpp-build.js) rồi chạy trong worker.
// Bài nộp xếp hàng và chấm lần lượt để máy chủ không quá tải.
const path = require('path');
const { Worker } = require('worker_threads');
const { fork } = require('child_process');
const PYODIDE_DIR = path.join(__dirname, '..', 'node_modules', 'pyodide');
// Node 22: --experimental-permission; Node 23.5+: --permission
const PERM_FLAG = Number(process.versions.node.split('.')[0]) >= 24 || (process.versions.node.startsWith('23.') && Number(process.versions.node.split('.')[1]) >= 5) ? '--permission' : '--experimental-permission';
const { db } = require('./db');
const cpp = require('./cpp-build');

const PY_FACTOR = Number(process.env.JUDGE_PY_TIME_FACTOR || 2);   // Python (Pyodide) chậm hơn C++: được nhân thời gian
const RECYCLE_AFTER = 25;                                           // tạo lại luồng Python sau N bài để xóa trạng thái

// ---------- Một luồng chấm (tự tạo lại khi quá giờ / hỏng) ----------
class Runner {
  constructor(file) { this.file = file; this.w = null; this.ready = null; this.jobs = 0; this.seq = 0; this.pending = new Map(); }
  start() {
    if (this.w) return this.ready;
    let w;
    if (this.file === 'judge-py-worker.js') {
      // Python chạy ở tiến trình riêng có khóa quyền (xem judge-py-worker.js)
      w = fork(path.join(__dirname, this.file), [], {
        execArgv: [PERM_FLAG, `--allow-fs-read=${PYODIDE_DIR}${path.sep}*`, `--allow-fs-read=${path.join(__dirname, this.file)}`,
          '--disallow-code-generation-from-strings', '--max-old-space-size=512', '--no-warnings'],
        env: {}, stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
      });
      w.stderr.on('data', d => { if (process.env.JUDGE_DEBUG) process.stderr.write(d); });
      w.postMessage = m => { try { w.send(m); } catch (_) { /* đã tắt */ } };
      w.terminate = () => { try { w.kill('SIGKILL'); } catch (_) { /* bỏ qua */ } return Promise.resolve(); };
    } else {
      w = new Worker(path.join(__dirname, this.file), { resourceLimits: { maxOldGenerationSizeMb: 512 }, env: {}, stdout: true, stderr: true });
    }
    this.w = w;
    this.ready = new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('Máy chấm khởi động quá lâu.')), 60000);
      w.on('message', m => {
        if (m.type === 'ready') { clearTimeout(t); res(); }
        else if (m.type === 'fatal') { clearTimeout(t); rej(new Error(m.error)); }
        else if (m.type === 'result') { const p = this.pending.get(m.id); if (p) { this.pending.delete(m.id); clearTimeout(p.timer); p.resolve(m); } }
      });
      w.on('error', e => { clearTimeout(t); rej(e); this._fail('Máy chấm gặp lỗi: ' + e.message); });
      w.on('exit', () => { clearTimeout(t); rej(new Error('Máy chấm đã dừng.')); if (this.w === w) { this.w = null; this.ready = null; this._fail('Máy chấm đã dừng.'); } });
    });
    this.ready.catch(() => {});
    return this.ready;
  }
  _fail(msg) { for (const [id, p] of this.pending) { clearTimeout(p.timer); p.resolve({ out: '', err: msg, ms: 0, crashed: true }); this.pending.delete(id); } }
  kill() { const w = this.w; this.w = null; this.ready = null; this.jobs = 0; if (w) w.terminate().catch(() => {}); this._fail('Đã hủy.'); }
  async run(payload, limitMs) {
    await this.start();
    const id = ++this.seq;
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.pending.delete(id); this.kill(); resolve({ out: '', err: null, ms: limitMs, timeout: true }); }, limitMs + 300);
      this.pending.set(id, { resolve, timer });
      this.w.postMessage({ type: 'run', id, ...payload });
    });
  }
}
const pyRunner = new Runner('judge-py-worker.js');
const wasmRunner = new Runner('judge-wasm-worker.js');

// ---------- So kết quả: bỏ qua khác biệt về khoảng trắng / xuống dòng ----------
const tokens = s => String(s).trim().split(/\s+/).filter(Boolean);
function same(out, exp) {
  const a = tokens(out), b = tokens(exp);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const x = Number(a[i]), y = Number(b[i]);
    // số thực: chấp nhận sai số 1e-6
    if (/[.eE]/.test(a[i] + b[i]) && isFinite(x) && isFinite(y) && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y))) continue;
    return false;
  }
  return true;
}

// Chạy code với một dữ liệu vào (dùng cho "Chạy thử" và cho từng test)
async function runOnce(lang, code, input, limitMs, built) {
  if (lang === 'python') {
    const r = await pyRunner.run({ code, input }, Math.round(limitMs * PY_FACTOR));
    if (++pyRunner.jobs >= RECYCLE_AFTER * 20) pyRunner.kill();
    return r;
  }
  return wasmRunner.run({ wasmPath: built.path, input }, limitMs);
}

async function compileIfNeeded(lang, code) {
  if (lang !== 'cpp') return { ok: true };
  if (!cpp.stdAvailable()) return { ok: false, message: 'Máy chủ chưa cài đủ trình biên dịch C++ (clang + thư viện chuẩn) nên chưa chấm được C++. Em hãy nộp bằng Python, hoặc báo thầy cô.' };
  if (/joycoder\.h/.test(code)) return { ok: false, message: 'Bài Lôi Đài không dùng joycoder.h. Hãy viết chương trình C++ thường với cin/cout.' };
  const r = await cpp.build(code);
  if (!r.hash) {
    const e = (r.errors || [])[0] || {};
    return { ok: false, message: (e.line ? `Dòng ${e.line}: ` : '') + (e.friendly || 'Biên dịch không thành công.'), errors: (r.errors || []).slice(0, 5) };
  }
  return { ok: true, path: cpp.wasmPath(r.hash) };
}

// ---------- Chấm code với một bộ test (dùng chung cho Lôi Đài và bài tập trong bài học) ----------
// tests: [{input, output, sample, g}] – g: số thứ tự nhóm (0, 1, …) khi bài có nhóm test.
// groups: [{name, desc, points}] – có nhóm: điểm nhóm chỉ được khi ĐÚNG HẾT các test trong nhóm (test ví dụ không tính điểm).
//          không có nhóm: điểm chia đều theo số test đúng.
async function runTests({ lang, code, tests, groups = [], timeLimitMs = 2000, points = 100 }) {
  const total = tests.length;
  if (!total) return { verdict: 'CE', passed: 0, total, score: 0, time_ms: 0, total_ms: 0, detail: [], groups: [], message: 'Bài này chưa có test. Báo thầy cô kiểm tra lại đề.' };
  const built = await compileIfNeeded(lang, code);
  if (!built.ok) return { verdict: 'CE', passed: 0, total, score: 0, time_ms: 0, total_ms: 0, detail: [], groups: [], message: built.message };
  const useGroups = Array.isArray(groups) && groups.length > 0;
  // chạy theo thứ tự: ví dụ trước, rồi từng nhóm
  const order = tests.map((t, i) => ({ ...t, i })).sort((x, y) => (x.sample === y.sample ? 0 : x.sample ? -1 : 1) || ((x.g ?? 0) - (y.g ?? 0)) || x.i - y.i);
  const detail = new Array(total);
  const tleGroup = new Set();
  let passed = 0, maxMs = 0, sumMs = 0;
  for (const t of order) {
    const gk = t.sample ? 'sample' : String(t.g ?? 0);
    if (tleGroup.has(gk)) { detail[t.i] = { i: t.i + 1, v: 'SKIP', sample: !!t.sample, g: t.g }; continue; }
    const r = await runOnce(lang, code, t.input, timeLimitMs, built);
    let v;
    if (r.timeout) { v = 'TLE'; tleGroup.add(gk); }
    else if (r.err) v = 'RE';
    else v = same(r.out, t.output) ? 'AC' : 'WA';
    if (v === 'AC') passed++;
    maxMs = Math.max(maxMs, r.ms || 0); sumMs += r.ms || 0;
    const d = { i: t.i + 1, v, ms: r.ms || 0, sample: !!t.sample, g: t.g };
    // chi tiết vào/ra chỉ hiện với test ví dụ; test ẩn chỉ báo đúng/sai và lỗi
    if (t.sample && v !== 'AC') { d.input = t.input.slice(0, 500); d.expected = t.output.slice(0, 500); d.got = String(r.out || '').slice(0, 500); if (r.err) d.err = r.err; }
    else if (v === 'RE' && r.err) d.err = r.err.slice(0, 200);
    detail[t.i] = d;
  }
  let score, groupRes = [];
  if (useGroups) {
    groupRes = groups.map((gr, gi) => {
      const ts = detail.filter(d => !d.sample && (d.g ?? 0) === gi);
      const ok = ts.length > 0 && ts.every(d => d.v === 'AC');
      const bad = ts.find(d => d.v !== 'AC');
      return { name: gr.name, desc: gr.desc || '', points: gr.points, ok, earned: ok ? gr.points : 0, tests: ts.length, passed: ts.filter(d => d.v === 'AC').length,
        max_ms: Math.max(0, ...ts.map(d => d.ms || 0)), first_bad: bad ? bad.v : null };
    });
    score = groupRes.reduce((a, g) => a + g.earned, 0);
  } else score = Math.round(points * passed / total * 100) / 100;
  const maxScore = useGroups ? groups.reduce((a, g) => a + (g.points || 0), 0) : points;
  const verdict = score >= maxScore && passed === total ? 'AC' : score > 0 || passed > 0 ? 'PART' : (detail.find(d => d.v !== 'SKIP' && d.v !== 'AC') || {}).v || 'WA';
  return { verdict, passed, total, score, max_score: maxScore, time_ms: maxMs, total_ms: sumMs, detail, groups: groupRes };
}

// ---------- Chấm một bài nộp Lôi Đài ----------
async function judgeSubmission(id) {
  const s = db.prepare('SELECT * FROM arena_submissions WHERE id=?').get(id);
  if (!s) return;
  const p = db.prepare('SELECT * FROM arena_problems WHERE id=?').get(s.problem_id);
  db.prepare("UPDATE arena_submissions SET status='judging' WHERE id=?").run(id);
  const samples = JSON.parse(p.samples_json || '[]'), hidden = JSON.parse(p.tests_json || '[]');
  const groups = JSON.parse(p.groups_json || '[]');
  const tests = [...samples.map(t => ({ ...t, sample: true })), ...hidden.map(t => ({ ...t, sample: false }))];
  const r = await runTests({ lang: s.lang, code: s.code, tests, groups, timeLimitMs: p.time_limit_ms, points: p.points });
  db.prepare(`UPDATE arena_submissions SET status='done', verdict=?, passed=?, total=?, score=?, time_ms=?, total_ms=?, detail_json=?, message=? WHERE id=?`)
    .run(r.verdict, r.passed, r.total, r.score, r.time_ms, r.total_ms, JSON.stringify({ tests: r.detail, groups: r.groups }), r.message || '', id);
}

// ---------- Hàng đợi chung: bài nộp Lôi Đài (số) hoặc việc chấm bất kỳ (hàm) ----------
const queue = [];
let busy = false;
function enqueue(job) { queue.push(job); pump(); }
function position(id) { const i = queue.indexOf(id); return i < 0 ? 0 : i + 1; }
// Chấm ngay (xếp hàng chung) và trả kết quả – dùng cho bài tập trong bài học
function judgeNow(opts) {
  return new Promise((resolve, reject) => enqueue(async () => { try { resolve(await runTests(opts)); } catch (e) { reject(e); } }));
}
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const job = queue.shift();
    if (typeof job === 'function') { try { await job(); } catch (e) { console.error('Lỗi chấm', e); } continue; }
    try { await judgeSubmission(job); }
    catch (e) {
      console.error('Lỗi chấm bài', job, e);
      db.prepare("UPDATE arena_submissions SET status='done', verdict='CE', message=? WHERE id=?").run('Máy chấm gặp lỗi, hãy nộp lại sau ít phút.', job);
    }
  }
  busy = false;
}
function queueLength() { return queue.length; }
// Bài đang chờ khi máy chủ khởi động lại → chấm tiếp
function resume() {
  for (const r of db.prepare("SELECT id FROM arena_submissions WHERE status IN ('pending','judging') ORDER BY id").all()) enqueue(r.id);
}

// "Chạy thử" với dữ liệu em tự nhập (không lưu, không tính điểm)
async function tryRun(lang, code, input, limitMs, maxOut = 20000) {
  const built = await compileIfNeeded(lang, code);
  if (!built.ok) return { ok: false, compile: true, message: built.message };
  const r = await runOnce(lang, code, input, limitMs, built);
  return { ok: !r.err && !r.timeout, out: String(r.out || '').slice(0, maxOut), truncated: String(r.out || '').length > maxOut, err: r.timeout ? `Chạy quá ${lang === 'python' ? Math.round(limitMs * PY_FACTOR / 100) / 10 : limitMs / 1000} giây (vòng lặp vô hạn hoặc thuật toán chậm).` : r.err, ms: r.ms };
}

// khởi động sẵn luồng Python để lần chấm đầu không phải đợi
function warmup() { pyRunner.start().catch(e => console.warn('⚠️  Máy chấm Python chưa sẵn sàng:', e.message)); wasmRunner.start().catch(() => {}); }

module.exports = { enqueue, position, resume, tryRun, warmup, same, runTests, judgeNow, queueLength, PY_FACTOR };
