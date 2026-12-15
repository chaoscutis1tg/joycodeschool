'use strict';
// Tiến trình chấm bài Python trên máy chủ (Pyodide), chạy trong "lồng" của Node:
//   --permission chỉ cho đọc thư mục pyodide, không cho chạy lệnh hệ thống, không ghi file;
//   --disallow-code-generation-from-strings chặn eval/new Function.
// Mỗi lần nhận { code, input } → chạy chương trình với dữ liệu vào, trả { out, err, ms }.
// Máy chủ chính đặt giới hạn thời gian: quá giờ thì hủy tiến trình này và tạo tiến trình mới.
const path = require('path');
const fsC = require('fs').constants, osC = require('os').constants;
const send = process.send.bind(process);
const onMsg = f => process.on('message', f);
const parentPort = { postMessage: send, on: (ev, f) => onMsg(f) };
// Pyodide gọi process.binding('constants') lúc khởi động – bị chặn trong lồng, nên trả sẵn hằng số
try { Object.defineProperty(process, 'binding', { value: n => (n === 'constants' ? { fs: fsC, os: osC, ...fsC } : {}), configurable: true }); } catch (_) { /* bỏ qua */ }

const PY_HARNESS = `
import sys, io, builtins, traceback, time
_LIMIT = 1000000
class _OutLimit(BaseException):
    pass
class _Out(io.StringIO):
    def write(self, s):
        if self.tell() + len(s) > _LIMIT:
            raise _OutLimit()
        return super().write(s)
_saved_builtins = dict(builtins.__dict__)
_base_modules = set(sys.modules)
def _judge(code, data):
    out = _Out()
    inp = io.StringIO(data)
    def _input(prompt=""):
        # khi chấm, lời nhắc của input("...") KHÔNG in ra để không làm sai kết quả
        line = inp.readline()
        if line == "":
            raise EOFError("Hết dữ liệu vào")
        return line[:-1] if line.endswith("\\n") else line
    old = sys.stdin, sys.stdout, sys.stderr
    sys.stdin, sys.stdout, sys.stderr = inp, out, io.StringIO()
    builtins.input = _input
    err = None
    t0 = time.perf_counter()
    try:
        exec(compile(code, "<bai>", "exec"), {"__name__": "__main__"})
    except SystemExit:
        pass
    except _OutLimit:
        err = "Chương trình in ra quá nhiều (hơn 1 triệu ký tự)."
    except BaseException as e:
        line = 0
        for fr in traceback.extract_tb(e.__traceback__):
            if fr.filename == "<bai>":
                line = fr.lineno
        if isinstance(e, SyntaxError) and e.filename == "<bai>":
            line = e.lineno or 0
        err = (f"Dòng {line}: " if line else "") + f"{type(e).__name__}: {e}"
    finally:
        ms = int((time.perf_counter() - t0) * 1000)
        sys.stdin, sys.stdout, sys.stderr = old
        # trả lại builtins và bỏ các module mới nạp để bài sau không bị ảnh hưởng
        builtins.__dict__.clear(); builtins.__dict__.update(_saved_builtins)
        for m in list(sys.modules):
            if m not in _base_modules:
                del sys.modules[m]
    return out.getvalue(), err, ms
`;

let py = null, J = null;
(async () => {
  const { loadPyodide } = require(path.join(__dirname, '..', 'node_modules', 'pyodide', 'pyodide.js'));
  py = await loadPyodide({ indexURL: path.join(__dirname, '..', 'node_modules', 'pyodide') + path.sep, stdout: () => {}, stderr: () => {} });
  // nạp sẵn các thư viện thường dùng để học sinh import nhanh
  py.runPython('import math, random, collections, itertools, functools, heapq, bisect, string, re, datetime, fractions, decimal, statistics');
  py.runPython(PY_HARNESS);
  // Cắt đường ra ngoài: chương trình Python không với tới mạng, tiến trình hay hệ thống file của máy chủ
  py.runPython(`
import sys
for _m in ["js", "pyodide_js", "pyodide.ffi", "pyodide.http", "pyodide.code", "_pyodide_core", "pyodide", "micropip"]:
    sys.modules[_m] = None
del _m
_base_modules = set(sys.modules)
_saved_builtins = dict(builtins.__dict__)
`);
  J = py.globals.get('_judge'); // giữ tham chiếu riêng: chương trình học sinh có đổi tên _judge cũng không ảnh hưởng
  for (const k of ['process', 'fetch', 'XMLHttpRequest', 'WebSocket', 'require', 'module', 'navigator', 'importScripts']) {
    try { delete globalThis[k]; } catch (_) { /* bỏ qua */ }
    try { globalThis[k] = undefined; } catch (_) { /* bỏ qua */ }
  }
  parentPort.postMessage({ type: 'ready' });
})().catch(e => parentPort.postMessage({ type: 'fatal', error: String(e && e.message || e) }));

parentPort.on('message', m => {
  if (m.type !== 'run') return;
  try {
    const res = J(m.code, m.input);
    const [out, err, ms] = res.toJs();
    res.destroy();
    parentPort.postMessage({ type: 'result', id: m.id, out, err, ms });
  } catch (e) {
    parentPort.postMessage({ type: 'result', id: m.id, out: '', err: 'Lỗi máy chấm: ' + String(e && e.message || e).slice(0, 300), ms: 0 });
  }
});
