// Joy Studio: khối lệnh ↔ code Python đồng bộ, thang 4 bậc, trình dựng nhân vật, cửa sổ Sân khấu nổi.
// Dùng chung cho Sân chơi code và mặt Code của Màn hình Học.
/* global Blockly, CodeMirror */
import { defineBlocks, generatePython, buildToolbox, setSceneGetter, SPRITE_EMOJIS, STAGE_W, STAGE_H } from './blocks.js';
import { Engine, SPEEDS, BACKGROUNDS } from './runtime.js';
import { generateCpp } from './blocks-cpp.js';
import { createMentor } from './mentor.js';
import { esc, api } from '../common.js';

const LEVELS = [
  { n: 1, label: '① Khối lệnh' }, { n: 2, label: '② Khối + Code' }, { n: 3, label: '③ Code có trợ lực' }, { n: 4, label: '④ Code tự do' },
];
const EMOJI_NAMES = {
  '🐱': ['cat', 'Mèo'], '🐶': ['dog', 'Chó'], '🐰': ['rabbit', 'Thỏ'], '🐸': ['frog', 'Ếch'], '🐵': ['monkey', 'Khỉ'], '🐧': ['penguin', 'Chim cánh cụt'],
  '🦊': ['fox', 'Cáo'], '🐼': ['panda', 'Gấu trúc'], '🤖': ['robot', 'Robot'], '🚀': ['rocket', 'Tên lửa'], '🛸': ['ufo', 'Đĩa bay'], '✈️': ['plane', 'Máy bay'],
  '🚗': ['car', 'Ô tô'], '⚽': ['ball', 'Bóng'], '🏀': ['basketball', 'Bóng rổ'], '🪙': ['coin', 'Xu'], '⭐': ['star', 'Ngôi sao'], '💎': ['gem', 'Kim cương'],
  '🍎': ['apple', 'Táo'], '🍌': ['banana', 'Chuối'], '🍉': ['melon', 'Dưa hấu'], '🎁': ['gift', 'Quà'], '❤️': ['heart', 'Trái tim'], '🌟': ['glow', 'Sao sáng'],
  '🪨': ['stone', 'Đá'], '☄️': ['rock', 'Thiên thạch'], '👾': ['alien', 'Quái vật'], '👻': ['ghost', 'Ma'], '🧱': ['wall', 'Tường'], '🌳': ['tree', 'Cây'],
  '🏁': ['flag', 'Cờ đích'], '🔥': ['fire', 'Lửa'], '💣': ['bomb', 'Bom'], '🐟': ['fish', 'Cá'], '🦋': ['butterfly', 'Bướm'], '🐝': ['bee', 'Ong'],
};

export function emptyProject() {
  return { version: 1, level: 2, scene: { bg: 'night', sprites: [{ name: 'cat', label: 'Mèo', emoji: '🐱', x: 240, y: 180, size: 100 }] }, workspace: null, codeOverride: null };
}

