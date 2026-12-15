// Bộ khối lệnh tiếng Việt của JOYCODER + bộ sinh Python có bản đồ khối ↔ dòng.
// Dùng Blockly (global) và python generator (global `python`) nạp từ /vendor/blockly.
/* global Blockly, python */

export const STAGE_W = 480;
export const STAGE_H = 360;

export const SPRITE_EMOJIS = ['🐱', '🐶', '🐰', '🐸', '🐵', '🐧', '🦊', '🐼', '🤖', '🚀', '🛸', '✈️', '🚗', '⚽', '🏀', '🪙', '⭐', '💎', '🍎', '🍌', '🍉', '🎁', '❤️', '🌟', '🪨', '☄️', '👾', '👻', '🧱', '🌳', '🏁', '🔥', '💣', '🐟', '🦋', '🐝'];
export const SOUNDS = [['ting', 'ting'], ['nhảy', 'jump'], ['nổ', 'boom'], ['thắng', 'win'], ['thua', 'lose'], ['bíp', 'beep']];
const KEYS = [['← trái', 'left'], ['→ phải', 'right'], ['↑ lên', 'up'], ['↓ xuống', 'down'], ['phím cách', 'space'], ['A', 'a'], ['D', 'd'], ['W', 'w'], ['S', 's']];
const KEY_VI = { left: 'trái', right: 'phải', up: 'lên', down: 'xuống', space: 'cách', a: 'A', d: 'D', w: 'W', s: 'S' };

export const COLORS = {
  event: '#e0a210', timer: '#c9a227', motion: '#3b82f6', looks: '#8b5cf6', game: '#db2777', sound: '#ea580c',
};

let sceneGetter = () => ({ sprites: [] });
export function setSceneGetter(fn) { sceneGetter = fn; }
function spriteOptions() {
  const s = sceneGetter().sprites || [];
  if (!s.length) return [['(chưa có nhân vật)', '_none']];
  return s.map(sp => [`${sp.emoji} ${sp.label || sp.name}`, sp.name]);
}
function spriteLabel(name) {
  const sp = (sceneGetter().sprites || []).find(s => s.name === name);
  return sp ? (sp.label || sp.name) : name;
}
const SPRITE = name => ({ type: 'field_dropdown', name, options: spriteOptions });

