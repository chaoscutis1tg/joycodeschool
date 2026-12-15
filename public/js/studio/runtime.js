// JoyRuntime: giữ vòng lặp game 60 khung/giây, vẽ canvas, phát hiện phím/va chạm/hẹn giờ,
// gửi sự kiện sang Pyodide Worker và áp dụng các thay đổi Worker trả về.
// Chạy chậm: Worker ghi lại từng dòng đã chạy (sys.settrace), runtime phát lại với tô sáng.
import { STAGE_W, STAGE_H } from './blocks.js';

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ' ': 'space', a: 'a', d: 'd', w: 'w', s: 's', A: 'a', D: 'd', W: 'w', S: 's' };
export const SPEEDS = { fast: 0, medium: 300, slow: 1000, step: -1 };
export const BACKGROUNDS = {
  night: ['#1e3a6e', '#0f1d3d'], grass: ['#7cc96b', '#3f8f3a'], sky: ['#8fd3ff', '#cdeeff'], space: ['#0b1026', '#24124a'], sand: ['#f5deb3', '#e2b77a'],
};

// ---------- Âm thanh tổng hợp (không cần file) ----------
let actx = null;
export function unlockAudio() {
  try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (_) { /* không có âm thanh */ }
}
function tone(freq, dur, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
  if (!actx) return;
  const t0 = actx.currentTime + delay;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.25) {
  if (!actx) return;
  const len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = actx.createBufferSource(), g = actx.createGain(); g.gain.value = vol;
  s.buffer = buf; s.connect(g).connect(actx.destination); s.start();
}
export function playSound(name) {
  switch (name) {
    case 'ting': tone(1320, 0.12, 'sine', 0.18); tone(1760, 0.18, 'sine', 0.12, 0, 0.06); break;
    case 'jump': tone(300, 0.18, 'square', 0.08, 500); break;
    case 'boom': noise(0.4); tone(120, 0.35, 'sawtooth', 0.12, -80); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.15, 0, i * 0.12)); break;
    case 'lose': tone(440, 0.5, 'sawtooth', 0.1, -300); break;
    default: tone(880, 0.1, 'square', 0.08);
  }
}

// ---------- Engine ----------
export class Engine {
  constructor({ canvas, onLine, onVars, onPrint, onError, onStatus, onState }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = { onLine, onVars, onPrint, onError, onStatus, onState };
    this.speed = 'fast';
    this.running = false;
    this.seq = 0;
    this.lang = 'python';
    this.win = window;            // cửa sổ đang vẽ (đổi khi tách Sân khấu ra cửa sổ riêng)
    this.homeCanvas = canvas;
    this.workers = {};
    this._loop = this._loop.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onClick = this._onClick.bind(this);
    canvas.addEventListener('mousedown', this._onClick);
    this._spawnWorker('python');
    this.ready = this.workers.python.ready;
    this._renderIdle();
  }

  // ---- Worker: python (Pyodide) và cpp (WASM do máy chủ biên dịch) ----
  _spawnWorker(lang) {
    const url = lang === 'cpp' ? '/js/studio/cpp-worker.js' : '/js/studio/py-worker.js';
    const W = { w: new Worker(url), pending: new Map(), readyFlag: false };
    W.ready = new Promise((resolve, reject) => { W.resolve = resolve; W.reject = reject; });
    W.ready.catch(() => {});
    W.w.onmessage = ev => {
      const m = ev.data;
      if (m.type === 'ready') { W.readyFlag = true; W.resolve(); return; }
      if (m.type === 'fatal') { W.reject(new Error(m.error)); this.cb.onStatus && this.cb.onStatus('Không tải được trình chạy: ' + m.error); return; }
      const p = W.pending.get(m.seq);
      if (p) { W.pending.delete(m.seq); clearTimeout(p.timer); p.resolve(m); }
    };
    this.workers[lang] = W;
    if (lang === 'python') this.ready = W.ready;
    return W;
  }
  _w(lang) { return this.workers[lang] || this._spawnWorker(lang); }
  get workerReady() { const W = this.workers[this.lang]; return !!(W && W.readyFlag); }

