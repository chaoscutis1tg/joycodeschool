// C++ Web Worker: chạy file .wasm do máy chủ biên dịch. Dùng chung giao thức với py-worker.js,
// nên JoyRuntime chạy game C++ y hệt game Python. Nút Dừng = hủy Worker.
const FIELDS = ['x', 'y', 'vx', 'vy', 'size', 'angle', 'visible', 'bounce', 'keep_inside'];
const BOOL_FIELDS = new Set([6, 7, 8]);
const KEY_BITS = { left: 1, right: 2, up: 4, down: 8, space: 16, a: 32, d: 64, w: 128, s: 256 };
const dec = new TextDecoder();
const enc = new TextEncoder();
const modules = new Map();

let inst = null, mem = null;
let ops = [], printBuf = '', stdin = new Uint8Array(0);
let idToH = new Map(), hToId = new Map();
let registry = null;
let interactive = false, stdinEOF = false;
let rnd = Math.random;
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
class NeedInput { }

function str(p, len) { return dec.decode(new Uint8Array(mem.buffer, p, len)); }
function cstr(p) { const b = new Uint8Array(mem.buffer); let e = p; while (b[e]) e++; return dec.decode(b.subarray(p, e)); }
class ExitSignal { constructor(code) { this.code = code; } }

function imports() {
  return {
    env: {
      js_print: (p, len) => { printBuf += str(p, len); },
      js_stdin_len: () => stdin.length,
      js_stdin_read: dst => { new Uint8Array(mem.buffer, dst, stdin.length).set(stdin); },
      js_random: () => rnd(),
      js_need_input: () => { if (interactive && !stdinEOF) throw new NeedInput(); return 0; },
      js_exit: code => { throw new ExitSignal(code); },
      js_op_set: (h, f, v) => { const id = hToId.get(h); if (id) ops.push(['set', id, FIELDS[f], BOOL_FIELDS.has(f) ? !!v : v]); },
      js_op_clone: (src, nh, x, y) => {
        const sid = hToId.get(src);
        if (!sid) return;
        const base = sid.split('#')[0];
        const nid = `${base}#c${nh}`;
        idToH.set(nid, nh); hToId.set(nh, nid);
        ops.push(['clone', sid, nid, x, y]);
      },
      js_op_delete: h => { const id = hToId.get(h); if (id) ops.push(['delete', id]); },
      js_op_say: (h, p, len, secs) => { const id = hToId.get(h); if (id) ops.push(['say', id, str(p, len), secs]); },
      js_op_costume: (h, p, len) => { const id = hToId.get(h); if (id) ops.push(['set', id, 'costume', str(p, len)]); },
      js_op_score: v => ops.push(['score', v]),
      js_op_lives: v => ops.push(['lives', v]),
      js_op_end: k => ops.push(['end', k ? 'win' : 'lose']),
      js_op_sound: (p, len) => ops.push(['sound', str(p, len)]),
      js_reg: (kind, idx, a, b, sec, p, len) => {
        if (!registry) return;
        const name = h => (hToId.get(h) || '').split('#')[0];
        if (kind === 0) registry.start++;
        else if (kind === 1) registry.keys[idx] = str(p, len);
        else if (kind === 2) registry.clicks[idx] = name(a);
        else if (kind === 3) registry.collides[idx] = [name(a), name(b)];
        else if (kind === 4) registry.frame = true;
        else if (kind === 5) registry.every[idx] = sec;
        else if (kind === 6) registry.after[idx] = sec;
      },
    },
  };
}

async function loadModule(url) {
  let mod = modules.get(url);
  if (!mod) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Không tải được chương trình đã biên dịch.');
    mod = await WebAssembly.compile(await res.arrayBuffer());
    modules.set(url, mod);
    if (modules.size > 30) modules.delete(modules.keys().next().value);
  }
  return mod;
}
async function instantiate(url) {
  const mod = await loadModule(url);
  inst = await WebAssembly.instantiate(mod, imports());
  rnd = Math.random;
  mem = inst.exports.memory;
  ops = []; printBuf = ''; idToH = new Map(); hToId = new Map();
}

function friendlyTrap(e) {
  const m = String(e && e.message || e);
  if (/divide by zero/i.test(m)) return 'Chia số nguyên cho 0.';
  if (/out of bounds/i.test(m)) return 'Truy cập bộ nhớ ngoài vùng cho phép: chỉ số vượt quá kích thước mảng/vector, hoặc hàm đệ quy gọi lại chính nó quá sâu.';
  if (/unreachable/i.test(m)) return 'Chương trình dừng bất thường: có thể dùng .at() với chỉ số ngoài phạm vi, hoặc dùng hết bộ nhớ.';
  if (/call stack|stack overflow/i.test(m)) return 'Hàm gọi lại chính nó quá nhiều lần (đệ quy quá sâu).';
  if (/integer overflow/i.test(m)) return 'Phép chia hoặc đổi kiểu số nguyên bị tràn số.';
  return 'Lỗi khi chạy chương trình C++: ' + m;
}

