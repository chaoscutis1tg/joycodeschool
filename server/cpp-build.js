'use strict';
// Dịch vụ build C++ → WebAssembly bằng clang + wasm-ld (không cần Emscripten).
// - Chỉ cho phép #include các thư viện JOYCODER hỗ trợ (chặn đọc file bất kỳ trên máy chủ).
// - Cache theo mã băm mã nguồn: bấm Chạy lại khi chưa sửa thì có kết quả ngay.
// - Giới hạn thời gian, bộ nhớ, số build đồng thời và số build mỗi học sinh.
// Khuyến nghị khi vận hành thật: chạy cả ứng dụng trong Docker với --network none cho tiến trình build (xem README).
const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { execFile, execFileSync } = require('child_process');
const A = require('./auth');

const CPP_DIR = path.join(__dirname, 'cpp');
const INC = path.join(CPP_DIR, 'include');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const CACHE = path.join(DATA_DIR, 'cpp-cache');
fs.mkdirSync(CACHE, { recursive: true });
const CLANG = process.env.CLANG || 'clang++';
const WASM_LD = process.env.WASM_LD || 'wasm-ld';
const MAX_PARALLEL = Number(process.env.CPP_MAX_PARALLEL) || Math.max(2, os.cpus().length);
const HAS_PRLIMIT = (() => { try { execFileSync('prlimit', ['--version'], { stdio: 'ignore' }); return true; } catch (_) { return false; } })();

const FLAGS = ['--target=wasm32', '-std=c++17', '-O2', '-nostdinc', '-nostdinc++', '-nostdlib', '-fno-exceptions', '-fno-rtti',
  '-fno-threadsafe-statics', '-isystem', INC, '-ftemplate-depth=200', '-fconstexpr-steps=2000000',
  '-ferror-limit=8', '-fno-color-diagnostics', '-Wno-main-return-type', '-Wno-unused-value'];
// ---- Chế độ C++ chuẩn: libc++ thật (map, set, queue, stack, sstream, printf/scanf…) qua WASI ----
// Cần gói: wasi-libc, libc++-N-dev-wasm32, libc++abi-N-dev-wasm32, libclang-rt-N-dev-wasm32 (N = phiên bản clang).
// Hoặc đặt WASI_SYSROOT tới thư mục sysroot của wasi-sdk. Nếu thiếu, máy dùng chế độ rút gọn (chỉ iostream, string, vector...).
const STD_INC = path.join(CPP_DIR, 'std-include');
const WASI_SYSROOT = process.env.WASI_SYSROOT || '';
const STD_FLAGS = ['--target=wasm32-wasi', ...(WASI_SYSROOT ? ['--sysroot=' + WASI_SYSROOT] : []), '-std=c++17', '-O2', '-fno-exceptions',
  '-isystem', STD_INC, '-ftemplate-depth=500',
  // chia cho 0 và chỉ số mảng tĩnh vượt kích thước: dừng chương trình thay vì cho ra số rác
  '-fsanitize=integer-divide-by-zero,array-bounds', '-fsanitize-trap=integer-divide-by-zero,array-bounds', '-ferror-limit=8', '-fno-color-diagnostics', '-Wno-main-return-type', '-Wno-unused-value'];
const STD_LINK = ['-lc++abi', '-Wl,--stack-first', '-Wl,-z,stack-size=16777216', '-Wl,--strip-all', '-Wl,--max-memory=536870912'];
const STD_HEADERS = new Set(('algorithm any array atomic bitset cassert cctype cerrno cfenv cfloat charconv chrono cinttypes climits clocale cmath ' +
  'complex cstdarg cstdbool cstddef cstdint cstdio cstdlib cstring ctime cwchar cwctype deque exception forward_list fstream functional ' +
  'initializer_list iomanip ios iosfwd iostream istream iterator limits list map memory new numeric optional ostream queue random ratio ' +
  'set sstream stack stdexcept streambuf string string_view tuple type_traits typeinfo unordered_map unordered_set utility valarray variant vector ' +
  'assert.h ctype.h float.h limits.h math.h stdbool.h stddef.h stdint.h stdio.h stdlib.h string.h time.h bits/stdc++.h').split(' '));
const ALLOWED = new Set(['iostream', 'string', 'vector', 'algorithm', 'cmath', 'cstdlib', 'cstdio', 'climits', 'iomanip', 'utility',
  'numeric', 'cstring', 'math.h', 'stdio.h', 'stdlib.h', 'string.h', 'bits/stdc++.h', 'joycoder.h', 'initializer_list']);