// ---------- Định nghĩa khối ----------
const HAT = { nextStatement: null }; // không dùng
const defs = [
  // Sự kiện
  { type: 'jc_on_start', message0: 'khi bắt đầu %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: COLORS.event, tooltip: 'Chạy một lần khi bấm Chạy' },
  { type: 'jc_on_key', message0: 'khi nhấn phím %1 %2 %3', args0: [{ type: 'field_dropdown', name: 'KEY', options: KEYS }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: COLORS.event, tooltip: 'Chạy khi nhấn phím' },
  { type: 'jc_on_click', message0: 'khi bấm chuột vào %1 %2 %3', args0: [SPRITE('SPRITE'), { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: COLORS.event },
  { type: 'jc_on_collide', message0: 'khi %1 chạm %2 %3 %4', args0: [SPRITE('A'), SPRITE('B'), { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: COLORS.event, tooltip: 'Chạy khi hai nhân vật (hoặc bản sao) chạm nhau. Bên trong khối, tên nhân vật thứ hai chỉ đúng vật vừa bị chạm.' },
  { type: 'jc_on_frame', message0: 'mỗi khung hình %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: COLORS.event, tooltip: 'Chạy liên tục, khoảng 60 lần mỗi giây' },
  // Hẹn giờ
  { type: 'jc_every', message0: 'mỗi %1 giây %2 %3', args0: [{ type: 'field_number', name: 'SEC', value: 2, min: 0.1, precision: 0.1 }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: COLORS.timer },
  { type: 'jc_after', message0: 'sau %1 giây %2 %3', args0: [{ type: 'field_number', name: 'SEC', value: 3, min: 0.1, precision: 0.1 }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: COLORS.timer },
  // Chuyển động
  { type: 'jc_change_xy', message0: '%1 dịch %2 thêm %3', args0: [SPRITE('SPRITE'), { type: 'field_dropdown', name: 'AXIS', options: [['x', 'x'], ['y', 'y']] }, { type: 'input_value', name: 'N', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.motion },
  { type: 'jc_set_xy', message0: '%1 đặt %2 = %3', args0: [SPRITE('SPRITE'), { type: 'field_dropdown', name: 'AXIS', options: [['x', 'x'], ['y', 'y']] }, { type: 'input_value', name: 'N', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.motion },
  { type: 'jc_goto_random', message0: '%1 đến vị trí ngẫu nhiên', args0: [SPRITE('SPRITE')], previousStatement: null, nextStatement: null, colour: COLORS.motion },
  { type: 'jc_set_velocity', message0: '%1 đặt vận tốc x %2 y %3', args0: [SPRITE('SPRITE'), { type: 'input_value', name: 'VX', check: 'Number' }, { type: 'input_value', name: 'VY', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.motion, tooltip: 'Số điểm ảnh di chuyển mỗi khung hình' },
  { type: 'jc_bounce', message0: '%1 nảy lại khi chạm biên', args0: [SPRITE('SPRITE')], previousStatement: null, nextStatement: null, colour: COLORS.motion },
  { type: 'jc_keep_inside', message0: '%1 không đi ra ngoài sân khấu', args0: [SPRITE('SPRITE')], previousStatement: null, nextStatement: null, colour: COLORS.motion },
  { type: 'jc_turn', message0: '%1 xoay %2 độ', args0: [SPRITE('SPRITE'), { type: 'input_value', name: 'N', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.motion },
  { type: 'jc_get_xy', message0: '%2 của %1', args0: [SPRITE('SPRITE'), { type: 'field_dropdown', name: 'AXIS', options: [['x', 'x'], ['y', 'y']] }], output: 'Number', colour: COLORS.motion },
  // Hiển thị
  { type: 'jc_show_hide', message0: '%1 %2', args0: [{ type: 'field_dropdown', name: 'OP', options: [['ẩn', 'hide'], ['hiện', 'show']] }, SPRITE('SPRITE')], previousStatement: null, nextStatement: null, colour: COLORS.looks },
  { type: 'jc_say', message0: '%1 nói %2', args0: [SPRITE('SPRITE'), { type: 'input_value', name: 'TEXT' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.looks },
  { type: 'jc_set_size', message0: '%1 đổi kích thước thành %2 %%', args0: [SPRITE('SPRITE'), { type: 'input_value', name: 'N', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.looks },
  { type: 'jc_set_costume', message0: '%1 đổi hình thành %2', args0: [SPRITE('SPRITE'), { type: 'field_dropdown', name: 'EMOJI', options: SPRITE_EMOJIS.map(e => [e, e]) }], previousStatement: null, nextStatement: null, colour: COLORS.looks },
  // Trò chơi
  { type: 'jc_add_score', message0: 'cộng điểm %1', args0: [{ type: 'input_value', name: 'N', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.game },
  { type: 'jc_lose_life', message0: 'mất %1 mạng', args0: [{ type: 'input_value', name: 'N', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.game },
  { type: 'jc_set_lives', message0: 'đặt số mạng %1', args0: [{ type: 'input_value', name: 'N', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.game },
  { type: 'jc_clone_random', message0: 'tạo bản sao %1 ở vị trí ngẫu nhiên', args0: [SPRITE('SPRITE')], previousStatement: null, nextStatement: null, colour: COLORS.game },
  { type: 'jc_clone_xy', message0: 'tạo bản sao %1 tại x %2 y %3', args0: [SPRITE('SPRITE'), { type: 'input_value', name: 'X', check: 'Number' }, { type: 'input_value', name: 'Y', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.game },
  { type: 'jc_delete', message0: 'xóa %1', args0: [SPRITE('SPRITE')], previousStatement: null, nextStatement: null, colour: COLORS.game, tooltip: 'Xóa bản sao (nhân vật gốc thì bị ẩn)' },
  { type: 'jc_game_over', message0: 'kết thúc game (thua)', previousStatement: null, nextStatement: null, colour: COLORS.game },
  { type: 'jc_win', message0: 'chiến thắng', previousStatement: null, nextStatement: null, colour: COLORS.game },
  { type: 'jc_score', message0: 'điểm', output: 'Number', colour: COLORS.game },
  { type: 'jc_lives', message0: 'số mạng', output: 'Number', colour: COLORS.game },
  { type: 'jc_touching', message0: '%1 đang chạm %2', args0: [SPRITE('A'), SPRITE('B')], output: 'Boolean', colour: COLORS.game },
  { type: 'jc_key_pressed', message0: 'phím %1 đang được nhấn', args0: [{ type: 'field_dropdown', name: 'KEY', options: KEYS }], output: 'Boolean', colour: COLORS.game },
  // Âm thanh
  { type: 'jc_play_sound', message0: 'phát âm thanh %1', args0: [{ type: 'field_dropdown', name: 'SOUND', options: SOUNDS.map(([vi, en]) => [vi, en]) }], previousStatement: null, nextStatement: null, colour: COLORS.sound },
];
void HAT;

export const HATS = new Set(['jc_on_start', 'jc_on_key', 'jc_on_click', 'jc_on_collide', 'jc_on_frame', 'jc_every', 'jc_after']);

let defined = false;
export function defineBlocks() {
  if (defined) return;
  defined = true;
  // Tên biến tiếng Việt → tên code không dấu (điểm → diem) thay vì mã hóa khó đọc
  const proto = Blockly.Names.prototype;
  const key = typeof proto.safeName === 'function' ? 'safeName' : (typeof proto.safeName_ === 'function' ? 'safeName_' : null);
  if (key) {
    proto[key] = function (name) {
      let s = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9_]+/g, '_');
      if (!s) s = 'bien';
      if (/^\d/.test(s)) s = '_' + s;
      return s;
    };
  }
  for (const d of defs) {
    const def = d;
    Blockly.Blocks[def.type] = { init() { this.jsonInit(def); } };
  }
  defineGenerators();
}

// ---------- Bộ sinh Python ----------
const G = () => python.pythonGenerator;
const O = () => python.Order;
let opts = { comments: true };
let usedNames = new Set();

function cmt(text) { return opts.comments ? `  # ${text}` : ''; }
function uniq(base) {
  let n = base, i = 2;
  while (usedNames.has(n)) n = `${base}_${i++}`;
  usedNames.add(n);
  return n;
}
function num(block, name, gen, order) {
  return gen.valueToCode(block, name, order ?? O().NONE) || '0';
}
function globalsLine(block, gen) {
  const vars = Blockly.Variables.allUsedVarModels(block.workspace).map(v => gen.getVariableName(v.getId()));
  return vars.length ? `${gen.INDENT}global ${vars.join(', ')}\n` : '';
}
function hat(block, gen, decorator, fname, params, comment) {
  let body = gen.statementToCode(block, 'DO');
  if (!body.trim()) body = gen.INDENT + 'pass\n';
  return `${decorator}${cmt(comment)}\ndef ${fname}(${params}):\n${globalsLine(block, gen)}${body}\n`;
}

function defineGenerators() {
  const g = G();
  g.INDENT = '    ';
  const f = g.forBlock;
  f.jc_on_start = (b, gen) => hat(b, gen, '@on_start', uniq('khi_bat_dau'), '', 'khi bắt đầu');
  f.jc_on_key = (b, gen) => { const k = b.getFieldValue('KEY'); return hat(b, gen, `@on_key("${k}")`, uniq(`khi_nhan_${k}`), '', `khi nhấn phím ${KEY_VI[k] || k}`); };
  f.jc_on_click = (b, gen) => { const s = b.getFieldValue('SPRITE'); return hat(b, gen, `@on_click(${s})`, uniq(`khi_bam_${s}`), s, `khi bấm chuột vào ${spriteLabel(s)}`); };
  f.jc_on_collide = (b, gen) => {
    const a = b.getFieldValue('A'), c = b.getFieldValue('B');
    return hat(b, gen, `@on_collide(${a}, ${c})`, uniq(`khi_${a}_cham_${c}`), a === c ? c : `${c}, ${a}`, `khi ${spriteLabel(a)} chạm ${spriteLabel(c)}`);
  };
  f.jc_on_frame = (b, gen) => hat(b, gen, '@on_frame', uniq('moi_khung_hinh'), '', 'mỗi khung hình');
  f.jc_every = (b, gen) => { const s = +b.getFieldValue('SEC'); return hat(b, gen, `@every(${s})`, uniq(`moi_${String(s).replace('.', '_')}_giay`), '', `mỗi ${s} giây`); };
  f.jc_after = (b, gen) => { const s = +b.getFieldValue('SEC'); return hat(b, gen, `@after(${s})`, uniq(`sau_${String(s).replace('.', '_')}_giay`), '', `sau ${s} giây`); };

  f.jc_change_xy = (b, gen) => {
    const s = b.getFieldValue('SPRITE'), ax = b.getFieldValue('AXIS'), n = num(b, 'N', gen);
    if (/^-\d/.test(n)) return `${s}.${ax} -= ${n.slice(1)}${cmt(`${spriteLabel(s)} dịch ${ax} thêm ${n}`)}\n`;
    return `${s}.${ax} += ${n}${cmt(`${spriteLabel(s)} dịch ${ax} thêm ${n}`)}\n`;
  };
  f.jc_set_xy = (b, gen) => { const s = b.getFieldValue('SPRITE'), ax = b.getFieldValue('AXIS'), n = num(b, 'N', gen); return `${s}.${ax} = ${n}${cmt(`${spriteLabel(s)} đặt ${ax} = ${n}`)}\n`; };
  f.jc_goto_random = b => { const s = b.getFieldValue('SPRITE'); return `${s}.go_random()${cmt(`${spriteLabel(s)} đến vị trí ngẫu nhiên`)}\n`; };
  f.jc_set_velocity = (b, gen) => { const s = b.getFieldValue('SPRITE'); return `${s}.vx = ${num(b, 'VX', gen)}${cmt(`${spriteLabel(s)} vận tốc ngang`)}\n${s}.vy = ${num(b, 'VY', gen)}${cmt('vận tốc dọc')}\n`; };
  f.jc_bounce = b => { const s = b.getFieldValue('SPRITE'); return `${s}.bounce = True${cmt(`${spriteLabel(s)} nảy lại khi chạm biên`)}\n`; };
  f.jc_keep_inside = b => { const s = b.getFieldValue('SPRITE'); return `${s}.keep_inside = True${cmt(`${spriteLabel(s)} không ra khỏi sân khấu`)}\n`; };
  f.jc_turn = (b, gen) => { const s = b.getFieldValue('SPRITE'); return `${s}.angle += ${num(b, 'N', gen)}${cmt(`${spriteLabel(s)} xoay`)}\n`; };
  f.jc_get_xy = b => [`${b.getFieldValue('SPRITE')}.${b.getFieldValue('AXIS')}`, O().MEMBER];

  f.jc_show_hide = b => { const s = b.getFieldValue('SPRITE'), op = b.getFieldValue('OP'); return `${s}.${op}()${cmt(`${op === 'hide' ? 'ẩn' : 'hiện'} ${spriteLabel(s)}`)}\n`; };
  f.jc_say = (b, gen) => { const s = b.getFieldValue('SPRITE'); return `${s}.say(${gen.valueToCode(b, 'TEXT', O().NONE) || '""'})${cmt(`${spriteLabel(s)} nói`)}\n`; };
  f.jc_set_size = (b, gen) => { const s = b.getFieldValue('SPRITE'); return `${s}.size = ${num(b, 'N', gen)}${cmt(`${spriteLabel(s)} đổi kích thước (%)`)}\n`; };
  f.jc_set_costume = b => { const s = b.getFieldValue('SPRITE'); return `${s}.costume = "${b.getFieldValue('EMOJI')}"${cmt(`${spriteLabel(s)} đổi hình`)}\n`; };

  f.jc_add_score = (b, gen) => { const n = num(b, 'N', gen); return `add_score(${n})${cmt(`cộng điểm ${n}`)}\n`; };
  f.jc_lose_life = (b, gen) => { const n = num(b, 'N', gen); return `lose_life(${n})${cmt(`mất ${n} mạng`)}\n`; };
  f.jc_set_lives = (b, gen) => { const n = num(b, 'N', gen); return `set_lives(${n})${cmt(`đặt số mạng ${n}`)}\n`; };
  f.jc_clone_random = b => { const s = b.getFieldValue('SPRITE'); return `${s}.clone()${cmt(`tạo bản sao ${spriteLabel(s)} ở vị trí ngẫu nhiên`)}\n`; };
  f.jc_clone_xy = (b, gen) => { const s = b.getFieldValue('SPRITE'); return `${s}.clone(${num(b, 'X', gen)}, ${num(b, 'Y', gen)})${cmt(`tạo bản sao ${spriteLabel(s)}`)}\n`; };
  f.jc_delete = b => { const s = b.getFieldValue('SPRITE'); return `${s}.delete()${cmt(`xóa ${spriteLabel(s)}`)}\n`; };
  f.jc_game_over = () => `game_over()${cmt('kết thúc game')}\n`;
  f.jc_win = () => `win()${cmt('chiến thắng')}\n`;
  f.jc_score = () => ['get_score()', O().FUNCTION_CALL];
  f.jc_lives = () => ['get_lives()', O().FUNCTION_CALL];
  f.jc_touching = b => [`${b.getFieldValue('A')}.touching(${b.getFieldValue('B')})`, O().FUNCTION_CALL];
  f.jc_key_pressed = b => [`key_pressed("${b.getFieldValue('KEY')}")`, O().FUNCTION_CALL];
  f.jc_play_sound = b => `play_sound("${b.getFieldValue('SOUND')}")${cmt('phát âm thanh')}\n`;
}

// Sinh code + bản đồ dòng → khối
export function generatePython(workspace, options = {}) {
  opts = { comments: options.comments !== false };
  usedNames = new Set();
  const gen = G();
  gen.STATEMENT_PREFIX = '##@%1\n';
  gen.init(workspace);
  const parts = [];
  const orphans = [];
  for (const b of workspace.getTopBlocks(true)) {
    if (!b.isEnabled()) continue;
    if (HATS.has(b.type)) {
      let c = gen.blockToCode(b);
      if (Array.isArray(c)) c = c[0];
      parts.push(c);
    } else orphans.push(b.id);
  }
  let raw = gen.finish(parts.join('\n'));
  gen.STATEMENT_PREFIX = null;
  raw = raw.replace(/^(\w+) = None$/gm, '$1 = 0');
  raw = raw.replace(/^\s*\n/, '').replace(/\n{3,}/g, '\n\n');
  const lines = ('from joycoder import *\n\n' + raw).split('\n');
  const out = [];
  const lineToBlock = [null];
  let cur = null;
  for (const line of lines) {
    const m = line.match(/^\s*##@'(.*)'\s*$/);
    if (m) { cur = m[1]; continue; }
    out.push(line);
    lineToBlock.push(line.trim() && !line.trim().startsWith('import ') && !line.startsWith('from ') ? cur : null);
  }
  // bỏ dòng trống thừa cuối
  while (out.length && !out[out.length - 1].trim()) { out.pop(); lineToBlock.pop(); }
  const blockToLines = {};
  lineToBlock.forEach((id, ln) => { if (id) (blockToLines[id] = blockToLines[id] || []).push(ln); });
  return { code: out.join('\n') + '\n', lineToBlock, blockToLines, orphans };
}

// ---------- Hộp công cụ ----------
const n = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
const t = v => ({ shadow: { type: 'text', fields: { TEXT: v } } });
export const CATEGORIES = {
  'Sự kiện': { colour: COLORS.event, contents: ['jc_on_start', 'jc_on_key', 'jc_on_collide', 'jc_on_click', 'jc_on_frame'] },
  'Hẹn giờ': { colour: COLORS.timer, contents: ['jc_every', 'jc_after'] },
  'Chuyển động': { colour: COLORS.motion, contents: [['jc_change_xy', { N: n(10) }], ['jc_set_xy', { N: n(0) }], 'jc_goto_random', ['jc_set_velocity', { VX: n(0), VY: n(3) }], 'jc_bounce', 'jc_keep_inside', ['jc_turn', { N: n(15) }], 'jc_get_xy'] },
  'Hiển thị': { colour: COLORS.looks, contents: ['jc_show_hide', ['jc_say', { TEXT: t('Xin chào!') }], ['jc_set_size', { N: n(100) }], 'jc_set_costume'] },
  'Trò chơi': { colour: COLORS.game, contents: [['jc_add_score', { N: n(10) }], ['jc_lose_life', { N: n(1) }], ['jc_set_lives', { N: n(3) }], 'jc_clone_random', ['jc_clone_xy', { X: n(240), Y: n(0) }], 'jc_delete', 'jc_game_over', 'jc_win', 'jc_score', 'jc_lives', 'jc_touching', 'jc_key_pressed'] },
  'Âm thanh': { colour: COLORS.sound, contents: ['jc_play_sound'] },
  'Điều kiện': { colour: '#5b80a5', contents: ['controls_if', ['controls_if', null, { mutation: { else: 1 } }], 'logic_compare', 'logic_operation', 'logic_negate', 'logic_boolean'] },
  'Vòng lặp': { colour: '#5ba55b', contents: [['controls_repeat_ext', { TIMES: n(10) }], 'controls_whileUntil', ['controls_for', { FROM: n(1), TO: n(10), BY: n(1) }]] },
  'Phép toán': { colour: '#5b67a5', contents: ['math_number', ['math_arithmetic', { A: n(1), B: n(1) }], ['math_random_int', { FROM: n(1), TO: n(10) }], 'text', ['text_join'], ['text_print', { TEXT: t('Xin chào') }]] },
  'Biến': { colour: '#a55b80', custom: 'VARIABLE' },
};

export function buildToolbox(allowed) {
  const names = allowed && allowed.length ? Object.keys(CATEGORIES).filter(c => allowed.includes(c)) : Object.keys(CATEGORIES);
  return {
    kind: 'categoryToolbox',
    contents: names.map(name => {
      const c = CATEGORIES[name];
      if (c.custom) return { kind: 'category', name, colour: c.colour, custom: c.custom };
      return {
        kind: 'category', name, colour: c.colour,
        contents: c.contents.map(item => {
          if (typeof item === 'string') return { kind: 'block', type: item };
          const [type, inputs, extra] = item;
          return { kind: 'block', type, ...(inputs ? { inputs } : {}), ...(extra || {}) };
        }),
      };
    }),
  };
}

export function blockLabel(type) {
  const d = defs.find(x => x.type === type);
  if (!d) return type;
  return d.message0.replace(/%\d/g, '…').replace(/\s+…\s*…?$/, '').replace(/\s+/g, ' ').trim();
}