function takePrints() {
  if (!printBuf) return [];
  const t = printBuf.replace(/\n$/, '');
  printBuf = '';
  return t.split('\n');
}
function result(type, extra) {
  const o = ops; ops = [];
  return { type, ops: o, prints: takePrints(), vars: {}, trace: [], ...extra };
}
function errorOf(e) {
  return { type: 'error', line: 0, friendly: friendlyTrap(e), raw: String(e && e.message || e), ops: [], prints: takePrints() };
}

function applyScene(scene) {
  const X = inst.exports;
  const n = X.jc_sprite_count();
  const byName = new Map((scene || []).map(s => [s.name, s]));
  for (let h = 1; h <= n; h++) {
    const name = cstr(X.jc_sprite_name(h));
    idToH.set(name, h); hToId.set(h, name);
    const s = byName.get(name);
    if (s) setFields(h, s);
  }
}
function setFields(h, s) {
  const X = inst.exports;
  FIELDS.forEach((f, i) => { if (s[f] !== undefined && s[f] !== null) X.jc_set(h, i, typeof s[f] === 'boolean' ? (s[f] ? 1 : 0) : Number(s[f]) || 0); });
}

async function handleRun(m) {
  if (isWasi(await loadModule(m.wasmUrl))) return { type: 'error', line: 0, friendly: 'Chương trình này không có nhân vật hay sự kiện game. Hãy thêm #include "joycoder.h" để làm game, hoặc chạy như chương trình C++ thường.', raw: 'not a game', ops: [], prints: [] };
  await instantiate(m.wasmUrl);
  registry = { start: 0, keys: [], clicks: [], collides: [], frame: false, every: [], after: [] };
  stdin = enc.encode(m.stdin ? m.stdin.join('\n') + '\n' : '');
  try {
    inst.exports.jc_init();
    applyScene(m.scene);
    const missing = (m.scene || []).length && idToH.size === 0;
    ops = [];
    if (inst.exports.jc_start() === -999) return { type: 'error', line: 0, friendly: 'Chương trình cần có hàm int main() { ... }', raw: 'no main', ops: [], prints: [] };
    const r = result('registered', { handlers: registry, vars: { 'điểm': 0, 'mạng': 3 } });
    if (missing) r.prints.unshift('(Gợi ý: khai báo nhân vật bằng Sprite cat("cat"); với tên trùng tên trong tab Nhân vật)');
    return r;
  } catch (e) {
    if (e instanceof ExitSignal) return result('registered', { handlers: registry });
    return errorOf(e);
  }
}

function handleEvents(m) {
  const X = inst.exports;
  const st = m.state || {};
  const seen = new Set();
  for (const [id, s] of Object.entries(st.sprites || {})) {
    const h = idToH.get(id);
    if (!h) continue;
    seen.add(h);
    setFields(h, s);
  }
  for (const [h, id] of hToId) if (id.includes('#') && !seen.has(h)) { X.jc_mark_deleted(h); hToId.delete(h); idToH.delete(id); }
  let keys = 0;
  for (const k of st.keys || []) keys |= KEY_BITS[k] || 0;
  X.jc_set_globals(st.score || 0, st.lives ?? 3, keys);
  try {
    for (const ev of m.events || []) {
      if (ev.t === 'start') X.jc_event(0, 0, 0, 0);
      else if (ev.t === 'key') registry.keys.forEach((k, i) => { if (k === ev.key) X.jc_event(1, i, 0, 0); });
      else if (ev.t === 'click') X.jc_event(2, ev.i, idToH.get(ev.id) || 0, 0);
      else if (ev.t === 'collide') X.jc_event(3, ev.i, idToH.get(ev.a) || 0, idToH.get(ev.b) || 0);
      else if (ev.t === 'frame') X.jc_event(4, 0, 0, 0);
      else if (ev.t === 'every') X.jc_event(5, ev.i, 0, 0);
      else if (ev.t === 'after') X.jc_event(6, ev.i, 0, 0);
    }
  } catch (e) {
    if (e instanceof ExitSignal) return result('done', { vars: { 'điểm': st.score || 0, 'mạng': st.lives ?? 3 } });
    return errorOf(e);
  }
  return result('done', { vars: { 'điểm': X.jc_get_score(), 'mạng': X.jc_get_lives() } });
}

