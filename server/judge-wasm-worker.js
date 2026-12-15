'use strict';
// Luồng chấm bài C++ (chương trình đã biên dịch ra WebAssembly/WASI).
// Nhận { wasmPath, input } → chạy _start với stdin = input, trả { out, err, ms }.
const { parentPort } = require('worker_threads');
const fs = require('fs');

const OUT_LIMIT = 1000000;
const mods = new Map();
class Exit { constructor(c) { this.code = c; } }
class OutLimit { }
const dec = new TextDecoder();

function run(mod, inputBytes) {
  let mem, pos = 0, out = '', errText = '', exc = false;
  const dv = () => new DataView(mem.buffer);
  const t0 = Date.now();
  const W = {
    args_sizes_get: (c, s) => { dv().setUint32(c, 1, true); dv().setUint32(s, 5, true); return 0; },
    args_get: (argv, buf) => { dv().setUint32(argv, buf, true); new Uint8Array(mem.buffer).set([109, 97, 105, 110, 0], buf); return 0; },
    environ_sizes_get: (c, s) => { dv().setUint32(c, 0, true); dv().setUint32(s, 0, true); return 0; },
    environ_get: () => 0,
    clock_res_get: (id, o) => { dv().setBigUint64(o, 1000n, true); return 0; },
    clock_time_get: (id, p, o) => { dv().setBigUint64(o, BigInt(Math.floor((id === 0 ? Date.now() : performance.now()) * 1e6)), true); return 0; },
    random_get: (b, l) => { const a = new Uint8Array(mem.buffer, b, l); for (let i = 0; i < l; i++) a[i] = (Math.random() * 256) | 0; return 0; },
    fd_write: (fd, iovs, n, nw) => {
      if (fd !== 1 && fd !== 2) return 8;
      const d = dv(); let total = 0, t = '';
      for (let i = 0; i < n; i++) { const p = d.getUint32(iovs + i * 8, true), l = d.getUint32(iovs + i * 8 + 4, true); t += dec.decode(new Uint8Array(mem.buffer, p, l)); total += l; }
      if (fd === 1) out += t; else { if (t.includes('[JOYCODER_EXCEPTION]')) exc = true; errText += t; }
      d.setUint32(nw, total, true);
      if (out.length > OUT_LIMIT) throw new OutLimit();
      return 0;
    },
    fd_read: (fd, iovs, n, nr) => {
      if (fd !== 0) return 8;
      const d = dv(); let got = 0;
      for (let i = 0; i < n && pos < inputBytes.length; i++) {
        const p = d.getUint32(iovs + i * 8, true), l = d.getUint32(iovs + i * 8 + 4, true);
        const k = Math.min(l, inputBytes.length - pos);
        new Uint8Array(mem.buffer, p, k).set(inputBytes.subarray(pos, pos + k));
        pos += k; got += k;
      }
      d.setUint32(nr, got, true); return 0;
    },
    fd_close: () => 0, fd_seek: (fd) => (fd <= 2 ? 70 : 8),
    fd_fdstat_get: (fd, o) => { if (fd > 2) return 8; const d = dv(); d.setUint8(o, 2); d.setUint16(o + 2, 0, true); d.setBigUint64(o + 8, 0xffffffffn, true); d.setBigUint64(o + 16, 0xffffffffn, true); return 0; },
    fd_fdstat_set_flags: () => 0, fd_prestat_get: () => 8, fd_prestat_dir_name: () => 8,
    path_open: () => 44, proc_exit: c => { throw new Exit(c); }, sched_yield: () => 0, poll_oneoff: () => 52,
  };
  let err = null;
  try {
    const inst = new WebAssembly.Instance(mod, { wasi_snapshot_preview1: new Proxy(W, { get: (t, k) => t[k] || (() => 52) }) });
    mem = inst.exports.memory;
    inst.exports._start();
  } catch (e) {
    if (e instanceof Exit) { if (e.code === 134 || exc) err = 'Chương trình gặp lỗi khi chạy (exception / abort).'; }
    else if (e instanceof OutLimit) err = 'Chương trình in ra quá nhiều (hơn 1 triệu ký tự).';
    else if (exc) err = 'Chương trình gặp lỗi khi chạy (ví dụ .at() ngoài phạm vi, stoi với chữ, hết bộ nhớ).';
    else {
      const m = String(e && e.message || e);
      err = /divide by zero/i.test(m) ? 'Chia cho 0.' : /out of bounds/i.test(m) ? 'Truy cập bộ nhớ ngoài vùng (chỉ số mảng vượt kích thước hoặc đệ quy quá sâu).'
        : /unreachable/i.test(m) ? 'Chương trình dừng bất thường (chia cho 0, chỉ số mảng sai, đệ quy vô hạn…).' : /stack/i.test(m) ? 'Đệ quy quá sâu.' : 'Lỗi khi chạy: ' + m.slice(0, 200);
    }
  }
  return { out, err, ms: Date.now() - t0 };
}

parentPort.on('message', m => {
  if (m.type !== 'run') return;
  try {
    let mod = mods.get(m.wasmPath);
    if (!mod) { mod = new WebAssembly.Module(fs.readFileSync(m.wasmPath)); mods.set(m.wasmPath, mod); if (mods.size > 20) mods.delete(mods.keys().next().value); }
    const r = run(mod, new TextEncoder().encode(m.input));
    parentPort.postMessage({ type: 'result', id: m.id, ...r });
  } catch (e) {
    parentPort.postMessage({ type: 'result', id: m.id, out: '', err: 'Lỗi máy chấm: ' + String(e && e.message || e).slice(0, 300), ms: 0 });
  }
});
parentPort.postMessage({ type: 'ready' });