// ---- runtime.o dựng sẵn một lần ----
function filesHash() {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(path.join(CPP_DIR, 'runtime.cpp')));
  for (const f of fs.readdirSync(INC).sort()) { const p = path.join(INC, f); if (fs.statSync(p).isFile()) h.update(f + fs.readFileSync(p)); }
  h.update(fs.readFileSync(path.join(INC, 'bits', 'stdc++.h')));
  h.update(FLAGS.join(' '));
  return h.digest('hex').slice(0, 16);
}
const RUNTIME_VER = filesHash();
function stdHash() {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(path.join(CPP_DIR, 'std-shim.cpp')));
  const walk = d => { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else h.update(f + fs.readFileSync(p)); } };
  walk(STD_INC);
  h.update(STD_FLAGS.join(' ') + STD_LINK.join(' '));
  return h.digest('hex').slice(0, 16);
}
const STD_VER = stdHash();
const STD_SHIM_O = path.join(CACHE, `std-shim-${STD_VER}.o`);
let stdMode = { ok: false, error: '' };
function prepareStd() {
  try {
    if (!fs.existsSync(STD_SHIM_O)) execFileSync(CLANG, [...STD_FLAGS, '-c', path.join(CPP_DIR, 'std-shim.cpp'), '-o', STD_SHIM_O], { stdio: 'pipe', timeout: 60000 });
    // thử biên dịch một chương trình dùng map/printf để chắc chắn sysroot đầy đủ
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jcp-'));
    try {
      fs.writeFileSync(path.join(dir, 't.cpp'), '#include <bits/stdc++.h>\nint main(){ std::map<int,int> m; m[1]=2; printf("%d", m[1]); }\n');
      execFileSync(CLANG, [...STD_FLAGS, 't.cpp', STD_SHIM_O, ...STD_LINK, '-o', 't.wasm'], { cwd: dir, stdio: 'pipe', timeout: 60000 });
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    stdMode = { ok: true };
  } catch (e) {
    stdMode = { ok: false, error: String(e.stderr || e.message).slice(0, 300) };
    console.warn('⚠️  C++ chuẩn (libc++/WASI) chưa có – dùng chế độ rút gọn. Cài: wasi-libc libc++-dev-wasm32 libc++abi-dev-wasm32 libclang-rt-dev-wasm32 (cùng phiên bản clang).');
  }
}
const RUNTIME_O = path.join(CACHE, `runtime-${RUNTIME_VER}.o`);
let toolchain = { ok: false, error: '' };
function prepareRuntime() {
  try {
    execFileSync(CLANG, ['--version'], { stdio: 'pipe' });
    if (!fs.existsSync(RUNTIME_O)) execFileSync(CLANG, [...FLAGS, '-c', path.join(CPP_DIR, 'runtime.cpp'), '-o', RUNTIME_O], { stdio: 'pipe', timeout: 60000 });
    execFileSync(WASM_LD, ['--version'], { stdio: 'pipe' });
    toolchain = { ok: true };
  } catch (e) {
    toolchain = { ok: false, error: e.code === 'ENOENT' ? 'Máy chủ chưa cài clang và lld (sudo apt install clang lld).' : String(e.stderr || e.message).slice(0, 500) };
    console.warn('⚠️  C++ build chưa sẵn sàng:', toolchain.error);
  }
}
prepareRuntime();
if (toolchain.ok) prepareStd();

// ---- hàng đợi build ----
let running = 0;
const waiting = [];
function slot() { return new Promise(res => { if (running < MAX_PARALLEL) { running++; res(); } else waiting.push(res); }); }
function release() { running--; const n = waiting.shift(); if (n) { running++; n(); } }

function run(cmd, args, cwd) {
  const full = HAS_PRLIMIT ? ['prlimit', ['--as=1500000000', '--cpu=20', '--nproc=64', '--', cmd, ...args]] : [cmd, args];
  return new Promise(resolve => {
    execFile(full[0], full[1], { cwd, timeout: 20000, maxBuffer: 1 << 20, env: { PATH: process.env.PATH, HOME: cwd, TMPDIR: cwd } }, (err, stdout, stderr) => {
      resolve({ code: err ? (err.killed ? 'timeout' : err.code || 1) : 0, out: String(stdout || '') + String(stderr || '') });
    });
  });
}

// ---- lỗi biên dịch tiếng Việt ----
function friendly(msg) {
  if (/use of undeclared identifier 'system'/.test(msg)) return 'Trên web không cần system("pause") hay system("cls"). Em hãy xóa dòng này.';
  let m;
  if ((m = msg.match(/use of undeclared identifier '([^']+)'(?:; did you mean '([^']+)')?/))) return `Máy chưa biết “${m[1]}” là gì.${m[2] ? ` Có phải em định gõ “${m[2]}”?` : ' Em đã khai báo biến hoặc hàm này chưa? (C++ phân biệt chữ hoa, chữ thường)'}`;
  if (/expected ';'/.test(msg)) return 'Thiếu dấu chấm phẩy ; ở cuối câu lệnh.';
  if (/expected '}'/.test(msg)) return 'Thiếu dấu ngoặc nhọn đóng }.';
  if (/expected '\)'/.test(msg)) return 'Thiếu dấu ngoặc đóng ).';
  if (/expected ']'/.test(msg)) return 'Thiếu dấu ngoặc vuông đóng ].';
  if (/expected expression/.test(msg)) return 'Câu lệnh chưa đúng: máy đang chờ một giá trị (số, biến hoặc phép tính).';
  if ((m = msg.match(/unknown type name '([^']+)'/))) return `Kiểu dữ liệu “${m[1]}” không tồn tại. Hãy kiểm tra chính tả (int, double, bool, string...).`;
  if ((m = msg.match(/no matching function for call to '([^']+)'/))) return `Gọi hàm “${m[1]}” với tham số chưa đúng kiểu hoặc chưa đủ số lượng.`;
  if (/invalid operands to binary expression/.test(msg)) return 'Phép toán đang dùng hai kiểu dữ liệu không hợp nhau (ví dụ chữ với số).';
  if (/cannot initialize a variable of type|cannot convert|no viable conversion/.test(msg)) return 'Giá trị không đúng kiểu dữ liệu của biến.';
  if ((m = msg.match(/redefinition of '([^']+)'/))) return `“${m[1]}” đã được khai báo trước đó.`;
  if ((m = msg.match(/no member named '([^']+)'/))) return `Đối tượng không có thành phần “${m[1]}”. Ví dụ đúng: cat.x, cat.Hide(), v.size().`;
  if (/missing terminating/.test(msg)) return 'Chuỗi chữ hoặc ký tự chưa có dấu nháy đóng.';
  if (/extraneous closing brace/.test(msg)) return 'Có dấu ngoặc nhọn đóng } thừa.';
  if (/expected unqualified-id/.test(msg)) return 'Cú pháp chưa đúng ở đây (có thể thừa dấu ngoặc hoặc dấu chấm phẩy).';
  if (/non-void function does not return a value/.test(msg)) return 'Hàm khai báo có giá trị trả về nhưng thiếu lệnh return.';
  // chỉ gặp ở chế độ rút gọn (máy chủ chưa cài thư viện C++ chuẩn cho WebAssembly)
  let mm = msg.match(/no (?:template|type) named '(map|set|multiset|multimap|queue|priority_queue|stack|deque|unordered_map|unordered_set|stringstream|istringstream|ostringstream|list|bitset)'/);
  if (mm) return `Máy chủ JOYCODER này chưa cài thư viện C++ chuẩn đầy đủ nên chưa dùng được ${mm[1]}. Báo thầy cô/quản trị cài gói wasi-libc và libc++-dev-wasm32 (xem README).`;
  if (/basic_(i|o)?fstream|basic_filebuf/.test(msg)) return 'JOYCODER chưa hỗ trợ đọc/ghi file (ifstream, ofstream). Hãy dùng cin/cout – nếu bài có freopen thì máy tự đọc từ ô Dữ liệu vào và in ra khung Kết quả.';
  if (/exceptions disabled/.test(msg)) return 'JOYCODER chưa hỗ trợ try / catch / throw (ngoại lệ) trong C++. Hãy kiểm tra lỗi bằng if.';
  if (/'main' must return 'int'/.test(msg)) return 'Hàm main phải có kiểu int: int main() { ... }';
  return 'Lỗi biên dịch: ' + msg;
}
function parseErrors(out) {
  const errs = [];
  for (const line of out.split('\n')) {
    let m = line.match(/^main\.cpp:(\d+):(\d+):\s*(error|fatal error):\s*(.*)$/);
    if (m) { errs.push({ line: +m[1], col: +m[2], raw: m[4], friendly: friendly(m[4]) }); continue; }
    m = line.match(/wasm-ld(?:-\d+)?: error: .*undefined symbol: (.*)$/);
    if (m) {
      const sym = m[1].trim();
      if (sym === 'gets') { errs.push({ line: 0, raw: line.trim().replace(/\S*\/(cpp-cache|tmp|usr)\/\S*/g, '…'), friendly: 'Hàm gets() đã bị bỏ khỏi C++ hiện đại. Hãy dùng getline(cin, s) hoặc cin >> s.' }); continue; }
      if (sym === 'main' || sym === '__main_void' || sym === '__main_argc_argv') { errs.push({ line: 0, raw: 'undefined symbol: main', friendly: 'Chương trình cần có hàm int main() { ... }' }); continue; }
      errs.push({ line: 0, raw: line.trim().replace(/\S*\/(cpp-cache|tmp|usr)\/\S*/g, '…'), friendly: `Hàm “${sym.replace(/\(.*$/, '')}” được gọi nhưng chưa được viết, hoặc JOYCODER chưa hỗ trợ.` });
    } else if (/wasm-ld(?:-\d+)?: error/.test(line)) errs.push({ line: 0, raw: line.trim().replace(/\S*\/(cpp-cache|tmp)\/\S*/g, '…'), friendly: 'Lỗi liên kết chương trình: ' + line.replace(/^.*error:\s*/, '') });
  }
  if (!errs.length && /linker command failed/.test(out)) errs.push({ line: 0, raw: '', friendly: 'Lỗi liên kết chương trình.' });
  if (!errs.length && out.trim()) errs.push({ line: 0, raw: out.trim().slice(0, 400), friendly: 'Biên dịch không thành công.' });
  return errs.slice(0, 8);
}

function checkIncludes(src, std) {
  const errs = [];
  src.split('\n').forEach((line, i) => {
    if (!/^\s*#\s*(include|import|embed)/.test(line)) return;
    const m = line.match(/^\s*#\s*include\s*[<"]([A-Za-z0-9_./+-]+)[>"]\s*(\/\/.*)?$/);
    if (!m) { errs.push({ line: i + 1, raw: line.trim(), friendly: 'Dòng #include này không hợp lệ. Hãy viết dạng #include <iostream>.' }); return; }
    if (std ? !STD_HEADERS.has(m[1]) : !ALLOWED.has(m[1])) errs.push({ line: i + 1, raw: line.trim(), friendly: std ? (/^(conio\.h|windows\.h|dos\.h|graphics\.h)$/i.test(m[1]) ? `<${m[1]}> chỉ có trên Windows/Dev-C++, không chạy trên web. Hãy xóa dòng này (bỏ getch(), Sleep(), system("cls")…).` : `Thư viện <${m[1]}> không có trong C++ chuẩn hoặc JOYCODER chưa hỗ trợ.`) : (stdMode.ok && STD_HEADERS.has(m[1]) ? `Chương trình game (joycoder.h) chưa dùng được <${m[1]}>. Game C++ dùng được: iostream, string, vector, algorithm, cmath, iomanip, cstdio.` : `Thư viện <${m[1]}> chưa được hỗ trợ trong JOYCODER. Dùng được: iostream, string, vector, algorithm, cmath, iomanip, cstdio, bits/stdc++.h.`) });
  });
  if (/__has_include|#\s*embed/.test(src)) errs.push({ line: 0, raw: '', friendly: 'Chương trình dùng chỉ thị tiền xử lý không được phép.' });
  return errs;
}

async function build(source) {
  if (!toolchain.ok) return { status: 'unavailable', errors: [{ line: 0, raw: toolchain.error || '', friendly: 'Máy chủ JOYCODER chưa cài trình biên dịch C++ nên chưa chạy được C++. Hãy báo thầy cô/quản trị trang (cài clang, lld – xem README). Python và khối lệnh vẫn dùng bình thường.' }] };
  const std = stdMode.ok && !/joycoder\.h/.test(source);
  const hash = crypto.createHash('sha256').update((std ? 'std:' + STD_VER : RUNTIME_VER) + '\n' + source).digest('hex').slice(0, 40);
  const out = path.join(CACHE, hash + '.wasm');
  if (fs.existsSync(out)) { fs.utimesSync(out, new Date(), new Date()); return { status: 'cached', hash }; }
  const inc = checkIncludes(source, std);
  if (inc.length) return { status: 'failed', errors: inc };
  await slot();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jcb-'));
  const t0 = Date.now();
  try {
    fs.writeFileSync(path.join(dir, 'main.cpp'), source);
    let r = await run(CLANG, [...(std ? STD_FLAGS : FLAGS), '-c', 'main.cpp', '-o', 'main.o'], dir);
    if (r.code === 'timeout') return { status: 'timeout', errors: [{ line: 0, friendly: 'Biên dịch quá lâu. Chương trình có thể quá phức tạp.' }] };
    if (r.code !== 0) return { status: 'failed', errors: parseErrors(r.out) };
    const warnings = r.out.trim() ? r.out.split('\n').filter(l => /warning:/.test(l)).slice(0, 5) : [];
    r = std ? await run(CLANG, [...STD_FLAGS, 'main.o', STD_SHIM_O, ...STD_LINK, '-o', 'main.wasm'], dir) : await run(WASM_LD, ['--no-entry', '--strip-all', '-z', 'stack-size=1048576', '--initial-memory=4194304', '--max-memory=268435456', '-o', 'main.wasm', 'main.o', RUNTIME_O], dir);
    if (r.code !== 0) return { status: 'failed', errors: parseErrors(r.out) };
    fs.copyFileSync(path.join(dir, 'main.wasm'), out);
    return { status: 'succeeded', hash, ms: Date.now() - t0, warnings };
  } finally {
    release();
    fs.rm(dir, { recursive: true, force: true }, () => {});
  }
}

// Dọn cache cũ (giữ 30 ngày)
function cleanCache() {
  const limit = Date.now() - 30 * 86400e3;
  for (const f of fs.readdirSync(CACHE)) {
    if (!f.endsWith('.wasm')) continue;
    const p = path.join(CACHE, f);
    try { if (fs.statSync(p).mtimeMs < limit) fs.unlinkSync(p); } catch (_) { /* bỏ qua */ }
  }
}
cleanCache();
setInterval(cleanCache, 86400e3).unref();

const r = express.Router();
const userLimiter = A.rateLimiter({ windowMs: 10 * 60e3, max: Number(process.env.CPP_BUILDS_PER_10MIN) || 120, key: req => 'cpp:' + req.user.id, message: 'Em đã biên dịch C++ quá nhiều lần trong 10 phút. Hãy đợi vài phút rồi chạy lại nhé.' });
const guestLimiter = A.rateLimiter({ windowMs: 10 * 60e3, max: Number(process.env.CPP_GUEST_BUILDS_PER_10MIN) || 400, key: req => 'cppip:' + req.ip, message: 'Máy này đã biên dịch C++ quá nhiều lần trong 10 phút. Hãy đợi vài phút, hoặc đăng nhập để chạy tiếp.' });
const limiter = (req, res, next) => (req.user ? userLimiter : guestLimiter)(req, res, next);
function cachedHash(source) {
  const std = stdMode.ok && !/joycoder\.h/.test(source);
  const hash = crypto.createHash('sha256').update((std ? 'std:' + STD_VER : RUNTIME_VER) + '\n' + source).digest('hex').slice(0, 40);
  return fs.existsSync(path.join(CACHE, hash + '.wasm')) ? hash : null;
}
const allowGuests = process.env.CPP_GUESTS !== '0';
const loginIfNeeded = (req, res, next) => (allowGuests || req.user ? next() : A.requireLogin(req, res, next));

r.get('/cpp/status', (req, res) => res.json({ available: toolchain.ok, std: stdMode.ok, error: toolchain.ok ? null : toolchain.error }));

r.post('/cpp/build', loginIfNeeded, (req, res, next) => {
  // bản đã biên dịch rồi: trả ngay, không tính vào giới hạn
  const h = cachedHash(String((req.body || {}).source || ''));
  if (h) return res.json({ status: 'cached', hash: h, url: `/api/cpp/wasm/${h}` });
  next();
}, limiter, async (req, res) => {
  const source = String((req.body || {}).source || '');
  if (!source.trim()) return res.status(400).json({ error: 'Chưa có mã nguồn.' });
  if (source.length > 60000) return res.status(413).json({ error: 'Chương trình quá dài (tối đa khoảng 60 000 ký tự).' });
  const result = await build(source);
  if (result.hash) result.url = `/api/cpp/wasm/${result.hash}`;
  res.json(result); // 'unavailable' vẫn trả 200 để giao diện hiện lời báo tiếng Việt
});

r.get('/cpp/wasm/:hash', (req, res) => {
  if (!/^[a-f0-9]{40}$/.test(req.params.hash)) return res.status(400).end();
  const p = path.join(CACHE, req.params.hash + '.wasm');
  if (!fs.existsSync(p)) return res.status(404).json({ error: 'Không tìm thấy bản build.' });
  res.setHeader('Content-Type', 'application/wasm');
  res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
  fs.createReadStream(p).pipe(res);
});

module.exports = { router: r, build, checkIncludes, wasmPath: hash => path.join(CACHE, hash + '.wasm'), stdAvailable: () => toolchain.ok && stdMode.ok };