async function handlePlain(m) {
  const mod = await loadModule(m.wasmUrl);
  if (isWasi(mod)) return handlePlainWasi(m, mod);
  await instantiate(m.wasmUrl);
  registry = null;
  interactive = !!m.interactive; stdinEOF = !!m.eof;
  rnd = m.seed != null ? seeded(m.seed) : Math.random;
  stdin = enc.encode((m.stdin || []).join('\n') + ((m.stdin || []).length ? '\n' : ''));
  try {
    inst.exports.jc_init();
    if (inst.exports.jc_start() === -999) return { type: 'error', line: 0, friendly: 'Chương trình cần có hàm int main() { ... }', raw: 'no main', prints: takePrints() };
    inst.exports.jc_flush();
  } catch (e) {
    if (e instanceof NeedInput) {
      const raw = printBuf; printBuf = '';
      const nl = raw.lastIndexOf('\n');
      const prompt = nl >= 0 ? raw.slice(nl + 1) : raw;      // dòng in cuối chưa xuống dòng = lời nhắc
      printBuf = nl >= 0 ? raw.slice(0, nl + 1) : '';
      return { type: 'need-input', prompt, prints: takePrints() };
    }
    if (!(e instanceof ExitSignal)) return errorOf(e);
  } finally { interactive = false; rnd = Math.random; }
  return { type: 'plain-done', prints: takePrints() };
}


// ---------- Chế độ C++ chuẩn (WASI): chương trình dùng libc++ thật ----------
const OUT_LIMIT = 1000000; // ký tự in ra tối đa, tránh treo trình duyệt khi in vô hạn
class OutputLimit { }
const timeBase = new Map();
let wasiStdinPos = 0, wasiOut = 0;
function isWasi(mod) { return WebAssembly.Module.imports(mod).some(i => i.module === 'wasi_snapshot_preview1'); }
function wasiImports(seed) {
  const ENOSYS = 52, EBADF = 8, ENOENT = 44;
  const dv = () => new DataView(mem.buffer);
  if (seed != null && !timeBase.has(seed)) { timeBase.set(seed, Date.now()); if (timeBase.size > 50) timeBase.delete(timeBase.keys().next().value); }
  const t0 = seed != null ? timeBase.get(seed) : Date.now();
  const p0 = performance.now();
  const W = {
    args_sizes_get: (argc, size) => { dv().setUint32(argc, 1, true); dv().setUint32(size, 5, true); return 0; },
    args_get: (argv, buf) => { dv().setUint32(argv, buf, true); new Uint8Array(mem.buffer).set([109, 97, 105, 110, 0], buf); return 0; },
    environ_sizes_get: (c, s) => { dv().setUint32(c, 0, true); dv().setUint32(s, 0, true); return 0; },
    environ_get: () => 0,
    clock_res_get: (id, out) => { dv().setBigUint64(out, 1000n, true); return 0; },
    clock_time_get: (id, prec, out) => {
      const ms = id === 0 ? t0 + (performance.now() - p0) : performance.now();
      dv().setBigUint64(out, BigInt(Math.floor(ms * 1e6)), true); return 0;
    },
    random_get: (buf, len) => { const b = new Uint8Array(mem.buffer, buf, len); for (let i = 0; i < len; i++) b[i] = Math.floor(rnd() * 256); return 0; },
    fd_write: (fd, iovs, n, nw) => {
      if (fd !== 1 && fd !== 2) return EBADF;
      const d = dv(); let total = 0, text = '';
      for (let i = 0; i < n; i++) { const p = d.getUint32(iovs + i * 8, true), l = d.getUint32(iovs + i * 8 + 4, true); text += dec.decode(new Uint8Array(mem.buffer, p, l), { stream: true }); total += l; }
      if (fd === 2 && text.includes('[JOYCODER_EXCEPTION]')) { wasiException = true; text = text.replace(/\n?\[JOYCODER_EXCEPTION\]\n?/, ''); }
      printBuf += text; wasiOut += text.length;
      d.setUint32(nw, total, true);
      if (wasiOut > OUT_LIMIT) throw new OutputLimit();
      return 0;
    },
    fd_read: (fd, iovs, n, nr) => {
      if (fd !== 0) return EBADF;
      const d = dv(); let got = 0;
      if (wasiStdinPos >= stdin.length && interactive && !stdinEOF) throw new NeedInput();
      for (let i = 0; i < n && wasiStdinPos < stdin.length; i++) {
        const p = d.getUint32(iovs + i * 8, true), l = d.getUint32(iovs + i * 8 + 4, true);
        // đọc từng dòng một, để chương trình chỉ đòi thêm dữ liệu khi thật sự cần
        let end = stdin.indexOf(10, wasiStdinPos); end = end < 0 ? stdin.length : end + 1;
        const k = Math.min(l, end - wasiStdinPos);
        new Uint8Array(mem.buffer, p, k).set(stdin.subarray(wasiStdinPos, wasiStdinPos + k));
        if (interactive) printBuf += dec.decode(stdin.subarray(wasiStdinPos, wasiStdinPos + k)); // hiện lại chữ em gõ, như màn hình dòng lệnh
        wasiStdinPos += k; got += k;
        if (k < l || wasiStdinPos === end) break;
      }
      d.setUint32(nr, got, true); return 0;
    },
    fd_close: () => 0,
    fd_seek: (fd, off, wh, out) => (fd <= 2 ? 70 /* ESPIPE */ : EBADF),
    fd_fdstat_get: (fd, out) => { if (fd > 2) return EBADF; const d = dv(); d.setUint8(out, 2); d.setUint16(out + 2, 0, true); d.setBigUint64(out + 8, 0xffffffffn, true); d.setBigUint64(out + 16, 0xffffffffn, true); return 0; },
    fd_fdstat_set_flags: () => 0,
    fd_prestat_get: () => EBADF,
    fd_prestat_dir_name: () => EBADF,
    path_open: () => ENOENT,
    proc_exit: code => { throw new ExitSignal(code); },
    sched_yield: () => 0,
    poll_oneoff: () => ENOSYS,
  };
  return { wasi_snapshot_preview1: new Proxy(W, { get: (t, k) => t[k] || (() => ENOSYS) }) };
}
let wasiException = false;