export function createStudio(root, options = {}) {
  defineBlocks();
  const opt = { showRun: true, levelLocked: false, maxLevel: 4, loggedIn: false, mentorContext: () => ({}), ...options };
  let project = normalize(opt.project || emptyProject());
  let gen = { code: '', lineToBlock: [], blockToLines: {} };      // Python sinh từ khối
  let genCpp = { code: '', lineToBlock: [], blockToLines: {}, unsupported: [] }; // C++ sinh từ khối
  let view = 'python';  // tab đang xem: python | cpp | compare
  let lastError = null;
  let suppress = false;
  let markHl = [], markRun = null;
  const listeners = { change: [], run: [], error: [] };

  root.innerHTML = `
  <div class="studio">
    <div class="st-toolbar">
      <div class="seg st-levels">${LEVELS.map(l => `<button data-level="${l.n}">${l.label}</button>`).join('')}</div>
      <label class="st-chk"><input type="checkbox" class="st-comments" checked> Chú thích tiếng Việt</label>
      <button class="btn ghost st-scene-btn">🎨 Nhân vật</button>
      <button class="btn ghost st-mentor-btn">🤖 Mentor</button>
      <span class="st-spacer"></span>
      <span class="st-save muted"></span>
      ${opt.showRun ? '<button class="btn run st-run">▶ Chạy</button>' : ''}
    </div>
    <div class="st-banner" hidden></div>
    <div class="st-body">
      <div class="st-blocks"><div class="st-blockly"></div></div>
      <div class="st-code">
        <div class="st-code-head"><button class="tab" data-view="python">Python</button><button class="tab" data-view="cpp">C++</button><button class="tab" data-view="compare">So sánh</button><span class="st-code-note muted"></span></div>
        <div class="st-cm"></div>
        <div class="st-compare" hidden><div class="cmp-col"><div class="cmp-h">Python</div><div class="cmp-py"></div></div><div class="cmp-col"><div class="cmp-h">C++</div><div class="cmp-cpp"></div></div></div>
        <div class="st-stdin" hidden><label>Dữ liệu nhập sẵn – không bắt buộc. Để trống thì khi chạy, chương trình sẽ hỏi em trực tiếp ở khung Kết quả.</label><textarea rows="3"></textarea></div>
      </div>
      <aside class="st-scene" hidden></aside>
      <aside class="st-mentor" hidden></aside>
    </div>
    <div class="st-output"><b>Kết quả:</b> <span class="st-status">Sẵn sàng</span><div class="st-log"></div></div>
  </div>`;
  const $ = s => root.querySelector(s);
  const el = {
    studio: $('.studio'), levels: $('.st-levels'), comments: $('.st-comments'), sceneBtn: $('.st-scene-btn'), save: $('.st-save'),
    run: $('.st-run'), banner: $('.st-banner'), body: $('.st-body'), blocks: $('.st-blocks'), blockly: $('.st-blockly'), code: $('.st-code'),
    cm: $('.st-cm'), note: $('.st-code-note'), stdin: $('.st-stdin'), scene: $('.st-scene'), status: $('.st-status'), log: $('.st-log'),
    tabs: $('.st-code-head'), compare: $('.st-compare'), mentor: $('.st-mentor'), mentorBtn: $('.st-mentor-btn'),
  };
  if (opt.codeOnly) el.studio.classList.add('code-only');

  // ---------- Blockly ----------
  setSceneGetter(() => project.scene);
  const workspace = Blockly.inject(el.blockly, {
    toolbox: buildToolbox(project.toolbox),
    renderer: 'zelos', media: '/vendor/blockly/media/',
    grid: { spacing: 24, length: 2, colour: '#e6eaf2', snap: true },
    zoom: { controls: true, wheel: true, startScale: 0.8, maxScale: 2, minScale: 0.4 },
    trashcan: true, move: { scrollbars: true, drag: true, wheel: false }, sounds: false,
  });
  workspace.addChangeListener(e => {
    if (suppress) return;
    if (e.type === Blockly.Events.SELECTED) { highlightLinesForBlock(e.newElementId); return; }
    if (e.isUiEvent) return;
    if (project.mode === 'python' || project.mode === 'cpp') return;
    scheduleRegen();
  });

  // ---------- CodeMirror ----------
  const cm = CodeMirror(el.cm, {
    value: '', mode: 'python', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, readOnly: true,
    extraKeys: { Tab: c => c.replaceSelection('    ') }, styleActiveLine: true,
  });
  const ovKey = () => (view === 'cpp' ? 'cppOverride' : 'codeOverride');
  const curGen = () => (view === 'cpp' ? genCpp : gen);
  const isPlain = () => project.mode === 'python' || project.mode === 'cpp';
  const hasOverride = () => project[ovKey()] != null;
  cm.on('change', (_c, ch) => {
    if (suppress || ch.origin === 'setValue') return;
    if (isPlain()) { project.code = cm.getValue(); emitChange(); return; }
    if (view === 'compare') return;
    const k = ovKey();
    if (project[k] == null) { project[k] = cm.getValue(); applyLevel(); }
    else project[k] = cm.getValue();
    emitChange();
  });
  cm.on('cursorActivity', () => {
    if (hasOverride() || isPlain()) return;
    const ln = cm.getCursor().line + 1;
    const id = curGen().lineToBlock[ln];
    if (id) { suppress = true; workspace.highlightBlock(id); suppress = false; }
  });

  function highlightLinesForBlock(id) {
    markHl.forEach(l => cm.removeLineClass(l, 'background', 'cm-link-hl'));
    markHl = [];
    if (!id || hasOverride() || isPlain()) return;
    const lines = curGen().blockToLines[id] || [];
    for (const ln of lines) markHl.push(cm.addLineClass(ln - 1, 'background', 'cm-link-hl'));
    if (lines.length) cm.scrollIntoView({ line: lines[0] - 1, ch: 0 }, 60);
  }

  // ---------- Sinh code ----------
  let regenTimer = null;
  function scheduleRegen() { clearTimeout(regenTimer); regenTimer = setTimeout(() => { regen(); emitChange(); }, 120); }
  function regen() {
    if (isPlain()) return;
    gen = generatePython(workspace, { comments: el.comments.checked });
    try { genCpp = generateCpp(workspace, project.scene, { comments: el.comments.checked }); } catch (e) { console.warn(e); genCpp = { code: '// Không sinh được C++: ' + e.message, lineToBlock: [], blockToLines: {}, unsupported: [] }; }
    project.workspace = Blockly.serialization.workspaces.save(workspace);
    showCode();
  }
  function showCode() {
    if (view === 'compare') { renderCompare(); return; }
    if (isPlain()) return;
    const k = ovKey();
    setCM(project[k] != null ? project[k] : curGen().code);
  }
  let cmpPy = null, cmpCpp = null;
  function renderCompare() {
    const mk = (host, mode) => CodeMirror(host, { value: '', mode, lineNumbers: true, readOnly: 'nocursor' });
    if (!cmpPy) { cmpPy = mk(el.compare.querySelector('.cmp-py'), 'python'); cmpCpp = mk(el.compare.querySelector('.cmp-cpp'), 'text/x-c++src'); }
    cmpPy.setValue(project.codeOverride != null ? project.codeOverride : gen.code);
    cmpCpp.setValue(project.cppOverride != null ? project.cppOverride : genCpp.code);
    setTimeout(() => { cmpPy.refresh(); cmpCpp.refresh(); }, 0);
  }
  function setView(v) {
    view = v;
    if (project.mode !== 'cpp' && project.mode !== 'python') project.lang = v === 'cpp' ? 'cpp' : (v === 'python' ? 'python' : project.lang || 'python');
    el.tabs.querySelectorAll('[data-view]').forEach(t => t.classList.toggle('active', t.dataset.view === v));
    el.cm.hidden = v === 'compare';
    el.compare.hidden = v !== 'compare';
    cm.setOption('mode', v === 'cpp' || project.mode === 'cpp' ? 'text/x-c++src' : 'python');
    showCode();
    applyLevel();
    emitChange();
  }
  el.tabs.addEventListener('click', e => { const t = e.target.closest('[data-view]'); if (t && !t.disabled) setView(t.dataset.view); });
  function setCM(code) {
    suppress = true;
    const sc = cm.getScrollInfo();
    cm.setValue(code);
    cm.scrollTo(sc.left, sc.top);
    suppress = false;
  }
  // lang: 'python' | 'cpp'; mặc định theo chế độ dự án (bài kiểm tra dùng Python trừ dự án C++ thuần)
  function effectiveCode(lang) {
    if (isPlain()) return project.code || '';
    lang = lang || 'python';
    if (lang === 'cpp') return project.cppOverride != null ? project.cppOverride : genCpp.code;
    return project.codeOverride != null ? project.codeOverride : gen.code;
  }
  const runLang = () => (project.mode === 'cpp' ? 'cpp' : project.mode === 'python' ? 'python' : (view === 'cpp' ? 'cpp' : 'python'));

  // ---------- Bậc thang ----------
  function applyLevel() {
    const lv = isPlain() ? 4 : project.level;
    el.levels.querySelectorAll('button').forEach(b => {
      const n = +b.dataset.level;
      b.classList.toggle('active', n === lv);
      b.disabled = isPlain() ? n !== 4 : (opt.levelLocked && n > opt.maxLevel);
    });
    el.studio.dataset.level = lv;
    el.studio.classList.toggle('python-mode', isPlain());
    el.blocks.hidden = lv === 4;
    el.code.hidden = false;
    el.sceneBtn.hidden = isPlain();
    el.stdin.hidden = !isPlain();
    el.comments.parentElement.hidden = isPlain() || lv >= 3;
    el.tabs.querySelectorAll('[data-view]').forEach(t => {
      t.hidden = isPlain() ? t.dataset.view !== project.mode : false;
      if (isPlain()) t.classList.toggle('active', t.dataset.view === project.mode);
    });
    const editable = lv >= 3 && view !== 'compare';
    cm.setOption('readOnly', editable ? false : 'nocursor');
    el.blocks.classList.toggle('locked', hasOverride() && lv === 3);
    if (lv === 1) el.code.classList.add('collapsed'); else el.code.classList.remove('collapsed');
    const unsup = view === 'cpp' && genCpp.unsupported && genCpp.unsupported.length ? ` · ⚠️ ${genCpp.unsupported.length} khối chưa có ở C++` : '';
    el.note.textContent = (view === 'compare' ? 'Cùng một chương trình viết bằng Python và C++' : lv <= 2 ? 'Code sinh tự động · chỉ đọc · bấm khối hoặc dòng để thấy chỗ tương ứng' : (isPlain() ? (project.mode === 'cpp' ? 'C++ thuần · cin/cout' : 'Python thuần') : 'Em có thể sửa code trực tiếp')) + unsup;
    if (hasOverride() && !isPlain() && view !== 'compare') {
      el.banner.hidden = false;
      el.banner.innerHTML = `✏️ Code ${view === 'cpp' ? 'C++' : 'Python'} đã được sửa tay – khối đang hiển thị phiên bản trước khi sửa. <button class="btn small st-back">Quay về bản khối</button>`;
      el.banner.querySelector('.st-back').onclick = () => {
        if (!confirm('Bỏ các chỗ đã sửa trong code và dùng lại code sinh từ khối?')) return;
        project[ovKey()] = null; regen(); applyLevel(); emitChange();
      };
    } else el.banner.hidden = true;
    setTimeout(() => Blockly.svgResize(workspace), 0);
  }
  el.levels.addEventListener('click', e => {
    const b = e.target.closest('button[data-level]');
    if (!b || b.disabled) return;
    project.level = +b.dataset.level;
    if (project.level <= 2 && (project.codeOverride != null || project.cppOverride != null)) {
      if (!confirm('Ở bậc ① ② code được sinh từ khối. Bỏ các chỗ đã sửa tay trong code?')) { project.level = 3; applyLevel(); return; }
      project.codeOverride = null; project.cppOverride = null; regen();
    }
    applyLevel(); emitChange();
  });
  el.comments.addEventListener('change', () => { regen(); });

  // ---------- Trình dựng nhân vật (tab Thiết kế cơ bản) ----------
  el.sceneBtn.addEventListener('click', () => { el.scene.hidden = !el.scene.hidden; el.sceneBtn.classList.toggle('active', !el.scene.hidden); if (!el.scene.hidden) { el.mentor.hidden = true; el.mentorBtn.classList.remove('active'); } renderScene(); setTimeout(() => Blockly.svgResize(workspace), 0); });
  function renderScene() {
    if (el.scene.hidden) return;
    const s = project.scene;
    el.scene.innerHTML = `
      <div class="sc-head"><b>Nhân vật & sân khấu</b><button class="btn small ghost sc-close">✕</button></div>
      <canvas class="sc-canvas" width="${STAGE_W}" height="${STAGE_H}"></canvas>
      <div class="muted small">Kéo nhân vật trên hình để đặt vị trí ban đầu.</div>
      <label class="sc-row">Phông nền <select class="sc-bg">${Object.keys(BACKGROUNDS).map(k => `<option value="${k}" ${s.bg === k ? 'selected' : ''}>${{ night: 'Đêm xanh', grass: 'Bãi cỏ', sky: 'Bầu trời', space: 'Vũ trụ', sand: 'Sa mạc' }[k]}</option>`).join('')}</select></label>
      <div class="sc-list">${s.sprites.map((sp, i) => `
        <div class="sc-item" data-i="${i}">
          <button class="sc-emoji" title="Đổi hình">${sp.emoji}</button>
          <div class="sc-fields">
            <input class="sc-label" value="${esc(sp.label || '')}" placeholder="Tên hiển thị" title="Tên tiếng Việt hiện trên khối">
            <input class="sc-name" value="${esc(sp.name)}" placeholder="tên_trong_code" title="Tên dùng trong code: chữ thường không dấu, số, dấu _">
            <span class="small muted">x ${Math.round(sp.x)} · y ${Math.round(sp.y)}</span>
            <label class="small">Cỡ <input class="sc-size" type="number" min="20" max="400" value="${sp.size ?? 100}">%</label>
          </div>
          <button class="btn small ghost sc-del" title="Xóa nhân vật">🗑</button>
        </div>`).join('')}</div>
      <div class="sc-add"><b class="small">Thêm nhân vật:</b><div class="sc-palette">${SPRITE_EMOJIS.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div></div>`;
    el.scene.querySelector('.sc-close').onclick = () => el.sceneBtn.click();
    el.scene.querySelector('.sc-bg').onchange = e => { s.bg = e.target.value; drawScene(); sceneChanged(false); };
    el.scene.querySelectorAll('.sc-item').forEach(item => {
      const sp = s.sprites[+item.dataset.i];
      item.querySelector('.sc-label').onchange = e => { sp.label = e.target.value.trim() || sp.name; sceneChanged(true); };
      item.querySelector('.sc-name').onchange = e => {
        const v = e.target.value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
        if (!v || s.sprites.some(o => o !== sp && o.name === v) || ['print', 'range', 'input', 'score', 'win'].includes(v)) { alert('Tên trong code không hợp lệ hoặc đã trùng.'); e.target.value = sp.name; return; }
        renameSprite(sp.name, v); sp.name = v; sceneChanged(true);
      };
      item.querySelector('.sc-size').onchange = e => { sp.size = Math.max(20, Math.min(400, +e.target.value || 100)); drawScene(); sceneChanged(false); };
      item.querySelector('.sc-del').onclick = () => { if (s.sprites.length <= 1) return alert('Cần ít nhất một nhân vật.'); if (!confirm(`Xóa nhân vật ${sp.label}?`)) return; s.sprites.splice(+item.dataset.i, 1); sceneChanged(true); renderScene(); };
      item.querySelector('.sc-emoji').onclick = () => {
        const pick = prompt('Dán hoặc gõ một emoji mới cho nhân vật:', sp.emoji);
        if (pick && pick.trim()) { sp.emoji = pick.trim().slice(0, 4); sceneChanged(true); renderScene(); }
      };
    });
    el.scene.querySelectorAll('.sc-palette button').forEach(b => b.onclick = () => {
      const e = b.dataset.e;
      const [base, label] = EMOJI_NAMES[e] || ['sprite', 'Nhân vật'];
      let name = base, i = 2;
      while (s.sprites.some(o => o.name === name)) name = base + i++;
      s.sprites.push({ name, label: label + (name === base ? '' : ' ' + (i - 1)), emoji: e, x: 80 + Math.random() * 320, y: 80 + Math.random() * 200, size: 100 });
      sceneChanged(true); renderScene();
    });
    drawScene();
    setupDrag();
  }
  function drawScene() {
    const c = el.scene.querySelector('.sc-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const [a, b] = BACKGROUNDS[project.scene.bg] || BACKGROUNDS.night;
    const g = ctx.createLinearGradient(0, 0, 0, STAGE_H); g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    for (const sp of project.scene.sprites) {
      const w = 48 * (sp.size ?? 100) / 100;
      ctx.font = `${w}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(sp.emoji, sp.x, sp.y);
      ctx.font = '600 12px Inter, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText(sp.label || sp.name, sp.x, sp.y + w / 2 + 9);
      ctx.fillStyle = '#000';
    }
  }
  function setupDrag() {
    const c = el.scene.querySelector('.sc-canvas');
    let drag = null;
    const pos = e => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * STAGE_W / r.width, y: (e.clientY - r.top) * STAGE_H / r.height }; };
    c.onpointerdown = e => {
      const p = pos(e);
      drag = [...project.scene.sprites].reverse().find(sp => { const h = 24 * (sp.size ?? 100) / 100 + 4; return Math.abs(p.x - sp.x) < h && Math.abs(p.y - sp.y) < h; });
      if (drag) c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = e => { if (!drag) return; const p = pos(e); drag.x = Math.round(Math.max(0, Math.min(STAGE_W, p.x))); drag.y = Math.round(Math.max(0, Math.min(STAGE_H, p.y))); drawScene(); };
    c.onpointerup = () => { if (drag) { drag = null; sceneChanged(false); renderScene(); } };
  }
  function renameSprite(oldName, newName) {
    suppress = true;
    for (const b of workspace.getAllBlocks(false)) {
      for (const input of b.inputList) for (const f of input.fieldRow) {
        if (f instanceof Blockly.FieldDropdown && f.getValue() === oldName && ['SPRITE', 'A', 'B'].includes(f.name)) {
          project.scene.sprites.find(s => s.name === oldName).name = newName; // để dropdown nhận giá trị mới
          f.setValue(newName);
          project.scene.sprites.find(s => s.name === newName).name = oldName;
        }
      }
    }
    suppress = false;
  }
  function sceneChanged(regenCode) {
    if (regenCode) regen();
    emitChange();
    engine && engine.preview(project.scene);
  }

  // ---------- Cửa sổ Sân khấu nổi ----------
  const win = document.createElement('div');
  win.className = 'stage-win';
  win.hidden = true;
  win.innerHTML = `
    <div class="sw-title"><span>🎮 Sân khấu</span><span class="st-spacer"></span>
      <select class="sw-speed" title="Tốc độ chạy">
        <option value="fast">Nhanh</option><option value="medium">Vừa – tô sáng</option><option value="slow">Chậm – tô sáng</option><option value="step">Từng bước</option>
      </select>
      <button class="btn small sw-next" hidden>Tiếp ▸</button>
      <button class="btn small danger sw-stop">■ Dừng</button>
      <button class="btn small ghost sw-detach" title="Tách sân khấu ra cửa sổ trình duyệt riêng (hai màn hình, máy chiếu)">⧉ Tách</button>
      <button class="btn small ghost sw-max" title="Phóng to / thu nhỏ">⤢</button>
      <button class="btn small ghost sw-close" title="Đóng (dừng game)">✕</button>
    </div>
    <div class="sw-body"><canvas width="${STAGE_W * 2}" height="${STAGE_H * 2}" tabindex="0"></canvas></div>
    <div class="sw-vars"></div>
    <div class="sw-pad" aria-label="Nút điều khiển cho màn hình cảm ứng">
      <div class="pad-dir"><button class="k-up" data-key="ArrowUp" aria-label="Lên">▲</button><button class="k-left" data-key="ArrowLeft" aria-label="Trái">◀</button><button class="k-down" data-key="ArrowDown" aria-label="Xuống">▼</button><button class="k-right" data-key="ArrowRight" aria-label="Phải">▶</button></div>
      <button class="k-space" data-key=" " aria-label="Phím cách">Cách</button>
    </div>`;
  document.body.appendChild(win);
  const canvas = win.querySelector('canvas');
  const wq = s => win.querySelector(s);
  // Máy cảm ứng (điện thoại, máy tính bảng) không có phím mũi tên: hiện bàn phím ảo
  if (window.matchMedia && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)) win.classList.add('touch');
  win.querySelectorAll('.sw-pad button').forEach(b => {
    const key = b.dataset.key;
    const send = type => window.dispatchEvent(new KeyboardEvent(type, { key, code: key === ' ' ? 'Space' : key, bubbles: true }));
    let down = false;
    const press = e => { e.preventDefault(); if (down) return; down = true; b.classList.add('on'); send('keydown'); };
    const release = e => { if (e) e.preventDefault(); if (!down) return; down = false; b.classList.remove('on'); send('keyup'); };
    b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch (_) { /* bỏ qua */ } press(e); });
    b.addEventListener('pointerup', release); b.addEventListener('pointercancel', release); b.addEventListener('lostpointercapture', () => release());
    b.addEventListener('contextmenu', e => e.preventDefault());
  });

  const engine = new Engine({
    canvas,
    onLine: ln => showRunLine(ln),
    onVars: v => {
      const html = Object.keys(v).length ? Object.entries(v).map(([k, val]) => `<span><b>${esc(k)}</b> ${esc(typeof val === 'number' ? (Number.isInteger(val) ? val : val.toFixed(2)) : JSON.stringify(val))}</span>`).join('') : '';
      wq('.sw-vars').innerHTML = html;
      if (popup && !popup.closed) { const pv = popup.document.querySelector('.pv-vars'); if (pv) pv.innerHTML = html; }
    },
    onPrint: lines => logLines(lines, 'print'),
    onError: err => showError(err),
    onStatus: s => { el.status.textContent = s; },
    onState: s => {
      wq('.sw-next').hidden = s !== 'step-wait';
      listeners.run.forEach(f => f(s));
      if (s === 'running') el.studio.classList.add('is-running'); else el.studio.classList.remove('is-running');
    },
  });
  engine.ready.then(() => { if (el.status.textContent === 'Sẵn sàng' || el.status.textContent.startsWith('Đang tải')) el.status.textContent = 'Sẵn sàng'; }).catch(() => {});
  el.status.textContent = 'Đang tải Python lần đầu (vài giây)…';

  wq('.sw-speed').onchange = e => { engine.setSpeed(e.target.value); };
  wq('.sw-next').onclick = () => engine.next();
  wq('.sw-stop').onclick = () => engine.stop();
  wq('.sw-close').onclick = () => { engine.stop(); win.hidden = true; };
  // ---------- Tách Sân khấu ra cửa sổ trình duyệt riêng ----------
  let popup = null, popupTimer = null;
  wq('.sw-detach').onclick = () => detach();
  function detach() {
    if (popup && !popup.closed) { popup.focus(); return; }
    const token = 't=' + Date.now();
    popup = window.open('/san-khau?' + token, 'jc_stage', 'popup=yes,width=820,height=700');
    if (!popup) { alert('Trình duyệt đang chặn cửa sổ bật lên. Hãy cho phép cửa sổ bật lên cho trang này rồi bấm Tách lại.'); return; }
    let tries = 0;
    const attach = () => {
      // chờ trang /san-khau tải xong; kiểm tra lặp lại vì cửa sổ cũ cùng tên có thể đang được tải lại
      if (!popup || popup.closed) return;
      let pc = null;
      try { pc = popup.location.search === '?' + token && popup.document.readyState === 'complete' ? popup.document.querySelector('canvas') : null; } catch (_) { pc = null; }
      if (!pc) { if (++tries < 150) setTimeout(attach, 100); else { alert('Không mở được cửa sổ Sân khấu. Hãy đóng cửa sổ đó rồi bấm Tách lại.'); reattach(true); } return; }
      popup.jcControl = {
        stop: () => engine.stop(), next: () => engine.next(), run: () => run(),
        setSpeed: sp => { engine.setSpeed(sp); wq('.sw-speed').value = sp; },
        speed: () => wq('.sw-speed').value,
        back: () => reattach(true),
      };
      engine.setOutput(pc, popup);
      win.hidden = true;
      popup.addEventListener('pagehide', () => setTimeout(() => reattach(false), 50));
      clearInterval(popupTimer);
      popupTimer = setInterval(() => { if (!popup || popup.closed) reattach(false); }, 800);
      if (popup.jcReady) popup.jcReady();
    };
    setTimeout(attach, 50);
  }
  function reattach(closePopup) {
    clearInterval(popupTimer);
    if (engine.canvas !== canvas) engine.setOutput(canvas, window);
    if (closePopup && popup && !popup.closed) popup.close();
    popup = null;
    if (engine.running) openStage();
  }
  wq('.sw-max').onclick = () => { win.classList.toggle('max'); };
  // kéo cửa sổ
  (function drag() {
    const t = wq('.sw-title');
    let start = null;
    t.addEventListener('pointerdown', e => {
      if (e.target.closest('button, select')) return;
      const r = win.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, l: r.left, t: r.top };
      t.setPointerCapture(e.pointerId);
    });
    t.addEventListener('pointermove', e => {
      if (!start) return;
      win.style.left = Math.max(0, Math.min(innerWidth - 120, start.l + e.clientX - start.x)) + 'px';
      win.style.top = Math.max(0, Math.min(innerHeight - 40, start.t + e.clientY - start.y)) + 'px';
      win.style.right = 'auto'; win.style.bottom = 'auto';
    });
    t.addEventListener('pointerup', () => { start = null; savePos(); });
  })();
  function savePos() {
    if (win.hidden || win.classList.contains('max')) return;
    const r = win.getBoundingClientRect();
    if (r.top < 0 || r.left < 0 || r.top > innerHeight - 40 || r.left > innerWidth - 80) return;
    try { localStorage.setItem('jc_stage_pos2', JSON.stringify({ l: Math.round(r.left) + 'px', t: Math.round(r.top) + 'px', w: Math.round(r.width) + 'px' })); } catch (_) { /* không lưu được */ }
  }
  try { localStorage.removeItem('jc_stage_pos'); } catch (_) { /* xóa vị trí lỗi của bản 1 */ }
  // Luôn giữ cửa sổ Sân khấu trong màn hình (bản 1 có lỗi lưu vị trí "auto" làm cửa sổ bị đẩy ra ngoài)
  function clampStage() {
    if (win.hidden || win.classList.contains('max')) return;
    const r = win.getBoundingClientRect();
    if (r.top < 0 || r.left < 0 || r.top > innerHeight - 40 || r.left > innerWidth - 80 || r.width < 200) {
      win.style.left = 'auto'; win.style.top = 'auto'; win.style.right = '24px'; win.style.bottom = '64px';
      if (r.width > innerWidth - 40) win.style.width = '';
      win.style.height = '';
    }
  }
  window.addEventListener('resize', clampStage);
  function openStage() {
    if (popup && !popup.closed) { popup.focus(); return; }
    if (!win.hidden) { clampStage(); return; }
    win.hidden = false;
    let pos = null;
    try { pos = JSON.parse(localStorage.getItem('jc_stage_pos2') || 'null'); } catch (_) { /* bỏ qua */ }
    if (innerWidth < 1100) { win.classList.add('max'); return; }
    if (pos && /px$/.test(pos.l || '') && parseInt(pos.l, 10) < innerWidth - 100 && parseInt(pos.t, 10) < innerHeight - 60) { win.style.left = pos.l; win.style.top = pos.t; if (pos.w && parseInt(pos.w, 10) < innerWidth - 20) win.style.width = pos.w; win.style.height = ''; win.style.right = 'auto'; win.style.bottom = 'auto'; }
    else { win.style.right = '24px'; win.style.bottom = '64px'; win.style.left = 'auto'; win.style.top = 'auto'; }
    requestAnimationFrame(clampStage);
  }
  new ResizeObserver(() => { if (!win.hidden && win.style.width) savePos(); }).observe(win);

  function showRunLine(ln) {
    if (markRun != null) { cm.removeLineClass(markRun, 'background', 'cm-run-line'); markRun = null; }
    if (ln == null) { suppress = true; workspace.highlightBlock(null); suppress = false; return; }
    markRun = cm.addLineClass(ln - 1, 'background', 'cm-run-line');
    cm.scrollIntoView({ line: ln - 1, ch: 0 }, 60);
    if (!hasOverride() && !isPlain()) {
      const id = curGen().lineToBlock[ln];
      suppress = true; workspace.highlightBlock(id || null); suppress = false;
    }
  }

  // ---------- Kết quả, lỗi ----------
  function clearLog() { el.log.innerHTML = ''; el.log.classList.remove('has'); clearErrorMark(); lastError = null; }
  // In nhiều dòng một lần; giữ tối đa LOG_MAX dòng để trình duyệt không bị treo khi in quá nhiều
  const LOG_MAX = 1500;
  function logLines(lines, cls) {
    if (!lines || !lines.length) return;
    el.log.classList.add('has');
    let skip = 0;
    if (lines.length > LOG_MAX) { skip = lines.length - LOG_MAX; lines = lines.slice(skip); }
    const f = document.createDocumentFragment();
    for (const t of lines) { const d = document.createElement('div'); d.className = cls; d.textContent = t; f.appendChild(d); }
    el.log.appendChild(f);
    const extra = el.log.querySelectorAll('.print').length - LOG_MAX;
    if (extra > 0 || skip) {
      const ps = el.log.querySelectorAll('.print');
      for (let i = 0; i < extra; i++) ps[i].remove();
      let note = el.log.querySelector('.log-cut');
      if (!note) { note = document.createElement('div'); note.className = 'muted-line log-cut'; el.log.prepend(note); note.dataset.n = 0; }
      note.dataset.n = +note.dataset.n + Math.max(extra, 0) + skip;
      note.textContent = `… (đã ẩn ${note.dataset.n} dòng in ra trước đó, chỉ hiện ${LOG_MAX} dòng cuối)`;
    }
    el.log.scrollTop = el.log.scrollHeight;
  }
  function logLine(text, cls) { el.log.classList.add('has'); const d = document.createElement('div'); d.className = cls; d.textContent = text; el.log.appendChild(d); el.log.scrollTop = el.log.scrollHeight; }
  let errMark = null;
  function clearErrorMark() { if (errMark != null) { cm.removeLineClass(errMark, 'background', 'cm-err-line'); errMark = null; } }
  function showError(err) {
    lastError = err;
    setTimeout(() => listeners.error.forEach(f => { try { f(err); } catch (_) { /* bỏ qua */ } }), 0);
    el.status.textContent = 'Có lỗi';
    el.log.classList.add('has');
    const d = document.createElement('div');
    d.className = 'err';
    d.innerHTML = `<b>${err.line ? `Dòng ${err.line}: ` : ''}</b>${esc(err.friendly || err.raw || 'Lỗi')}<details><summary>Lỗi gốc</summary><code>${esc(err.raw || '')}</code></details>`;
    el.log.appendChild(d);
    if (err.line) {
      clearErrorMark();
      errMark = cm.addLineClass(err.line - 1, 'background', 'cm-err-line');
      cm.scrollIntoView({ line: err.line - 1, ch: 0 }, 60);
      if (!hasOverride() && !isPlain() && view !== 'compare') {
        const id = curGen().lineToBlock[err.line];
        if (id) { const b = workspace.getBlockById(id); if (b) b.select(); }
      }
      if (+el.studio.dataset.level === 1) el.code.classList.remove('collapsed');
    }
  }

  // Biên dịch C++ trên máy chủ (có cache theo mã nguồn)
  async function buildCpp(code) {
    el.status.textContent = 'Đang biên dịch C++…';
    const tok = runToken;
    let r;
    try { r = await api('/cpp/build', { method: 'POST', body: { source: code } }); }
    catch (e) {
      if (tok !== runToken) return null; showError({ line: 0, friendly: /đăng nhập/i.test(e.message) ? 'Chạy C++ cần đăng nhập vì chương trình được biên dịch trên máy chủ JOYCODER.' : (/fetch|network/i.test(e.message) ? 'Không kết nối được máy chủ để biên dịch C++. Hãy kiểm tra mạng rồi bấm Chạy lại.' : e.message), raw: '' }); return null; }
    if (tok !== runToken) return null; // đã có lần chạy mới hơn – bỏ kết quả cũ
    if (!r.url) {
      const errs = r.errors || [{ friendly: 'Biên dịch không thành công.' }];
      showError(errs[0]);
      errs.slice(1).forEach(e2 => logLine(`${e2.line ? 'Dòng ' + e2.line + ': ' : ''}${e2.friendly}`, 'err-more'));
      return null;
    }
    el.status.textContent = r.status === 'cached' ? 'Dùng bản đã biên dịch' : `Biên dịch xong (${((r.ms || 0) / 1000).toFixed(1)} giây)`;
    return r.url;
  }
  function stdinLines() { return el.stdin.querySelector('textarea').value.split('\n').filter((l, i, a) => i < a.length - 1 || l !== ''); }
  // Chạy chương trình không có game (Python/C++ thuần) – dùng cả cho bộ kiểm tra kết quả in ra
  async function runPlainCurrent(stdin, lang) {
    lang = lang || (project.mode === 'cpp' ? 'cpp' : 'python');
    const code = effectiveCode(lang);
    if (lang === 'cpp') {
      const url = await buildCpp(code);
      if (!url) return { type: 'error', friendly: (lastError && lastError.friendly) || 'Chưa biên dịch được.', raw: '' };
      return engine.runPlain(code, stdin, { lang: 'cpp', wasmUrl: url });
    }
    return engine.runPlain(code, stdin);
  }
  // ---------- Nhập dữ liệu trực tiếp (input() / cin) ----------
  // Khi chương trình cần dữ liệu, máy dừng lại, hỏi em, rồi chạy lại từ đầu với dữ liệu đã nhập
  // (cùng seed ngẫu nhiên nên kết quả trước đó giữ nguyên). Không cần SharedArrayBuffer.
  let runToken = 0, pendingAsk = null;
  function askInput(prompt, lang) {
    return new Promise(resolve => {
      const row = document.createElement('div');
      row.className = 'st-ask';
      row.innerHTML = `<span class="st-ask-prompt"></span><input type="text" autocomplete="off" spellcheck="false" aria-label="Nhập dữ liệu cho chương trình">
        <button class="btn small run">↵ Gửi</button>${lang === 'cpp' ? '<button class="btn small ghost st-eof" title="Báo hết dữ liệu (EOF) cho vòng lặp while (cin >> x)">Hết dữ liệu</button>' : ''}`;
      row.querySelector('.st-ask-prompt').textContent = prompt || '';
      el.log.appendChild(row); el.log.classList.add('has');
      const inp = row.querySelector('input');
      const done = v => { pendingAsk = null; row.remove(); resolve(v); };
      pendingAsk = () => done(null);
      row.querySelector('.btn.run').onclick = () => done(inp.value);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); done(inp.value); } });
      const eofB = row.querySelector('.st-eof');
      if (eofB) eofB.onclick = () => done({ eof: true });
      el.status.textContent = 'Đang chờ em nhập dữ liệu…';
      el.log.scrollTop = el.log.scrollHeight;
      setTimeout(() => inp.focus(), 0);
    });
  }
  // Trong lúc chương trình đang chạy, nút Chạy thành nút Dừng (bấm là dừng ngay, không phải chờ hết giờ)
  let plainBusy = null, busyToken = 0;
  function setBusy(lang, tok = 0) {
    plainBusy = lang; busyToken = tok;
    if (!el.run) return;
    el.run.textContent = lang ? '■ Dừng' : '▶ Chạy';
    el.run.classList.toggle('danger', !!lang);
  }
  function stopPlain() {
    const l = plainBusy;
    if (!l) return false;
    setBusy(null);
    runToken++;
    engine._restartWorker(l);
    el.status.textContent = 'Đã dừng';
    logLine('■ Em đã dừng chương trình.', 'muted-line');
    listeners.run.forEach(f => f('done'));
    return true;
  }
  async function runPlainInteractive(lang) {
    const my = ++runToken;
    let url = null;
    const code = effectiveCode(lang);
    if (lang === 'cpp') {
      el.status.textContent = 'Đang biên dịch C++…';
      url = await buildCpp(code);
      if (my !== runToken) return null; // em đã bấm Chạy/Dừng lần nữa trong lúc biên dịch
      if (!url) { listeners.run.forEach(f => f('done')); return null; }
    }
    const inputs = stdinLines();
    const typed = [];
    const seed = Math.floor(Math.random() * 1e9);
    let eof = false, r = null;
    for (let round = 0; round < 1000; round++) {
      el.status.textContent = 'Đang chạy…';
      setBusy(lang, my);
      r = await engine.runPlain(code, inputs, { lang, wasmUrl: url, interactive: true, seed, eof });
      if (busyToken === my) setBusy(null);
      if (my !== runToken) return null;
      el.log.innerHTML = '';
      if (lang === 'cpp' && typed.length && !r.echo) logLine('📥 Em đã nhập: ' + typed.join(' | '), 'muted-line');
      logLines(r.prints || [], 'print');
      if (r.type !== 'need-input') break;
      const v = await askInput(r.prompt, lang);
      if (my !== runToken || v === null) return null;
      if (v && v.eof) eof = true; else { inputs.push(String(v)); typed.push(String(v)); }
    }
    if (r.type === 'error') showError(r);
    else el.status.textContent = (r.prints || []).length ? 'Chạy xong' : 'Chạy xong (không in gì)';
    listeners.run.forEach(f => f('done'));
    return r;
  }

  function stripComments(code, lang) {
    if (lang === 'cpp') return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/"(?:\\.|[^"\\\n])*"/g, '""');
    return code.replace(/("""|''')[\s\S]*?\1/g, '""').replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""').replace(/#.*$/gm, '');
  }
  // Code không dùng gì của game (không sự kiện, không nhân vật, không điểm/mạng…) → chạy như chương trình thuần
  const PY_GAME = /\bon_(start|frame|key|click|collide)\b|(^|[^\w.])(every|after|add_score|set_score|get_score|lose_life|set_lives|get_lives|game_over|win|play_sound|key_pressed|random_x|random_y|Sprite)\s*\(/m;
  const CPP_GAME = /joycoder\.h|\bOn(Start|Frame|Key|Click|Collide)\s*\(|\bSprite\b|(^|[^\w.:])(AddScore|SetScore|GetScore|LoseLife|SetLives|GetLives|GameOver|Win|PlaySound|KeyPressed|RandomX|RandomY|Every|After)\s*\(/m;
  const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function looksPlain(code, lang) {
    let c = stripComments(code || '', lang);
    if (lang === 'cpp') return !CPP_GAME.test(c);
    // bỏ các hàm em tự định nghĩa trùng tên (vd. def win():)
    const own = [...c.matchAll(/^\s*def\s+(\w+)/gm)].map(m => m[1]);
    for (const n of own) c = c.replace(new RegExp('(^|[^\\w.])' + reEsc(n) + '\\s*\\(', 'gm'), '$1_own_(');
    if (PY_GAME.test(c)) return false;
    const sc = project.scene || {};
    const names = (Array.isArray(sc) ? sc : (sc.sprites || [])).map(x => x && x.name).filter(Boolean);
    return !names.some(n => new RegExp('(^|[^\\w.])' + reEsc(n) + '\\s*[.\\[]', 'm').test(c));
  }
  let lastTrack = 0;
  function trackRun() {
    // báo máy chủ "có người đang dùng thử" – tối đa 1 lần mỗi phút, không gửi nội dung code
    if (Date.now() - lastTrack < 60e3) return;
    lastTrack = Date.now();
    try { fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"kind":"run"}', credentials: 'same-origin', keepalive: true }).catch(() => {}); } catch (_) { /* bỏ qua */ }
  }
  async function run() {
    if (stopPlain()) return;
    trackRun();
    if (pendingAsk) pendingAsk();
    runToken++;
    clearLog();
    const lang = runLang();
    if (isPlain()) return runPlainInteractive(lang);
    const code = effectiveCode(lang);
    // Dự án game nhưng code chỉ là chương trình nhập/in (có input()/cin, không có sự kiện game)
    // → chạy như chương trình thuần để em nhập được từ bàn phím.
    if (hasOverride() && looksPlain(code, lang)) {
      // dừng game cũ và cất sân khấu để không che khung Kết quả
      engine.stop();
      if (popup && !popup.closed) popup.close();
      win.hidden = true;
      return runPlainInteractive(lang);
    }
    if (lang === 'cpp') {
      if (wq('.sw-speed').value !== 'fast') logLine('(Chạy chậm tô sáng từng dòng hiện chỉ có với Python. Game C++ chạy ở tốc độ thường.)', 'print');
      const url = await buildCpp(code);
      if (!url) return;
      openStage();
      canvas.focus({ preventScroll: true });
      await engine.start(code, project.scene, { lang: 'cpp', wasmUrl: url });
      return;
    }
    openStage();
    canvas.focus({ preventScroll: true });
    await engine.start(code, project.scene);
  }
  if (el.run) el.run.onclick = run;

  // ---------- Thay đổi / lưu ----------
  let changeTimer = null;
  function emitChange() {
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => listeners.change.forEach(f => f(getProject())), 600);
  }
  function getProject() {
    if (project.mode !== 'python') {
      try { project.workspace = Blockly.serialization.workspaces.save(workspace); } catch (_) { /* bỏ qua */ }
    }
    return JSON.parse(JSON.stringify(project));
  }

  function normalize(p) {
    p = JSON.parse(JSON.stringify(p || {}));
    if (p.mode === 'python' || p.mode === 'cpp') return { version: 1, mode: p.mode, level: 4, code: p.code || '', toolbox: p.toolbox };
    if (!p.scene || !Array.isArray(p.scene.sprites) || !p.scene.sprites.length) p.scene = emptyProject().scene;
    p.level = [1, 2, 3, 4].includes(p.level) ? p.level : 2;
    if (p.codeOverride === undefined) p.codeOverride = null;
    if (p.cppOverride === undefined) p.cppOverride = null;
    if (!['python', 'cpp'].includes(p.lang)) p.lang = 'python';
    return p;
  }

  function scrollTopLeft() {
    try { const c = workspace.getMetricsManager().getContentMetrics(); workspace.scroll(-c.left + 16, -c.top + 16); } catch (_) { /* bỏ qua */ }
  }

  function setProject(p, keepLevel) {
    const lv = project.level;
    project = normalize(p);
    if (keepLevel) project.level = lv;
    if (opt.codeOnly) project.level = 4; // mặt Code của bài học: chỉ viết code, không kéo khối
    engine.stop(true);
    suppress = true;
    workspace.clear();
    workspace.updateToolbox(buildToolbox(project.toolbox));
    if (project.mode !== 'python' && project.workspace) {
      try { Blockly.serialization.workspaces.load(project.workspace, workspace); } catch (e) { console.warn(e); }
    }
    suppress = false;
    view = isPlain() ? project.mode : (project.lang === 'cpp' ? 'cpp' : 'python');
    el.tabs.querySelectorAll('[data-view]').forEach(t => t.classList.toggle('active', t.dataset.view === view));
    el.cm.hidden = false; el.compare.hidden = true;
    cm.setOption('mode', view === 'cpp' ? 'text/x-c++src' : 'python');
    if (isPlain()) { gen = { code: '', lineToBlock: [], blockToLines: {} }; genCpp = { ...gen, unsupported: [] }; setCM(project.code || ''); }
    else regen();
    applyLevel();
    clearLog();
    engine.preview(project.scene);
    renderScene();
    setTimeout(() => { Blockly.svgResize(workspace); scrollTopLeft(); cm.refresh(); }, 30);
  }

  // ---------- AI Mentor ----------
  function mentorContext() {
    let selection = cm.getSelection();
    if (!selection && !isPlain()) {
      const sel = Blockly.getSelected && Blockly.getSelected();
      const lines = sel ? (curGen().blockToLines[sel.id] || []) : [];
      if (lines.length) selection = lines.map(l => cm.getLine(l - 1)).join('\n');
    }
    const lang = runLang();
    return { code: effectiveCode(lang), lang, level: isPlain() ? 4 : project.level, error: lastError ? `${lastError.line ? 'Dòng ' + lastError.line + ': ' : ''}${lastError.raw || lastError.friendly}` : '', selection: selection || '', ...opt.mentorContext() };
  }
  const mentor = createMentor(el.mentor, { getContext: mentorContext, loggedIn: opt.loggedIn });
  function toggleMentor(force) {
    const show = force !== undefined ? force : el.mentor.hidden;
    el.mentor.hidden = !show;
    el.mentorBtn.classList.toggle('active', show);
    if (show) { el.scene.hidden = true; el.sceneBtn.classList.remove('active'); mentor.refresh(); }
    setTimeout(() => { Blockly.svgResize(workspace); cm.refresh(); }, 0);
  }
  el.mentorBtn.onclick = () => toggleMentor();
  el.mentor.addEventListener('mentor-close', () => toggleMentor(false));
  if (opt.mentor === false) el.mentorBtn.hidden = true;

  setProject(project);
  window.addEventListener('resize', () => Blockly.svgResize(workspace));
  new ResizeObserver(() => { Blockly.svgResize(workspace); cm.refresh(); }).observe(el.body);

  return {
    el, workspace, cm, engine,
    getProject, setProject, run, stop: () => engine.stop(), _engine: engine, effectiveCode, runPlainCurrent,
    openMentor: (mode, level) => { toggleMentor(true); mentor.open(mode, level); },
    lastError: () => lastError,
    detachStage: detach,
    countBlocks: type => (isPlain() || project.codeOverride != null) ? null : workspace.getAllBlocks(false).filter(b => b.type === type && b.isEnabled()).length,
    isOverride: () => isPlain() || project.codeOverride != null,
    on: (ev, f) => listeners[ev].push(f),
    setSaveStatus: t => { el.save.textContent = t; },
    refresh: () => { Blockly.svgResize(workspace); cm.refresh(); },
    log: logLine, clearLog, showError,
    setStdin: t => { const ta = el.stdin.querySelector('textarea'); if (ta) { ta.value = t; ta.dispatchEvent(new Event('input')); } },
    closeStage: () => { engine.stop(true); win.hidden = true; },
    get speeds() { return SPEEDS; },
  };
}
