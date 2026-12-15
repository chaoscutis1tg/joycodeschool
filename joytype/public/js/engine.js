// Typing Core – độc lập với giao diện và game (GDD 6.2, 6.3).
// Keyboard Event → Input Normalizer → IME Adapter → Target Matcher → Statistics → Game Event

export const NFC = s => String(s ?? '').normalize('NFC');
export const strip = s => NFC(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

export const FINGER = {};
['`1qaz', '2wsx', '3edc', '45rtfgvb', '67yuhjnm', '8ik,', '9ol.', "0-=p[];'/"].forEach((s, i) => [...s].forEach(c => { FINGER[c] = i; }));
FINGER.space = 8;
export const FCOL = ['#b48cff', '#5aa9ff', '#4cd07a', '#ffc53d', '#ffc53d', '#4cd07a', '#5aa9ff', '#b48cff', '#ff8fb8'];
export const FNAME = ['Ngón út trái', 'Ngón áp út trái', 'Ngón giữa trái', 'Ngón trỏ trái', 'Ngón trỏ phải', 'Ngón giữa phải', 'Ngón áp út phải', 'Ngón út phải', 'Ngón cái'];
const SHIFTED = { '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', '_': '-', '+': '=', '{': '[', '}': ']', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`' };

/** Ký tự đích → phím vật lý (bố cục US QWERTY). Chữ có dấu quy về chữ gốc. */
export function keyOf(ch) {
  if (ch == null || ch === '') return null;
  if (ch === ' ') return 'space';
  const c = strip(ch);
  if (SHIFTED[c]) return SHIFTED[c];
  const l = c.toLowerCase();
  return l in FINGER ? l : null;
}
export function needShift(ch) {
  if (!ch || ch === ' ') return false;
  const c = strip(ch);
  return !!SHIFTED[c] || c !== c.toLowerCase();
}

/** Thống kê một lượt gõ: ký tự đúng, lỗi, thời gian (có tạm dừng), lỗi theo phím. */
export class Typer {
  constructor() { this.correct = 0; this.err = 0; this.t0 = 0; this.pt = 0; this.keys = {}; this.combo = 0; this.best = 0; this.score = 0; }
  tick() { if (!this.t0) this.t0 = performance.now(); }
  elapsed() { return this.t0 ? ((this.pt || performance.now()) - this.t0) / 1000 : 0; }
  pause() { if (this.t0 && !this.pt) this.pt = performance.now(); }
  resume() { if (this.pt) { this.t0 += performance.now() - this.pt; this.pt = 0; } }
  wpm() { const m = this.elapsed() / 60; return m > 0.012 ? Math.round(this.correct / 5 / m) : 0; }
  acc() { const t = this.correct + this.err; return t ? Math.round(this.correct * 100 / t) : 100; }
  mark(ch, ok) {
    const k = keyOf(ch); if (!k) return;
    const s = this.keys[k] || (this.keys[k] = [0, 0]);
    s[ok ? 0 : 1]++;
  }
  hit(n = 1) { this.correct += n; this.combo += 1; this.best = Math.max(this.best, this.combo); this.score += 10 * n + Math.min(this.combo, 20); }
  miss() { this.err++; this.combo = 0; }
}

/** Chế độ luyện phím vật lý: so từng phím nhấn với ký tự đích. */
export function keySeq(text, ty, cb) {
  let pos = 0;
  return {
    get pos() { return pos; },
    get text() { return text; },
    press(k) {
      if (pos >= text.length) return;
      const exp = text[pos];
      ty.tick();
      if (k === exp) { ty.hit(1); ty.mark(exp, true); pos++; cb.ok && cb.ok(pos - 1); if (pos >= text.length) cb.done && cb.done(); }
      else { ty.miss(); ty.mark(exp, false); cb.err && cb.err(pos, k); }
    },
  };
}

/**
 * Chế độ gõ văn bản (có IME Telex/VNI). Chỉ chấm văn bản đã xác nhận sau composition,
 * chuẩn hóa NFC; trong lúc bộ gõ đang ghép dấu, so khớp theo chữ gốc để không báo sai oan.
 * Trả về 'done' | 'ok' | 'err'.
 */
export function wordMatcher(ty) {
  let bad = false;
  return (value, target) => {
    const v = NFC(value), t = NFC(target);
    ty.tick();
    if (v === t || (/\s$/.test(v) && v.trimEnd() === t)) {
      ty.hit(t.length + 1); [...t].forEach(c => ty.mark(c, true)); bad = false; return 'done';
    }
    const sv = strip(v), st = strip(t);
    if (st.startsWith(sv)) { bad = false; return 'ok'; }
    if (!bad) {
      bad = true; ty.miss();
      let i = 0; while (i < sv.length && sv[i] === st[i]) i++;
      ty.mark(t[i] || '', false);
    }
    return 'err';
  };
}
/** Ký tự kế tiếp cần gõ trong một từ, theo phần đã gõ. */
export const nextChar = (word, typed) => word ? (word[Math.min(word.length, strip(NFC(typed)).length)] || ' ') : null;
