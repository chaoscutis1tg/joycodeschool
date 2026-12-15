// Pyodide Web Worker: chạy code Python của học sinh, tách khỏi trang để vòng lặp vô hạn không làm treo giao diện.
// Nút Dừng = hủy Worker (không cần SharedArrayBuffer nên YouTube nhúng được trên cùng trang).
/* global importScripts, loadPyodide */
importScripts('/vendor/pyodide/pyodide.js');

let py = null;
let outText = '';
const outDec = new TextDecoder();

const BRIDGE = String.raw`
import sys, json, re, traceback, difflib, builtins
import joycoder as _jc

_ns = {}
_trace = []
_slow = False
_SKIP = set(_jc.__all__) | {"random", "math", "time"}
_SDK_NAMES = set(_jc.__all__)

def _vars():
    out = {}
    for k, v in _ns.items():
        if k.startswith("_") or k in _SKIP or k in _scene_names:
            continue
        if isinstance(v, bool) or isinstance(v, (int, float)):
            out[k] = v
        elif isinstance(v, str):
            out[k] = v[:40]
        if len(out) >= 12:
            break
    out["điểm"] = _jc._state["score"]
    out["mạng"] = _jc._state["lives"]
    return out

def _local(frame, event, arg):
    if event == "line":
        loc = {}
        if frame.f_code.co_name != "<module>":
            for k, v in frame.f_locals.items():
                if isinstance(v, (int, float, str)) and not isinstance(v, bool) and not k.startswith("_"):
                    loc[k] = v if not isinstance(v, str) else v[:40]
        _trace.append({"line": frame.f_lineno, "op": len(_jc._ops), "vars": {**_vars(), **loc}})
        if len(_trace) > 3000:
            sys.settrace(None)
            raise RuntimeError("Chạy chậm chỉ theo dõi được 3000 bước. Hãy dùng tốc độ Nhanh.")
    return _local

def _global(frame, event, arg):
    # chỉ theo dõi bên trong các hàm xử lý sự kiện, bỏ qua phần khai báo ở cấp module
    if frame.f_code.co_filename == "<joy>" and frame.f_code.co_name != "<module>":
        return _local
    return None

def _err_line(e):
    if isinstance(e, SyntaxError):
        return e.lineno or 0
    ln = 0
    tb = e.__traceback__
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == "<joy>":
            ln = tb.tb_lineno
        tb = tb.tb_next
    return ln

def _friendly(e):
    name = type(e).__name__
    msg = str(e)
    if isinstance(e, IndentationError):
        if "expected an indented block" in msg:
            return "Dòng này cần thụt vào trong (thêm 4 dấu cách) vì nó thuộc về dòng phía trên, dòng kết thúc bằng dấu hai chấm."
        if "unexpected indent" in msg:
            return "Dòng này thụt vào thừa. Hãy xóa bớt dấu cách ở đầu dòng."
        if "unindent does not match" in msg:
            return "Thụt lề không khớp với các dòng phía trên. Hãy dùng đúng 4 dấu cách cho mỗi mức."
        return "Thụt lề chưa đúng. Trong Python, các dòng thuộc cùng một khối phải thụt vào bằng nhau."
    if isinstance(e, SyntaxError):
        m = (e.msg or msg)
        if "expected ':'" in m:
            return "Thiếu dấu hai chấm : ở cuối dòng (sau if, for, while, def...)."
        if "unterminated string" in m or "EOL while scanning" in m:
            return "Chuỗi chữ chưa có dấu nháy đóng. Hãy kiểm tra cặp dấu \" \"."
        if "was never closed" in m:
            return "Có dấu ngoặc mở nhưng chưa đóng. Hãy đếm lại các dấu ( ) [ ]."
        if "unmatched" in m:
            return "Có dấu ngoặc đóng thừa."
        if "Maybe you meant '==' or ':='" in m or "cannot assign" in m:
            return "Trong điều kiện, so sánh bằng phải dùng == (hai dấu bằng)."
        return "Câu lệnh viết chưa đúng cú pháp Python. Hãy xem kỹ dấu ngoặc, dấu hai chấm và chính tả."
    if isinstance(e, NameError):
        m = re.search(r"name '(\w+)' is not defined", msg)
        if m:
            nm = m.group(1)
            mine = [k for k in _ns.keys() if not k.startswith("_")]
            s = difflib.get_close_matches(nm, mine, n=1, cutoff=0.6) or difflib.get_close_matches(nm, list(_SDK_NAMES) + dir(builtins), n=1, cutoff=0.75)
            if s:
                return f"Máy chưa biết “{nm}” là gì. Có phải em định gõ “{s[0]}”?"
            names = sorted(globals().get("_scene_names") or [])
            if names:
                return f"Máy chưa biết “{nm}” là gì. Nhân vật trên sân khấu có tên: {', '.join(names)}. Tên biến phải gõ đúng y hệt (không dấu, phân biệt chữ hoa)."
            return f"Máy chưa biết “{nm}” là gì. Em đã tạo biến hoặc nhân vật tên này chưa?"
    if isinstance(e, ZeroDivisionError):
        return "Không thể chia cho 0."
    if isinstance(e, TypeError):
        if "can only concatenate str" in msg or "must be str, not" in msg:
            return "Đang ghép chữ với số. Hãy đổi số thành chữ bằng str(...), ví dụ \"Điểm: \" + str(diem)."
        if "unsupported operand" in msg:
            return "Phép tính đang dùng hai kiểu dữ liệu không hợp nhau (ví dụ chữ cộng số)."
        if "positional argument" in msg:
            return "Gọi hàm với số giá trị chưa đúng. " + msg
        return "Sai kiểu dữ liệu: " + msg
    if isinstance(e, AttributeError):
        return msg if "Nhân vật" in msg else "Đối tượng không có thuộc tính hoặc lệnh này: " + msg
    if isinstance(e, ValueError) and "invalid literal" in msg:
        return "Không đổi được chữ này thành số."
    if isinstance(e, IndexError):
        return "Vị trí vượt quá độ dài danh sách."
    if isinstance(e, RecursionError):
        return "Hàm gọi lại chính nó quá nhiều lần."
    if isinstance(e, ModuleNotFoundError):
        m = re.search(r"No module named '([\w.]+)'", msg)
        nm = m.group(1) if m else "này"
        if nm == "turtle":
            return "JOYCODER chưa hỗ trợ thư viện turtle. Để vẽ và làm game, em hãy dùng nhân vật trên Sân khấu."
        return f"JOYCODER chưa có thư viện “{nm}”. Em có thể dùng math, random, time, datetime, string, collections, itertools…"
    if isinstance(e, EOFError):
        return "Chương trình cần thêm dữ liệu nhập nhưng đã hết."
    if isinstance(e, KeyError):
        return f"Không có khóa {msg} trong từ điển."
    return f"{name}: {msg}"

def _error(e):
    return {"type": "error", "line": _err_line(e), "etype": type(e).__name__, "raw": f"{type(e).__name__}: {e}", "friendly": _friendly(e)}

def _result(kind):
    return {"type": kind, "ops": _jc._take_ops(), "vars": _vars(), "trace": list(_trace)}

_scene_names = set()

def _run(payload):
    global _ns, _trace, _slow, _scene_names
    p = json.loads(payload)
    _jc._reset()
    def _no_input(prompt=""):
        raise RuntimeError("input() chỉ dùng được trong chương trình Python thuần. Trong game hãy dùng sự kiện bàn phím (@on_key).")
    _ns = {"__name__": "__main__", "input": _no_input}
    _trace = []
    _slow = bool(p.get("slow"))
    named = _jc._create_sprites(p.get("scene", []))
    _scene_names = set(named)
    _ns.update(named)
    try:
        code = compile(p["code"], "<joy>", "exec")
        if _slow:
            sys.settrace(_global)
        try:
            exec(code, _ns)
        finally:
            sys.settrace(None)
    except BaseException as e:
        return json.dumps(_error(e))
    res = _result("registered")
    res["handlers"] = _jc._registry()
    return json.dumps(res)

def _events(payload):
    global _trace, _slow
    p = json.loads(payload)
    _trace = []
    _slow = bool(p.get("slow"))
    _jc._sync(p.get("state", {}))
    try:
        if _slow:
            sys.settrace(_global)
        try:
            for ev in p.get("events", []):
                _jc._dispatch(ev)
        finally:
            sys.settrace(None)
    except BaseException as e:
        return json.dumps(_error(e))
    return json.dumps(_result("done"))

class _NeedInput(BaseException):
    """Chương trình cần thêm dữ liệu từ bàn phím (không bắt được bằng except Exception)."""
    def __init__(self, prompt):
        self.prompt = prompt

class _OutputLimit(BaseException):
    pass

class _Capped:
    LIMIT = 1000000  # ký tự
    def __init__(self, real, shared=None):
        self.real = real
        self.shared = shared
        self.n = 0
    def write(self, t):
        c = self.shared or self
        c.n += len(t)
        if c.n > _Capped.LIMIT:
            _abort_with(_OutputLimit())
        return self.real.write(t)
    def flush(self):
        self.real.flush()
    def __getattr__(self, k):
        return getattr(self.real, k)

_pending = None
def _abort_tracer(frame, event, arg):
    # chương trình đã cần dữ liệu: dừng ở mọi dòng tiếp theo, kể cả khi bị "except:" bắt lại
    if _pending is not None and event in ("line", "call") and frame.f_code.co_filename == "<joy>":
        raise _pending
    return _abort_tracer

def _abort_with(exc):
    global _pending
    _pending = exc
    f = sys._getframe(1)
    while f is not None:
        f.f_trace = _abort_tracer
        f = f.f_back
    sys.settrace(_abort_tracer)
    raise exc

def _run_plain(payload):
    global _ns, _scene_names
    _scene_names = set()
    import random as _rnd
    p = json.loads(payload)
    lines = list(p.get("stdin", []))
    interactive = bool(p.get("interactive"))
    def _input(prompt=""):
        prompt = str(prompt)
        if not lines:
            if interactive:
                _abort_with(_NeedInput(prompt))
            if prompt:
                print(prompt, end="")
            raise EOFError("Hết dữ liệu nhập")
        v = lines.pop(0)
        print(prompt + v)  # hiện lại như trên màn hình dòng lệnh
        return v
    g = {"__name__": "__main__", "input": _input}
    _real_out, _real_err = sys.stdout, sys.stderr
    sys.stdout = _Capped(_real_out); sys.stderr = _Capped(_real_err, sys.stdout)
    _ns = g
    # cùng seed cho mỗi lần chạy lại để kết quả ngẫu nhiên không đổi khi em nhập tiếp
    _rnd.seed(p.get("seed", 0))
    global _pending
    _pending = None
    try:
        exec(compile(p["code"], "<joy>", "exec"), g)
        if _pending is not None:
            raise _pending
    except _OutputLimit:
        return json.dumps({"type": "error", "line": 0, "raw": "OutputLimit", "friendly": "Chương trình in ra quá nhiều nên máy đã dừng lại. Có thể vòng lặp không bao giờ kết thúc. Hãy kiểm tra điều kiện dừng của vòng lặp."})
    except _NeedInput as e:
        return json.dumps({"type": "need-input", "prompt": e.prompt})
    except SystemExit as e:
        if e.code not in (None, 0):
            print(e.code if isinstance(e.code, str) else f"(chương trình kết thúc với mã {e.code})")
        return json.dumps({"type": "plain-done"})
    except BaseException as e:
        return json.dumps(_error(e))
    finally:
        sys.settrace(None)
        _pending = None
        try:
            sys.stdout.flush()
        except BaseException:
            pass
        sys.stdout, sys.stderr = _real_out, _real_err
    return json.dumps({"type": "plain-done"})
`;