  _restartWorker(lang = this.lang) {
    const W = this.workers[lang];
    if (W) {
      try { W.w.terminate(); } catch (_) { /* bỏ qua */ }
      for (const p of W.pending.values()) { clearTimeout(p.timer); p.resolve({ type: 'aborted' }); }
    }
    this._spawnWorker(lang);
  }

  _send(msg, timeoutMs, lang = this.lang) {
    const W = this._w(lang);
    const seq = ++this.seq;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        W.pending.delete(seq);
        this._restartWorker(lang);
        resolve({ type: 'error', line: 0, friendly: 'Chương trình chạy quá lâu, có thể có vòng lặp vô hạn (ví dụ “lặp khi” mà điều kiện luôn đúng). Máy đã dừng chương trình.', raw: 'Timeout' });
      }, timeoutMs);
      W.pending.set(seq, { resolve, timer });
      W.w.postMessage({ ...msg, seq });
    });
  }

  // Chạy Python thuần (bài không có game, hoặc bộ kiểm tra kết quả in ra)
  async runPlain(code, stdin = [], opts = {}) {
    const lang = opts.lang || 'python';
    try { await this._w(lang).ready; } catch (e) { return { type: 'error', friendly: 'Không tải được trình chạy.', raw: String(e) }; }
    return this._send({ type: 'plain', code, stdin, wasmUrl: opts.wasmUrl, interactive: !!opts.interactive, seed: opts.seed, eof: !!opts.eof }, lang === 'cpp' ? 8000 : 5000, lang);
  }

  // ---- Chạy game ----
  async start(code, scene, opts = {}) {
    this.stop(true);
    unlockAudio();
    this.lang = opts.lang || 'python';
    this.wasmUrl = opts.wasmUrl || null;
    this.cb.onStatus && this.cb.onStatus(this.lang === 'cpp' ? 'Đang khởi động chương trình C++…' : 'Đang khởi động Python…');
    const W = this._w(this.lang);
    if (!W.readyFlag) {
      // Lần đầu tải Python (khoảng 12 MB) có thể mất vài giây: hiện thông báo trên sân khấu thay vì để trống
      const t0 = performance.now();
      const tick = setInterval(() => {
        const sec = Math.round((performance.now() - t0) / 1000);
        this._message(sec > 40 ? `Mạng đang chậm… (${sec} giây)` : `Đang tải ${this.lang === 'cpp' ? 'chương trình' : 'Python'}… ${sec}s`);
      }, 500);
      this._message(`Đang tải ${this.lang === 'cpp' ? 'chương trình' : 'Python'}…`);
      try { await W.ready; } catch (e) { clearInterval(tick); this._message('Không tải được trình chạy. Hãy tải lại trang.'); return; } finally { clearInterval(tick); }
    }
    this.scene = scene;
    this.sprites = new Map();
    this.order = [];
    for (const s of scene.sprites || []) this._addSprite({ ...s, id: s.name });
    this.score = 0; this.lives = 3; this.hudLives = /lives?|mạng/.test(code);
    this.ended = null; this.keys = new Set(); this.queue = []; this.overlaps = new Set();
    this.busy = true; this.replaying = false; this.running = true; this.t = 0;
    this.code = code;
    this._listenKeys(true);
    this.cb.onState && this.cb.onState('running');
    const slow = this.speed !== 'fast' && this.lang === 'python';
    const r = await this._send({ type: 'run', code, scene: this._snapshotList(), slow, wasmUrl: this.wasmUrl }, 6000);
    if (!this.running) return;
    if (r.type === 'error' || r.type === 'aborted') return this._fail(r);
    this.handlers = r.handlers;
    this.timers = { every: r.handlers.every.map(s => ({ sec: s, acc: 0 })), after: r.handlers.after.map(s => ({ sec: s, fired: false })) };
    this.cb.onStatus && this.cb.onStatus('Đang chạy');
    await this._applyResult(r);
    // Chạy "khi bắt đầu" TRƯỚC khung hình đầu tiên, để ẩn/đặt nhân vật xong rồi mới xét va chạm
    if (this.handlers.start) {
      this._render();
      const r2 = await this._send({ type: 'events', events: [{ t: 'start' }], state: this._state(), slow }, slow ? 8000 : 3000);
      if (!this.running) return;
      if (r2.type === 'error' || r2.type === 'aborted') return this._fail(r2);
      await this._applyResult(r2);
    }
    this.busy = false;
    this.last = performance.now();
    this.raf = this.win.requestAnimationFrame(this._loop);
  }

  _listenKeys(on) {
    const wins = new Set([window, this.win]);
    for (const w of wins) {
      try {
        if (on) { w.addEventListener('keydown', this._onKeyDown); w.addEventListener('keyup', this._onKeyUp); }
        else { w.removeEventListener('keydown', this._onKeyDown); w.removeEventListener('keyup', this._onKeyUp); }
      } catch (_) { /* cửa sổ đã đóng */ }
    }
  }

  // Đổi nơi vẽ: canvas trong trang hoặc canvas ở cửa sổ Sân khấu tách riêng
  setOutput(canvas, win) {
    const running = this.running;
    if (running) { try { this.win.cancelAnimationFrame(this.raf); } catch (_) { /* bỏ qua */ } this._listenKeys(false); }
    this.canvas.removeEventListener('mousedown', this._onClick);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.win = win || window;
    canvas.addEventListener('mousedown', this._onClick);
    if (running) { this._listenKeys(true); this.last = performance.now(); this.raf = this.win.requestAnimationFrame(this._loop); }
    else this._render ? (this.sprites ? this._render() : this._renderIdle(this.scene)) : null;
  }

  stop(silent) {
    const wasBusy = this.busy && this.running;
    this.running = false;
    try { this.win.cancelAnimationFrame(this.raf); } catch (_) { /* bỏ qua */ }
    this._listenKeys(false);
    if (this._stepResolve) { this._stepResolve(); this._stepResolve = null; }
    if (wasBusy && this.workerReady) this._restartWorker(this.lang); // ngắt vòng lặp vô hạn
    this.cb.onLine && this.cb.onLine(null);
    if (!silent) { this.cb.onStatus && this.cb.onStatus('Đã dừng'); this.cb.onState && this.cb.onState('stopped'); }
  }

  setSpeed(s) { this.speed = s; }
  next() { if (this._stepResolve) { const r = this._stepResolve; this._stepResolve = null; r(); } }

  _fail(r) {
    this.running = false;
    try { this.win.cancelAnimationFrame(this.raf); } catch (_) { /* bỏ qua */ }
    this._listenKeys(false);
    if (r.prints && r.prints.length) this.cb.onPrint && this.cb.onPrint(r.prints);
    if (r.type !== 'aborted') this.cb.onError && this.cb.onError(r);
    this.cb.onState && this.cb.onState('error');
    this._render();
  }

  // ---- Sprites ----
  _addSprite(s) {
    const sp = {
      id: s.id, name: s.name, label: s.label || s.name, x: +s.x || STAGE_W / 2, y: +s.y || STAGE_H / 2,
      size: s.size ?? 100, angle: s.angle || 0, costume: s.costume || s.emoji || '⭐', visible: s.visible !== false,
      vx: s.vx || 0, vy: s.vy || 0, bounce: !!s.bounce, keep_inside: !!s.keep_inside, say: null,
    };
    this.sprites.set(sp.id, sp);
    this.order.push(sp.id);
    return sp;
  }
  _wh(sp) { return 48 * sp.size / 100; }
  _snapshotList() {
    return this.order.map(id => this.sprites.get(id)).map(sp => ({ ...this._snap(sp), id: sp.id, name: sp.name }));
  }
  _snap(sp) {
    const w = this._wh(sp);
    return { name: sp.name, x: sp.x, y: sp.y, vx: sp.vx, vy: sp.vy, size: sp.size, angle: sp.angle, costume: sp.costume, visible: sp.visible, bounce: sp.bounce, keep_inside: sp.keep_inside, w, h: w };
  }
  _state() {
    const sprites = {};
    for (const id of this.order) sprites[id] = this._snap(this.sprites.get(id));
    return { sprites, score: this.score, lives: this.lives, keys: [...this.keys] };
  }

  _applyOp(op) {
    const [kind] = op;
    if (kind === 'set') {
      const sp = this.sprites.get(op[1]);
      if (sp) sp[op[2]] = op[3];
    } else if (kind === 'clone') {
      const src = this.sprites.get(op[1]);
      if (src && this.order.length < 400) {
        const c = this._addSprite({ ...src, id: op[2], x: op[3], y: op[4], visible: true });
        c.say = null;
      }
    } else if (kind === 'delete') {
      const id = op[1];
      if (String(id).includes('#')) { this.sprites.delete(id); this.order = this.order.filter(x => x !== id); }
      else { const sp = this.sprites.get(id); if (sp) sp.visible = false; }
    } else if (kind === 'say') {
      const sp = this.sprites.get(op[1]);
      if (sp) sp.say = { text: op[2], until: performance.now() + (op[3] || 2) * 1000 };
    } else if (kind === 'score') this.score = op[1];
    else if (kind === 'lives') { this.lives = op[1]; this.hudLives = true; }
    else if (kind === 'sound') playSound(op[1]);
    else if (kind === 'end') {
      if (!this.ended) {
        this.ended = op[1];
        playSound(op[1] === 'win' ? 'win' : 'lose');
        this.cb.onStatus && this.cb.onStatus(op[1] === 'win' ? 'Chiến thắng!' : 'Kết thúc game');
      }
    }
  }

  async _applyResult(r) {
    if (r.prints && r.prints.length) this.cb.onPrint && this.cb.onPrint(r.prints);
    const ops = r.ops || [];
    const trace = r.trace || [];
    const delay = SPEEDS[this.speed];
    if (this.speed !== 'fast' && trace.length) {
      this.replaying = true;
      let applied = 0;
      for (const step of trace) {
        if (!this.running) return;
        while (applied < step.op && applied < ops.length) this._applyOp(ops[applied++]);
        this.cb.onLine && this.cb.onLine(step.line);
        this.cb.onVars && this.cb.onVars(step.vars);
        this._render();
        if (delay < 0) await new Promise(res => { this._stepResolve = res; this.cb.onState && this.cb.onState('step-wait'); });
        else await new Promise(res => setTimeout(res, delay));
      }
      while (applied < ops.length) this._applyOp(ops[applied++]);
      this.cb.onLine && this.cb.onLine(null);
      this.replaying = false;
      this.cb.onState && this.cb.onState('running');
      this.last = performance.now();
    } else {
      for (const op of ops) this._applyOp(op);
    }
    this.cb.onVars && this.cb.onVars(r.vars || {});
  }

  // ---- Vòng lặp ----
  _loop(now) {
    if (!this.running) return;
    try { this.raf = this.win.requestAnimationFrame(this._loop); } catch (_) { this.raf = requestAnimationFrame(this._loop); }
    if (this.replaying) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.ended) this._simulate(dt);
    this._render();
    if (!this.busy && !this.ended && (this.queue.length || (this.handlers && this.handlers.frame))) this._flush();
  }

  _simulate(dt) {
    const k = dt * 60;
    for (const id of this.order) {
      const sp = this.sprites.get(id);
      if (!sp || !sp.visible) continue;
      if (sp.vx || sp.vy) { sp.x += sp.vx * k; sp.y += sp.vy * k; }
      const h = this._wh(sp) / 2;
      if (sp.bounce) {
        if (sp.x < h) { sp.x = h; sp.vx = Math.abs(sp.vx); }
        if (sp.x > STAGE_W - h) { sp.x = STAGE_W - h; sp.vx = -Math.abs(sp.vx); }
        if (sp.y < h) { sp.y = h; sp.vy = Math.abs(sp.vy); }
        if (sp.y > STAGE_H - h) { sp.y = STAGE_H - h; sp.vy = -Math.abs(sp.vy); }
      }
      if (sp.keep_inside) {
        sp.x = Math.max(h, Math.min(STAGE_W - h, sp.x));
        sp.y = Math.max(h, Math.min(STAGE_H - h, sp.y));
      }
      // bản sao bay quá xa thì tự xóa để không đầy bộ nhớ
      if (String(id).includes('#') && (sp.x < -200 || sp.x > STAGE_W + 200 || sp.y < -200 || sp.y > STAGE_H + 200)) {
        this.sprites.delete(id); this.order = this.order.filter(x => x !== id);
      }
    }
    if (!this.handlers) return;
    this.t += dt;
    this.timers.every.forEach((tm, i) => {
      tm.acc += dt;
      if (tm.acc >= tm.sec) { tm.acc -= tm.sec; this.queue.push({ t: 'every', i }); }
    });
    this.timers.after.forEach((tm, i) => { if (!tm.fired && this.t >= tm.sec) { tm.fired = true; this.queue.push({ t: 'after', i }); } });
    if (this.handlers.collides.length) {
      const now = new Set();
      this.handlers.collides.forEach(([an, bn], i) => {
        const as = this.order.map(id => this.sprites.get(id)).filter(s => s && s.visible && s.name === an);
        const bs = this.order.map(id => this.sprites.get(id)).filter(s => s && s.visible && s.name === bn);
        for (const a of as) for (const b of bs) {
          if (a === b) continue;
          const wa = this._wh(a), wb = this._wh(b);
          if (Math.abs(a.x - b.x) * 2 < (wa + wb) * 0.8 && Math.abs(a.y - b.y) * 2 < (wa + wb) * 0.8) {
            const key = `${i}|${a.id}|${b.id}`;
            now.add(key);
            if (!this.overlaps.has(key)) this.queue.push({ t: 'collide', i, a: a.id, b: b.id });
          }
        }
      });
      this.overlaps = now;
    }
  }

  async _flush() {
    const events = this.queue.splice(0, 50);
    if (this.handlers.frame) events.push({ t: 'frame' });
    this.busy = true;
    const slow = this.speed !== 'fast' && this.lang === 'python';
    const r = await this._send({ type: 'events', events, state: this._state(), slow }, slow ? 8000 : 3000);
    if (!this.running) return;
    if (r.type === 'error' || r.type === 'aborted') return this._fail(r);
    await this._applyResult(r);
    this.busy = false;
  }

  // ---- Bàn phím, chuột ----
  _ignoreTarget(e) {
    const t = e.target;
    return t && t.closest && t.closest('.CodeMirror, input, textarea, select, [contenteditable="true"]');
  }
  _onKeyDown(e) {
    const key = KEYMAP[e.key];
    if (!key || this._ignoreTarget(e) || !this.running) return;
    if (['left', 'right', 'up', 'down', 'space'].includes(key)) e.preventDefault();
    this.keys.add(key);
    if (this.handlers && this.handlers.keys.includes(key) && !this.ended) this.queue.push({ t: 'key', key });
  }
  _onKeyUp(e) { const key = KEYMAP[e.key]; if (key) this.keys.delete(key); }
  _onClick(e) {
    if (!this.running || !this.handlers || this.ended) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * STAGE_W / rect.width, y = (e.clientY - rect.top) * STAGE_H / rect.height;
    for (let i = this.order.length - 1; i >= 0; i--) {
      const sp = this.sprites.get(this.order[i]);
      if (!sp || !sp.visible) continue;
      const h = this._wh(sp) / 2;
      if (Math.abs(x - sp.x) <= h && Math.abs(y - sp.y) <= h) {
        this.handlers.clicks.forEach((n, idx) => { if (n === sp.name) this.queue.push({ t: 'click', i: idx, id: sp.id }); });
        break;
      }
    }
  }

  // ---- Vẽ ----
  _bg() {
    const [a, b] = BACKGROUNDS[(this.scene && this.scene.bg) || 'night'] || BACKGROUNDS.night;
    const g = this.ctx.createLinearGradient(0, 0, 0, STAGE_H);
    g.addColorStop(0, a); g.addColorStop(1, b);
    return g;
  }
  _renderIdle(scene) {
    const c = this.ctx;
    c.setTransform(this.canvas.width / STAGE_W, 0, 0, this.canvas.height / STAGE_H, 0, 0);
    this.scene = scene || this.scene || { bg: 'night' };
    c.fillStyle = this._bg(); c.fillRect(0, 0, STAGE_W, STAGE_H);
    if (scene) {
      for (const s of scene.sprites || []) this._drawSprite({ ...s, costume: s.emoji, angle: 0, visible: true, size: s.size ?? 100 });
    }
  }
  preview(scene) { if (!this.running) this._renderIdle(scene); }
  _message(text) {
    const c = this.ctx;
    this._renderIdle(this.scene);
    c.fillStyle = 'rgba(10,15,35,.6)'; c.fillRect(0, STAGE_H / 2 - 28, STAGE_W, 56);
    c.fillStyle = '#fff'; c.font = '600 18px Inter, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, STAGE_W / 2, STAGE_H / 2);
  }

  _drawSprite(sp) {
    const c = this.ctx, w = this._wh(sp);
    c.save();
    c.translate(sp.x, sp.y);
    if (sp.angle) c.rotate(sp.angle * Math.PI / 180);
    c.font = `${Math.round(w)}px ${EMOJI_FONT}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(sp.costume, 0, w * 0.05);
    c.restore();
  }

  _render() {
    const c = this.ctx;
    c.setTransform(this.canvas.width / STAGE_W, 0, 0, this.canvas.height / STAGE_H, 0, 0);
    c.fillStyle = this._bg(); c.fillRect(0, 0, STAGE_W, STAGE_H);
    const now = performance.now();
    for (const id of this.order) {
      const sp = this.sprites.get(id);
      if (!sp || !sp.visible) continue;
      this._drawSprite(sp);
    }
    for (const id of this.order) {
      const sp = this.sprites.get(id);
      if (!sp || !sp.visible || !sp.say) continue;
      if (sp.say.until < now) { sp.say = null; continue; }
      const w = this._wh(sp);
      c.font = '600 14px Inter, Arial, sans-serif';
      const tw = Math.min(220, c.measureText(sp.say.text).width + 16);
      const bx = Math.max(4, Math.min(STAGE_W - tw - 4, sp.x - tw / 2)), by = Math.max(4, sp.y - w / 2 - 34);
      c.fillStyle = '#fff'; c.strokeStyle = '#334155'; c.lineWidth = 1.5;
      c.beginPath(); c.roundRect(bx, by, tw, 26, 8); c.fill(); c.stroke();
      c.fillStyle = '#0f172a'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(sp.say.text, bx + 8, by + 13, tw - 16);
    }
    // HUD
    c.font = '700 16px Inter, Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(6, 6, this.hudLives ? 170 : 100, 26);
    c.fillStyle = '#fff';
    c.fillText(`Điểm: ${this.score}` + (this.hudLives ? `  ${'♥'.repeat(Math.max(0, Math.min(this.lives, 10)))}` : ''), 12, 11);
    if (this.ended) {
      c.fillStyle = 'rgba(10,15,35,.72)'; c.fillRect(0, 0, STAGE_W, STAGE_H);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `64px ${EMOJI_FONT}`; c.fillText(this.ended === 'win' ? '🏆' : '💥', STAGE_W / 2, STAGE_H / 2 - 50);
      c.font = '800 30px Inter, Arial, sans-serif'; c.fillStyle = this.ended === 'win' ? '#fde047' : '#fca5a5';
      c.fillText(this.ended === 'win' ? 'CHIẾN THẮNG!' : 'KẾT THÚC', STAGE_W / 2, STAGE_H / 2 + 10);
      c.font = '600 18px Inter, Arial, sans-serif'; c.fillStyle = '#fff';
      c.fillText(`Điểm: ${this.score}`, STAGE_W / 2, STAGE_H / 2 + 46);
    }
  }
}
