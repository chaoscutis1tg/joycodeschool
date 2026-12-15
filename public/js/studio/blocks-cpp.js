// Bộ sinh C++ từ cùng bộ khối tiếng Việt (mục 9.1 đề án): cùng gọi Game SDK có hành vi giống Python.
// Khối không hỗ trợ ở C++ được báo rõ, không sinh code giả.
/* global Blockly */
import { HATS } from './blocks.js';

const O = { ATOMIC: 0, MEMBER: 2, FUNCTION_CALL: 2, UNARY: 3, MULTIPLICATIVE: 5, ADDITIVE: 6, RELATIONAL: 9, EQUALITY: 10, AND: 13, OR: 14, ASSIGN: 16, NONE: 99 };
const RESERVED = 'alignas,alignof,and,asm,auto,bool,break,case,catch,char,class,const,constexpr,continue,default,delete,do,double,else,enum,explicit,extern,false,float,for,friend,goto,if,inline,int,long,namespace,new,not,nullptr,operator,or,private,protected,public,return,short,signed,sizeof,static,struct,switch,template,this,throw,true,try,typedef,union,unsigned,using,virtual,void,volatile,while,main,std,string,vector,cout,cin,endl,Sprite,Run,OnKey,OnStart,OnCollide,OnClick,OnFrame,Every,After,AddScore,GetScore,LoseLife,GetLives,SetLives,Win,GameOver,PlaySound,RandomInt';
const KEY_VI = { left: 'trái', right: 'phải', up: 'lên', down: 'xuống', space: 'cách', a: 'A', d: 'D', w: 'W', s: 'S' };

let gen = null;
let st = null; // trạng thái một lần sinh
let labelOf = n => n;