async function init() {
  py = await loadPyodide({ indexURL: '/vendor/pyodide/' });
  // ghi trực tiếp từng byte, không giữ phần chưa xuống dòng sang lần chạy sau
  py.setStdout({ write: buf => { outText += outDec.decode(buf, { stream: true }); return buf.length; } });
  py.setStderr({ write: buf => { outText += outDec.decode(buf, { stream: true }); return buf.length; } });
  const sdk = await (await fetch('/js/studio/joycoder.py')).text();
  py.FS.writeFile('/home/pyodide/joycoder.py', sdk);
  py.runPython('import sys; sys.path.insert(0, "/home/pyodide")');
  py.runPython(BRIDGE);
}

const ready = init().then(() => postMessage({ type: 'ready' })).catch(e => postMessage({ type: 'fatal', error: String(e) }));

function call(fn, payload) {
  outText = '';
  py.globals.set('_payload', JSON.stringify(payload));
  let out;
  try { out = JSON.parse(py.runPython(`${fn}(_payload)`)); }
  finally { try { py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()'); } catch (_) { /* bỏ qua */ } }
  outText += outDec.decode();
  // phần cuối không có xuống dòng (ví dụ lời nhắc của input) vẫn được giữ trong cùng lần chạy
  out.prints = outText ? outText.replace(/\n$/, '').split('\n') : [];
  out.partial = outText && !outText.endsWith('\n') ? true : false;
  outText = '';
  return out;
}

onmessage = async ev => {
  await ready;
  const m = ev.data;
  try {
    if (m.type === 'run') postMessage({ ...call('_run', m), seq: m.seq });
    else if (m.type === 'events') postMessage({ ...call('_events', m), seq: m.seq });
    else if (m.type === 'plain') postMessage({ ...call('_run_plain', m), seq: m.seq });
  } catch (e) {
    postMessage({ type: 'error', line: 0, friendly: 'Lỗi hệ thống khi chạy code: ' + String(e), raw: String(e), seq: m.seq });
  }
};