async function handlePlainWasi(m, mod) {
  interactive = !!m.interactive; stdinEOF = !!m.eof;
  rnd = m.seed != null ? seeded(m.seed) : Math.random;
  stdin = enc.encode((m.stdin || []).join('\n') + ((m.stdin || []).length ? '\n' : ''));
  wasiStdinPos = 0; wasiOut = 0; printBuf = ''; wasiException = false;
  let exitCode = 0;
  try {
    inst = await WebAssembly.instantiate(mod, wasiImports(m.seed));
    mem = inst.exports.memory;
    inst.exports._start();
  } catch (e) {
    if (e instanceof NeedInput) {
      const raw = printBuf; printBuf = '';
      const nl = raw.lastIndexOf('\n');
      const prompt = nl >= 0 ? raw.slice(nl + 1) : raw;
      printBuf = nl >= 0 ? raw.slice(0, nl + 1) : '';
      return { type: 'need-input', prompt, prints: takePrints(), echo: true };
    }
    if (e instanceof OutputLimit) return { type: 'error', line: 0, raw: 'OutputLimit', friendly: 'Chương trình in ra quá nhiều nên máy đã dừng lại. Có thể vòng lặp không bao giờ kết thúc. Hãy kiểm tra điều kiện dừng của vòng lặp.', prints: takePrints() };
    if (e instanceof ExitSignal) exitCode = e.code;
    else if (wasiException) return { type: 'error', line: 0, raw: 'exception', friendly: 'Chương trình gặp lỗi khi chạy: có thể dùng .at() với chỉ số ngoài phạm vi, stoi() với chữ không phải số, hoặc dùng quá nhiều bộ nhớ.', prints: takePrints() };
    else if (/unreachable/i.test(String(e && e.message))) return { type: 'error', line: 0, raw: String(e.message), friendly: 'Chương trình dừng bất thường. Thường do: chia cho 0, chỉ số mảng vượt quá kích thước, vòng lặp vô hạn (while(true) không có break), hàm đệ quy không có điểm dừng, hoặc hàm thiếu lệnh return.', prints: takePrints(), echo: true };
    else return { ...errorOf(e), echo: true };
  } finally { interactive = false; rnd = Math.random; }
  if (exitCode === 134 || wasiException) return { type: 'error', line: 0, raw: 'abort', friendly: 'Chương trình gặp lỗi khi chạy: có thể dùng .at() với chỉ số ngoài phạm vi, stoi() với chữ không phải số, hoặc dùng quá nhiều bộ nhớ.', prints: takePrints() };
  return { type: 'plain-done', prints: takePrints(), exitCode, echo: true };
}

postMessage({ type: 'ready' });
onmessage = async ev => {
  const m = ev.data;
  let out;
  try {
    if (m.type === 'run') out = await handleRun(m);
    else if (m.type === 'events') out = handleEvents(m);
    else if (m.type === 'plain') out = await handlePlain(m);
  } catch (e) { out = errorOf(e); }
  postMessage({ ...out, seq: m.seq });
};