function cmt(t) { return st.comments ? `  // ${t}` : ''; }
function uniq(base) { let n = base, i = 2; while (st.names.has(n)) n = `${base}_${i++}`; st.names.add(n); return n; }
function cstr(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"'; }
function num(b, name, order) { return gen.valueToCode(b, name, order ?? O.NONE) || '0'; }
function unsupported(b) { st.unsupported.add(b.type); return `/* Khối "${b.type}" chưa có ở C++ */\n`; }

function hat(b, sig, fname, reg, comment) {
  let body = gen.statementToCode(b, 'DO');
  st.regs.push({ id: b.id, line: reg + ';' + cmt(comment) });
  return `${st.comments ? `// ${comment}\n` : ''}void ${fname}(${sig}) {\n${body}}\n`;
}

function build() {
  gen = new Blockly.CodeGenerator('Cpp');
  gen.INDENT = '    ';
  gen.addReservedWords(RESERVED);
  gen.ORDER_OVERRIDES = [];
  gen.isInitialized = false;
  gen.init = function (ws) {
    Object.getPrototypeOf(this).init.call(this, ws);
    if (!this.nameDB_) this.nameDB_ = new Blockly.Names(this.RESERVED_WORDS_);
    else this.nameDB_.reset();
    this.nameDB_.setVariableMap(ws.getVariableMap());
    this.nameDB_.populateVariables(ws);
    this.isInitialized = true;
  };
  gen.scrub_ = function (block, code, thisOnly) {
    const next = block.nextConnection && block.nextConnection.targetBlock();
    return code + (next && !thisOnly ? this.blockToCode(next) : '');
  };
  gen.scrubNakedValue = line => line + ';\n';
  const f = gen.forBlock;

  f.jc_on_start = b => { const fn = uniq('khi_bat_dau'); return hat(b, '', fn, `OnStart(${fn})`, 'khi bắt đầu'); };
  f.jc_on_key = b => { const k = b.getFieldValue('KEY'); const fn = uniq(`khi_nhan_${k}`); return hat(b, '', fn, `OnKey("${k}", ${fn})`, `khi nhấn phím ${KEY_VI[k] || k}`); };
  f.jc_on_click = b => { const s = b.getFieldValue('SPRITE'); const fn = uniq(`khi_bam_${s}`); return hat(b, `Sprite& ${s}`, fn, `OnClick(${s}, ${fn})`, `khi bấm chuột vào ${labelOf(s)}`); };
  f.jc_on_collide = b => {
    const a = b.getFieldValue('A'), c = b.getFieldValue('B');
    const fn = uniq(`khi_${a}_cham_${c}`);
    return hat(b, a === c ? `Sprite& ${c}` : `Sprite& ${c}, Sprite& ${a}`, fn, `OnCollide(${a}, ${c}, ${fn})`, `khi ${labelOf(a)} chạm ${labelOf(c)}`);
  };
  f.jc_on_frame = b => { const fn = uniq('moi_khung_hinh'); return hat(b, '', fn, `OnFrame(${fn})`, 'mỗi khung hình'); };
  f.jc_every = b => { const s = +b.getFieldValue('SEC'); const fn = uniq(`moi_${String(s).replace('.', '_')}_giay`); return hat(b, '', fn, `Every(${s}, ${fn})`, `mỗi ${s} giây`); };
  f.jc_after = b => { const s = +b.getFieldValue('SEC'); const fn = uniq(`sau_${String(s).replace('.', '_')}_giay`); return hat(b, '', fn, `After(${s}, ${fn})`, `sau ${s} giây`); };

  f.jc_change_xy = b => {
    const s = b.getFieldValue('SPRITE'), ax = b.getFieldValue('AXIS'), n = num(b, 'N');
    return /^-\d/.test(n) ? `${s}.${ax} -= ${n.slice(1)};${cmt(`${labelOf(s)} dịch ${ax} thêm ${n}`)}\n` : `${s}.${ax} += ${n};${cmt(`${labelOf(s)} dịch ${ax} thêm ${n}`)}\n`;
  };
  f.jc_set_xy = b => { const s = b.getFieldValue('SPRITE'), ax = b.getFieldValue('AXIS'); return `${s}.${ax} = ${num(b, 'N')};${cmt(`${labelOf(s)} đặt ${ax}`)}\n`; };
  f.jc_goto_random = b => `${b.getFieldValue('SPRITE')}.GoRandom();${cmt(`${labelOf(b.getFieldValue('SPRITE'))} đến vị trí ngẫu nhiên`)}\n`;
  f.jc_set_velocity = b => { const s = b.getFieldValue('SPRITE'); return `${s}.vx = ${num(b, 'VX')};${cmt(`${labelOf(s)} vận tốc ngang`)}\n${s}.vy = ${num(b, 'VY')};${cmt('vận tốc dọc')}\n`; };
  f.jc_bounce = b => `${b.getFieldValue('SPRITE')}.Bounce();${cmt('nảy lại khi chạm biên')}\n`;
  f.jc_keep_inside = b => `${b.getFieldValue('SPRITE')}.KeepInside();${cmt(`${labelOf(b.getFieldValue('SPRITE'))} không ra khỏi sân khấu`)}\n`;
  f.jc_turn = b => `${b.getFieldValue('SPRITE')}.angle += ${num(b, 'N')};${cmt('xoay')}\n`;
  f.jc_get_xy = b => [`${b.getFieldValue('SPRITE')}.${b.getFieldValue('AXIS')}`, O.MEMBER];
  f.jc_show_hide = b => { const s = b.getFieldValue('SPRITE'), op = b.getFieldValue('OP'); return `${s}.${op === 'hide' ? 'Hide' : 'Show'}();${cmt(`${op === 'hide' ? 'ẩn' : 'hiện'} ${labelOf(s)}`)}\n`; };
  f.jc_say = b => `${b.getFieldValue('SPRITE')}.Say(${gen.valueToCode(b, 'TEXT', O.NONE) || '""'});${cmt(`${labelOf(b.getFieldValue('SPRITE'))} nói`)}\n`;
  f.jc_set_size = b => `${b.getFieldValue('SPRITE')}.size = ${num(b, 'N')};${cmt('đổi kích thước (%)')}\n`;
  f.jc_set_costume = b => `${b.getFieldValue('SPRITE')}.SetCostume(${cstr(b.getFieldValue('EMOJI'))});${cmt('đổi hình')}\n`;
  f.jc_add_score = b => { const n = num(b, 'N'); return `AddScore(${n});${cmt(`cộng điểm ${n}`)}\n`; };
  f.jc_lose_life = b => { const n = num(b, 'N'); return `LoseLife(${n});${cmt(`mất ${n} mạng`)}\n`; };
  f.jc_set_lives = b => `SetLives(${num(b, 'N')});${cmt('đặt số mạng')}\n`;
  f.jc_clone_random = b => `${b.getFieldValue('SPRITE')}.Clone();${cmt(`tạo bản sao ${labelOf(b.getFieldValue('SPRITE'))}`)}\n`;
  f.jc_clone_xy = b => `${b.getFieldValue('SPRITE')}.Clone(${num(b, 'X')}, ${num(b, 'Y')});${cmt(`tạo bản sao ${labelOf(b.getFieldValue('SPRITE'))}`)}\n`;
  f.jc_delete = b => `${b.getFieldValue('SPRITE')}.Delete();${cmt(`xóa ${labelOf(b.getFieldValue('SPRITE'))}`)}\n`;
  f.jc_game_over = () => `GameOver();${cmt('kết thúc game')}\n`;
  f.jc_win = () => `Win();${cmt('chiến thắng')}\n`;
  f.jc_score = () => ['GetScore()', O.FUNCTION_CALL];
  f.jc_lives = () => ['GetLives()', O.FUNCTION_CALL];
  f.jc_touching = b => [`${b.getFieldValue('A')}.Touching(${b.getFieldValue('B')})`, O.FUNCTION_CALL];
  f.jc_key_pressed = b => [`KeyPressed("${b.getFieldValue('KEY')}")`, O.FUNCTION_CALL];
  f.jc_play_sound = b => `PlaySound("${b.getFieldValue('SOUND')}");${cmt('phát âm thanh')}\n`;

  // ---- khối có sẵn của Blockly ----
  f.controls_if = b => {
    let n = 0, code = '';
    do {
      const cond = gen.valueToCode(b, 'IF' + n, O.NONE) || 'false';
      code += (n > 0 ? ' else ' : '') + `if (${cond}) {\n${gen.statementToCode(b, 'DO' + n)}}`;
      n++;
    } while (b.getInput('IF' + n));
    if (b.getInput('ELSE')) code += ` else {\n${gen.statementToCode(b, 'ELSE')}}`;
    return code + '\n';
  };
  const CMP = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
  f.logic_compare = b => { const op = CMP[b.getFieldValue('OP')]; const ord = op === '==' || op === '!=' ? O.EQUALITY : O.RELATIONAL; return [`${gen.valueToCode(b, 'A', ord) || '0'} ${op} ${gen.valueToCode(b, 'B', ord) || '0'}`, ord]; };
  f.logic_operation = b => { const and = b.getFieldValue('OP') === 'AND'; const ord = and ? O.AND : O.OR; return [`${gen.valueToCode(b, 'A', ord) || 'false'} ${and ? '&&' : '||'} ${gen.valueToCode(b, 'B', ord) || 'false'}`, ord]; };
  f.logic_negate = b => [`!${gen.valueToCode(b, 'BOOL', O.UNARY) || 'true'}`, O.UNARY];
  f.logic_boolean = b => [b.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false', O.ATOMIC];
  f.controls_repeat_ext = b => { const i = uniq('lan'); return `for (int ${i} = 0; ${i} < ${num(b, 'TIMES', O.RELATIONAL)}; ${i}++) {\n${gen.statementToCode(b, 'DO')}}\n`; };
  f.controls_whileUntil = b => { const until = b.getFieldValue('MODE') === 'UNTIL'; let c = gen.valueToCode(b, 'BOOL', until ? O.UNARY : O.NONE) || 'false'; return `while (${until ? '!' + c : c}) {\n${gen.statementToCode(b, 'DO')}}\n`; };
  f.controls_for = b => { const v = gen.getVariableName(b.getFieldValue('VAR')); return `for (${v} = ${num(b, 'FROM')}; ${v} <= ${num(b, 'TO', O.RELATIONAL)}; ${v} += ${num(b, 'BY')}) {\n${gen.statementToCode(b, 'DO')}}\n`; };
  f.math_number = b => { const n = Number(b.getFieldValue('NUM')); return [String(n), n < 0 ? O.UNARY : O.ATOMIC]; };
  f.math_arithmetic = b => {
    const op = b.getFieldValue('OP');
    if (op === 'POWER') return [`pow(${num(b, 'A')}, ${num(b, 'B')})`, O.FUNCTION_CALL];
    const map = { ADD: ['+', O.ADDITIVE], MINUS: ['-', O.ADDITIVE], MULTIPLY: ['*', O.MULTIPLICATIVE], DIVIDE: ['/', O.MULTIPLICATIVE] }[op];
    return [`${num(b, 'A', map[1])} ${map[0]} ${num(b, 'B', map[1] - 0.5)}`, map[1]];
  };
  f.math_random_int = b => [`RandomInt(${num(b, 'FROM')}, ${num(b, 'TO')})`, O.FUNCTION_CALL];
  f.text = b => [cstr(b.getFieldValue('TEXT')), O.ATOMIC];
  f.text_join = b => {
    const parts = [];
    for (let i = 0; b.getInput('ADD' + i); i++) parts.push(gen.valueToCode(b, 'ADD' + i, O.ADDITIVE) || '""');
    return [`string("")${parts.map(p => ' + ' + p).join('')}`, O.ADDITIVE];
  };
  f.text_print = b => `cout << ${gen.valueToCode(b, 'TEXT', O.NONE) || '""'} << endl;${cmt('in ra màn hình')}\n`;
  f.variables_get = b => [gen.getVariableName(b.getFieldValue('VAR')), O.ATOMIC];
  f.variables_set = b => `${gen.getVariableName(b.getFieldValue('VAR'))} = ${gen.valueToCode(b, 'VALUE', O.ASSIGN) || '0'};\n`;
  f.math_change = b => `${gen.getVariableName(b.getFieldValue('VAR'))} += ${num(b, 'DELTA')};\n`;
}

export function generateCpp(workspace, scene, options = {}) {
  if (!gen) build();
  st = { comments: options.comments !== false, names: new Set(), regs: [], unsupported: new Set(), lastName: '' };
  labelOf = name => { const s = (scene.sprites || []).find(x => x.name === name); return s ? (s.label || s.name) : name; };
  gen.STATEMENT_PREFIX = '//@%1\n';
  gen.init(workspace);
  // khối không có bộ sinh C++
  for (const b of workspace.getAllBlocks(false)) if (!gen.forBlock[b.type]) gen.forBlock[b.type] = blk => (blk.outputConnection ? ['0 /* chưa hỗ trợ */', O.ATOMIC] : unsupported(blk));
  const fns = [];
  for (const b of workspace.getTopBlocks(true)) {
    if (!b.isEnabled() || !HATS.has(b.type)) continue;
    let c = gen.blockToCode(b);
    if (Array.isArray(c)) c = c[0];
    fns.push(c);
  }
  gen.STATEMENT_PREFIX = null;
  // kiểu biến: biến được gán chữ thì là string, còn lại là double
  const strVars = new Set();
  for (const b of workspace.getAllBlocks(false)) {
    if (b.type === 'variables_set') {
      const v = b.getInputTargetBlock('VALUE');
      if (v && (v.type === 'text' || v.type === 'text_join')) strVars.add(b.getFieldValue('VAR'));
    }
  }
  const vars = Blockly.Variables.allUsedVarModels(workspace);
  const head = [
    '#include "joycoder.h"', '',
    ...(st.comments ? ['// Nhân vật trên sân khấu (tên trùng tên trong tab Nhân vật)'] : []),
    ...(scene.sprites || []).map(s => `Sprite ${s.name}("${s.name}");${cmt(s.label || s.name)}`),
  ];
  if (vars.length) {
    head.push('');
    for (const v of vars) head.push(strVars.has(v.getId()) ? `string ${gen.getVariableName(v.getId())} = "";` : `double ${gen.getVariableName(v.getId())} = 0;`);
  }
  const lines = [...head, ''];
  const lineToBlock = lines.map(() => null);
  lineToBlock.unshift(null);
  let cur = null;
  const pushRaw = (text, id) => {
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*\/\/@'(.*)'\s*$/);
      if (m) { cur = m[1]; continue; }
      lines.push(line);
      lineToBlock.push(line.trim() && !line.trim().startsWith('//') ? (id || cur) : null);
    }
  };
  for (const fn of fns) { pushRaw(fn.replace(/\n$/, '')); lines.push(''); lineToBlock.push(null); cur = null; }
  lines.push('int main() {'); lineToBlock.push(null);
  for (const r of st.regs) { lines.push('    ' + r.line); lineToBlock.push(r.id); }
  lines.push('    Run();', '    return 0;', '}');
  lineToBlock.push(null, null, null);
  const blockToLines = {};
  lineToBlock.forEach((id, ln) => { if (id) (blockToLines[id] = blockToLines[id] || []).push(ln); });
  return { code: lines.join('\n') + '\n', lineToBlock, blockToLines, unsupported: [...st.unsupported] };
}
