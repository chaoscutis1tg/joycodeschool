import { FINGER, FCOL, FNAME, keyOf, needShift } from './engine.js';
import { esc, hands } from './art.js';

const ROWS = [
  [['`', '~'], ['1', '!'], ['2', '@'], ['3', '#'], ['4', '$'], ['5', '%'], ['6', '^'], ['7', '&'], ['8', '*'], ['9', '('], ['0', ')'], ['-', '_'], ['=', '+'], ['Backspace', '', 2]],
  [['Tab', '', 1.5], ['q'], ['w'], ['e'], ['r'], ['t'], ['y'], ['u'], ['i'], ['o'], ['p'], ['[', '{'], [']', '}'], ['\\', '|', 1.5]],
  [['Caps Lock', '', 1.8], ['a'], ['s'], ['d'], ['f'], ['g'], ['h'], ['j'], ['k'], ['l'], [';', ':'], ["'", '"'], ['Enter', '', 2.2]],
  [['shiftL', '', 2.4], ['z'], ['x'], ['c'], ['v'], ['b'], ['n'], ['m'], [',', '<'], ['.', '>'], ['/', '?'], ['shiftR', '', 2.6]],
  [['Ctrl', '', 1.4], ['Alt', '', 1.4], ['space', '', 7.4], ['Alt', '', 1.4], ['Ctrl', '', 1.4]],
];

export function keyboardHTML({ withHands = true, compact = false } = {}) {
  const rows = ROWS.map(r => `<div class="kr">${r.map(([k, sh, w]) => {
    const f = FINGER[k];
    const label = k === 'shiftL' || k === 'shiftR' ? 'Shift' : k === 'space' ? 'Space' : k.length === 1 ? k.toUpperCase() : k;
    const col = f != null ? FCOL[f] : (k === 'shiftL' ? FCOL[0] : k === 'shiftR' ? FCOL[7] : null);
    return `<div class="k${f == null && k !== 'shiftL' && k !== 'shiftR' ? ' mod' : ''}${k === 'f' || k === 'j' ? ' bump' : ''}" data-k="${esc(k)}" style="flex:${w || 1};${col ? `--f:${col}` : ''}">${sh ? `<small>${esc(sh)}</small>` : ''}<b>${esc(label)}</b></div>`;
  }).join('')}</div>`).join('');
  return `<div class="kbd${compact ? ' compact' : ''}"><div class="kb">${rows}</div>${withHands ? hands(FCOL) : ''}</div>`;
}

/** Tô sáng phím kế tiếp + ngón tay tương ứng, trả về câu hướng dẫn. */
export function highlight(root, ch, hintEl) {
  if (!root) return;
  root.querySelectorAll('.next').forEach(e => e.classList.remove('next'));
  const k = keyOf(ch);
  if (!k) { if (hintEl) hintEl.textContent = ''; return; }
  const sel = x => root.querySelector(`.k[data-k="${CSS.escape(x)}"]`);
  sel(k)?.classList.add('next');
  root.querySelector(`.fg[data-f="${FINGER[k]}"]`)?.classList.add('next');
  let txt = `${FNAME[FINGER[k]]} · phím ${k === 'space' ? 'Space' : k.toUpperCase()}`;
  if (needShift(ch)) {
    const left = FINGER[k] < 4;
    sel(left ? 'shiftR' : 'shiftL')?.classList.add('next');
    root.querySelector(`.fg[data-f="${left ? 7 : 0}"]`)?.classList.add('next');
    txt += ` + Shift (út tay ${left ? 'phải' : 'trái'})`;
  }
  if (hintEl) hintEl.innerHTML = `<i style="background:${FCOL[FINGER[k]]}"></i>${esc(txt)}`;
}

export function flashKey(root, ch) {
  const k = keyOf(ch); if (!root || !k) return;
  const e = root.querySelector(`.k[data-k="${CSS.escape(k)}"]`); if (!e) return;
  e.classList.remove('bad'); void e.offsetWidth; e.classList.add('bad');
}

export function heatmap(root, keys) {
  const m = {}; (keys || []).forEach(r => { const t = Number(r.hits) + Number(r.errors); if (t >= 3) m[r.key_code] = Number(r.errors) / t; });
  root.querySelectorAll('.k').forEach(e => {
    const r = m[e.dataset.k];
    if (r != null) { e.style.setProperty('--f', `color-mix(in srgb,#ff3d5e ${Math.round(Math.min(1, r * 2.5) * 100)}%,#ffffff)`); e.title = `Sai ${Math.round(r * 100)}%`; e.classList.add('heat'); }
  });
}
