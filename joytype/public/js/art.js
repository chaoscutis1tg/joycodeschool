// Đồ họa vector dùng chung: logo, biểu tượng, đảo nổi, thú cưng, bối cảnh game, bàn tay.
let UID = 0;
const uid = () => 'a' + (++UID);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const CHAR = {
  joy: { name: 'Joy', role: 'Nhà thám hiểm nhí', img: '/assets/char/joy.webp', head: '/assets/char/joy-head.webp', color: '#ff9a3c' },
  mia: { name: 'Mia', role: 'Cô bạn hướng dẫn vui vẻ', img: '/assets/char/mia.webp', head: '/assets/char/mia-head.webp', color: '#ff5fa2' },
  botty: { name: 'Botty', role: 'Robot trợ lý thông minh', img: '/assets/char/botty.webp', head: '/assets/char/botty-head.webp', color: '#3fa2e8' },
};
/* ---------------- sprite animation (dải ảnh 128×128 cắt từ Sprite Sheet Joy, Mia, Botty) ---------------- */
const FR = { idle: 7, walk: 7, run: 7, jump: 6, fall: 4, land: 4, action: 6, success: 6, fail: 4, interact: 4, sit: 5 };
export const SPR = {
  joy: { ...FR }, mia: { ...FR }, botty: { ...FR, sit: 4 },
  fps: { idle: 8, walk: 10, run: 12, jump: 10, fall: 8, land: 10, action: 12, success: 10, fail: 7, interact: 6, sit: 5 },
};
export const ANIM_VI = { idle: 'Đứng', walk: 'Đi', run: 'Chạy', jump: 'Nhảy', fall: 'Rơi', land: 'Đáp đất', action: 'Thực hiện', success: 'Vui mừng', fail: 'Thất bại', interact: 'Tương tác', sit: 'Ngồi học' };
export const FACES = ['happy', 'laugh', 'excited', 'surprised', 'focus', 'think', 'confused', 'worried', 'sad', 'disappointed', 'victory', 'wink'];
export const FACE_VI = { happy: 'Vui vẻ', laugh: 'Cười tít', excited: 'Hào hứng', surprised: 'Ngạc nhiên', focus: 'Tập trung', think: 'Suy nghĩ', confused: 'Bối rối', worried: 'Lo lắng', sad: 'Buồn', disappointed: 'Thất vọng', victory: 'Chiến thắng', wink: 'Nháy mắt' };
export const faceImg = (c, code, size = 64) => `<img class="face" src="/assets/faces/${c}-${code}.webp" width="${size}" height="${size}" alt="${FACE_VI[code] || ''}" draggable="false">`;
/** Phần tử sprite; dùng setAnim để đổi tư thế. */
export const spriteHTML = (c, anim = 'idle', cls = '', attrs = '') => `<div class="spr ${cls}" data-ch="${c}" data-anim="${anim}" ${attrs}><i style="${animStyle(c, anim)}"></i></div>`;
function animStyle(c, anim, fps) {
  const n = (SPR[c] || SPR.joy)[anim] || 1, f = fps || SPR.fps[anim] || 8;
  return `background-image:url(/assets/sprites/${c}-${anim}.png);width:${n * 100}%;--n:${n};--d:${(n / f).toFixed(3)}s`;
}
export function setAnim(el, anim, { then = null, fps = 0 } = {}) {
  if (!el) return;
  const c = el.dataset.ch, i = el.firstElementChild;
  clearTimeout(el._t);
  i.setAttribute('style', animStyle(c, anim, fps));
  i.style.animation = 'none'; void i.offsetWidth; i.style.animation = '';
  el.dataset.anim = anim;
  if (then) { const n = (SPR[c] || SPR.joy)[anim] || 1, f = fps || SPR.fps[anim] || 8; el._t = setTimeout(() => setAnim(el, then), n / f * 1000 - 20); }
}
export function preloadSprites(c, anims = ['idle', 'run', 'jump', 'fail', 'success', 'action', 'interact']) {
  anims.forEach(a => { const im = new Image(); im.src = `/assets/sprites/${c}-${a}.png`; });
}
export const charImg = (c, cls = '') => `<img class="${cls}" src="${(CHAR[c] || CHAR.joy).img}" alt="${(CHAR[c] || CHAR.joy).name}" draggable="false">`;
export const headImg = (c, size = 44, cls = '') => `<img class="head ${cls}" src="${(CHAR[c] || CHAR.joy).head}" width="${size}" height="${size}" alt="" draggable="false">`;

export function logo(size = 'md') {
  const cols = ['#ff7a1a', '#ff4f9a', '#ffcf1f', '#3ccf6b', '#29a8ff', '#8b5cff', '#ff5050'];
  return `<span class="logo logo-${size}" aria-label="JOYTYPE">${[...'JOYTYPE'].map((c, i) => `<span style="--c:${cols[i]};--r:${(i % 2 ? 4 : -4)}deg">${c}</span>`).join('')}</span>`;
}

export const ICON = {
  star: (on = 1, cls = '') => `<svg viewBox="0 0 24 24" class="ico ${cls}" aria-hidden="true"><path d="M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.4l1.2-6.5-4.8-4.6 6.6-.9z" fill="${on ? '#ffc928' : '#dfe5f0'}" stroke="${on ? '#e39b00' : '#bfc8d8'}" stroke-width="1.4" stroke-linejoin="round"/>${on ? '<path d="M9 9.5l1.6-.3" stroke="#fff6c2" stroke-width="1.6" stroke-linecap="round"/>' : ''}</svg>`,
  coin: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffc928" stroke="#e39b00" stroke-width="1.6"/><circle cx="12" cy="12" r="6" fill="#ffdb5c" stroke="#e39b00" stroke-width="1.4"/><path d="M10.5 9.5h3M10.5 14.5h3M12 8v8" stroke="#c98200" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3" fill="#7d8aa6"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="#7d8aa6" stroke-width="2.6" fill="none"/><circle cx="12" cy="15.5" r="1.6" fill="#fff"/></svg>`,
  play: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.5" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.5" fill="currentColor"/></svg>`,
  heart: (on = 1) => `<svg viewBox="0 0 24 24" class="ico heart ${on ? '' : 'lost'}" aria-hidden="true"><path d="M12 21s-8.5-5.3-8.5-11.4A4.7 4.7 0 0 1 12 6.8a4.7 4.7 0 0 1 8.5 2.8C20.5 15.7 12 21 12 21z" fill="#ff3d5e" stroke="#c4123a" stroke-width="1.3"/><ellipse cx="8" cy="9.5" rx="1.8" ry="1.2" fill="#ffb3c1"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><circle cx="12" cy="13" r="8.5" fill="#fff" stroke="currentColor" stroke-width="2"/><path d="M12 8.5V13l3 2" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M9.5 2.8h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  target: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ff5a5a"/><circle cx="12" cy="12" r="7" fill="#fff"/><circle cx="12" cy="12" r="4" fill="#ff5a5a"/><circle cx="12" cy="12" r="1.6" fill="#fff"/></svg>`,
  bolt: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#2f8cff"/><path d="M13 4.5 7.5 13h4l-1 6.5L16.5 11h-4z" fill="#ffd84a" stroke="#fff" stroke-width=".8" stroke-linejoin="round"/></svg>`,
  check: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#2fbf60"/><path d="m7.5 12.3 3 3 6-6.3" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  fire: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M12 22c-4.4 0-7.5-3-7.5-7.2 0-3.6 2.6-5.6 3.7-8.8.5 2 1.6 3 2.6 3.4C10.8 6 12.6 3.6 15 2c-.4 3 1 4.8 2.4 6.6 1.3 1.7 2.1 3.4 2.1 5.9C19.5 19 16.4 22 12 22z" fill="#ff6a1a"/><path d="M12 22c-2.2 0-3.8-1.6-3.8-3.8 0-2.2 1.8-3.2 2.4-5.2 1 1.4 1.6 1.6 2.2 1.6 0-1.3.6-2.6 1.6-3.3.2 2.2 1.4 3.1 1.4 5.6 0 2.8-1.6 5.1-3.8 5.1z" fill="#ffc928"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.6 4.6-.1-2.2 2-1.6-2-3.4-2.4.8-1.8-1.1L15.8 3h-3.9l-.5 2.6-1.9 1-2.4-.8-2 3.4 2 1.6v2.2l-2 1.6 2 3.4 2.4-.8 1.9 1.1.5 2.6h3.9l.5-2.6 1.8-1.1 2.4.8 2-3.4z" fill="currentColor"/></svg>`,
  back: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="#ffc928" stroke="#e39b00" stroke-width="1.3"/><path d="M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M17 5h3v1.5A3.5 3.5 0 0 1 16.5 10" stroke="#e39b00" stroke-width="1.6" fill="none"/><path d="M10.5 13h3v4h-3z" fill="#e39b00"/><rect x="7.5" y="17" width="9" height="4" rx="1.5" fill="#8b5cff"/></svg>`,
  chart: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><rect x="3" y="12" width="4.5" height="9" rx="1.2" fill="#ff8a3d"/><rect x="9.75" y="7" width="4.5" height="14" rx="1.2" fill="#3fa2e8"/><rect x="16.5" y="3" width="4.5" height="18" rx="1.2" fill="#2fbf60"/></svg>`,
  pad: `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M6.5 7h11a4.5 4.5 0 0 1 4.3 5.7l-1.2 4.2a2.6 2.6 0 0 1-4.6.8L14.5 16h-5l-1.5 1.7a2.6 2.6 0 0 1-4.6-.8l-1.2-4.2A4.5 4.5 0 0 1 6.5 7z" fill="#8b5cff"/><path d="M7.5 10.2v3M6 11.7h3" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><circle cx="16" cy="10.8" r="1.1" fill="#ffd84a"/><circle cx="17.8" cy="12.6" r="1.1" fill="#4cd07a"/></svg>`,
  medal: (c = '#ffc928', g = 'star') => `<svg viewBox="0 0 64 64" class="medal" aria-hidden="true"><path d="M20 2h11l6 20H26zM44 2H33l-6 20h11z" fill="#ff5a7a"/><path d="M20 2h5l6 20h-5zM39 2h5l-6 20h-5z" fill="#ff8fa6"/><circle cx="32" cy="40" r="20" fill="${c}" stroke="#fff" stroke-width="4"/><circle cx="32" cy="40" r="14" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"/>${g === 'bolt' ? '<path d="M34 27 25 42h6l-2 11 10-16h-6z" fill="#fff"/>' : g === 'target' ? '<circle cx="32" cy="40" r="9" fill="#fff"/><circle cx="32" cy="40" r="5" fill="' + c + '"/><circle cx="32" cy="40" r="2" fill="#fff"/>' : g === 'key' ? '<rect x="22" y="32" width="20" height="16" rx="4" fill="#fff"/><path d="M26 37h4M32 37h4M26 42h12" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round"/>' : '<path d="M32 28l3.6 7.3 8 1.1-5.8 5.6 1.4 8L32 46.2l-7.2 3.8 1.4-8-5.8-5.6 8-1.1z" fill="#fff"/>'}</svg>`,
};

/* ---------------- thú cưng ---------------- */
export const PET = {
  cat: { name: 'Mèo Cam', c: '#ffad4d', e: 'tri' },
  dog: { name: 'Cún Sao', c: '#e9b072', e: 'flop' },
  bunny: { name: 'Thỏ Bông', c: '#ffffff', e: 'long' },
  panda: { name: 'Gấu Trúc', c: '#ffffff', e: 'round', ec: '#2b2b3a', patch: 1 },
  fox: { name: 'Cáo Lửa', c: '#ff7a33', e: 'tri', m: '#fff3e6' },
  dragon: { name: 'Rồng Xanh', c: '#4aa8ff', e: 'horn' },
};
export function pet(k, s = 64) {
  const a = PET[k] || PET.cat; let ears = '', extra = '';
  if (a.e === 'tri') ears = `<path d="M14 42L20 6L46 28Z" fill="${a.c}"/><path d="M86 42L80 6L54 28Z" fill="${a.c}"/><path d="M23 34L25 16L37 28Z" fill="#ffb3c8"/><path d="M77 34L75 16L63 28Z" fill="#ffb3c8"/>`;
  else if (a.e === 'round') ears = `<circle cx="22" cy="26" r="14" fill="${a.ec}"/><circle cx="78" cy="26" r="14" fill="${a.ec}"/>`;
  else if (a.e === 'long') ears = `<ellipse cx="35" cy="18" rx="10" ry="24" fill="${a.c}" stroke="#e6e6ef" stroke-width="2"/><ellipse cx="65" cy="18" rx="10" ry="24" fill="${a.c}" stroke="#e6e6ef" stroke-width="2"/><ellipse cx="35" cy="20" rx="4.5" ry="16" fill="#ffb3c8"/><ellipse cx="65" cy="20" rx="4.5" ry="16" fill="#ffb3c8"/>`;
  else if (a.e === 'flop') ears = `<ellipse cx="18" cy="52" rx="12" ry="24" fill="#b8763f" transform="rotate(15 18 52)"/><ellipse cx="82" cy="52" rx="12" ry="24" fill="#b8763f" transform="rotate(-15 82 52)"/>`;
  else { ears = `<path d="M30 30 22 6 42 26zM70 30 78 6 58 26z" fill="#ffd84a" stroke="#e3a500" stroke-width="2"/>`; extra = `<path d="M50 22 46 30h8z" fill="#7cd0ff"/>`; }
  const eyes = (a.patch ? `<ellipse cx="36" cy="55" rx="10" ry="12" fill="#2b2b3a" transform="rotate(-15 36 55)"/><ellipse cx="64" cy="55" rx="10" ry="12" fill="#2b2b3a" transform="rotate(15 64 55)"/>` : '') +
    `<ellipse cx="37" cy="55" rx="6.5" ry="7.5" fill="${a.patch ? '#fff' : '#1d2b4f'}"/><ellipse cx="63" cy="55" rx="6.5" ry="7.5" fill="${a.patch ? '#fff' : '#1d2b4f'}"/><circle cx="39" cy="52" r="2.6" fill="${a.patch ? '#1d2b4f' : '#fff'}"/><circle cx="65" cy="52" r="2.6" fill="${a.patch ? '#1d2b4f' : '#fff'}"/>`;
  return `<svg viewBox="0 0 100 100" width="${s}" height="${s}" class="pet" aria-hidden="true">${ears}<circle cx="50" cy="60" r="35" fill="${a.c}" stroke="rgba(0,0,0,.12)" stroke-width="2"/>${extra}${a.m ? `<ellipse cx="50" cy="75" rx="20" ry="13" fill="${a.m}"/>` : ''}${eyes}<ellipse cx="26" cy="70" rx="6.5" ry="4" fill="#ff8fb0" opacity=".85"/><ellipse cx="74" cy="70" rx="6.5" ry="4" fill="#ff8fb0" opacity=".85"/><path d="M46 66h8l-4 4z" fill="#1d2b4f"/><path d="M42 72q4 5 8 0q4 5 8 0" stroke="#1d2b4f" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>`;
}

/* ---------------- đảo nổi cho bản đồ thế giới ---------------- */
const cloud = (x, y, s = 1, o = 0.95) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}"><ellipse cx="0" cy="0" rx="60" ry="30"/><ellipse cx="45" cy="-18" rx="45" ry="34"/><ellipse cx="90" cy="4" rx="52" ry="26"/></g>`;
const palm = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0q14-70-6-130" stroke="#a8693a" stroke-width="14" fill="none" stroke-linecap="round"/><g fill="#36b85a"><ellipse cx="-38" cy="-130" rx="48" ry="14" transform="rotate(20 -6 -130)"/><ellipse cx="30" cy="-136" rx="48" ry="14" transform="rotate(-20 -6 -130)"/><ellipse cx="-20" cy="-152" rx="40" ry="12" transform="rotate(-42 -6 -130)"/><ellipse cx="18" cy="-116" rx="40" ry="12" transform="rotate(30 -6 -130)"/></g><circle cx="-10" cy="-124" r="8" fill="#8a5a2b"/><circle cx="3" cy="-121" r="8" fill="#8a5a2b"/></g>`;
const tree = (x, y, s = 1, c = '#3fbf5a') => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-6" y="-30" width="12" height="34" rx="4" fill="#9a6232"/><circle cx="0" cy="-48" r="30" fill="${c}"/><circle cx="-20" cy="-34" r="20" fill="${c}"/><circle cx="20" cy="-34" r="20" fill="${c}"/><circle cx="-8" cy="-58" r="12" fill="#fff" opacity=".18"/></g>`;
const mush = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 0q-2-16 0-20h18q2 4 0 20z" fill="#fff3dc" stroke="#d8b98a" stroke-width="2"/><path d="M-30-18q0-28 30-30 30 2 30 30z" fill="#ff4a4a" stroke="#c42020" stroke-width="2.5"/><circle cx="-14" cy="-30" r="6" fill="#fff"/><circle cx="10" cy="-36" r="7" fill="#fff"/><circle cx="20" cy="-24" r="4" fill="#fff"/></g>`;
function islandBase(id, top, top2, sideA, sideB) {
  return `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${top2}"/></linearGradient><linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sideA}"/><stop offset="1" stop-color="${sideB}"/></linearGradient></defs>
  <ellipse cx="200" cy="330" rx="120" ry="18" fill="rgba(30,80,140,.18)"/>
  <path d="M40 190 Q60 300 150 312 Q200 340 250 310 Q345 296 362 190 Z" fill="url(#${id}c)"/>
  <path d="M90 230 L110 300 M160 240 L170 318 M240 236 L232 318 M300 226 L286 296" stroke="rgba(0,0,0,.12)" stroke-width="6" stroke-linecap="round"/>
  <path d="M120 296 q-6 26 4 44 M262 298 q8 22 -2 40" stroke="#6b4a2a" stroke-width="4" fill="none" stroke-linecap="round"/>
  <ellipse cx="200" cy="188" rx="168" ry="52" fill="url(#${id}g)"/>
  <ellipse cx="200" cy="180" rx="150" ry="40" fill="rgba(255,255,255,.18)"/>`;
}
export function island(world) {
  const id = uid();
  const props = {
    1: palm(110, 190, 1) + `<g transform="translate(220 150)"><rect x="-34" y="-46" width="68" height="58" rx="14" fill="#7c5cff"/><rect x="-30" y="-50" width="60" height="50" rx="12" fill="#a68bff"/><text x="0" y="-16" font-family="Baloo 2,Nunito" font-weight="800" font-size="30" fill="#fff" text-anchor="middle">F</text></g>` + mush(295, 182, 1.1),
    2: `<path d="M110 190 L190 40 L270 190 Z" fill="#cfe7f7"/><path d="M190 40 L160 100 L180 92 L195 110 L215 92 L228 100 Z" fill="#fff"/><path d="M230 190 L290 90 L350 190Z" fill="#b5d8ef"/><path d="M290 90 L270 126 L290 120 L305 132 L312 120Z" fill="#fff"/><path d="M68 190 a34 30 0 0 1 68 0z" fill="#fff" stroke="#bcd8ec" stroke-width="3"/><path d="M92 190 a10 12 0 0 1 20 0z" fill="#8fbfe0"/>`,
    3: tree(110, 186, 1.1, '#2fae5a') + tree(185, 176, 1.4, '#3fbf5a') + tree(280, 186, 1.15, '#28a24e') + `<g fill="#ff6fb0"><circle cx="150" cy="196" r="7"/><circle cx="240" cy="200" r="6"/></g><g fill="#ffd23f"><circle cx="150" cy="196" r="3"/><circle cx="240" cy="200" r="2.5"/></g>`,
    4: `<g transform="translate(200 186)"><path d="M-80 -10 h160 l-26 34 h-108z" fill="#a8693a" stroke="#7a4520" stroke-width="3"/><rect x="-4" y="-120" width="8" height="112" fill="#7a4520"/><path d="M4 -112 q60 30 0 80z" fill="#fff" stroke="#d8e2ef" stroke-width="2"/><path d="M-4 -100 q-52 30 0 70z" fill="#ffe9a8"/><path d="M4 -120 l26 8 -26 8z" fill="#ff4a4a"/></g><path d="M50 200 q20-12 40 0 t40 0 M270 204 q20-12 40 0 t40 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    5: `<path d="M120 190 L200 60 L280 190Z" fill="#8a3a3a"/><path d="M176 98 h48 l-8 -20 h-32z" fill="#ff9d2e"/><path d="M190 80 q10 -30 0 -50 M206 78 q-8 -24 6 -44" stroke="#ff6a1a" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/><g transform="translate(300 190)"><rect x="-22" y="-84" width="44" height="84" fill="#c45050"/><path d="M-28 -84 h56 l-28 -36z" fill="#ffc53d"/><rect x="-8" y="-30" width="16" height="30" rx="8" fill="#5a2a2a"/></g>`,
    6: `<g transform="translate(200 186)"><path d="M0 -150 q26 30 22 100 h-44 q-4 -70 22 -100z" fill="#f2f5fb" stroke="#9aa8c8" stroke-width="3"/><circle cx="0" cy="-92" r="11" fill="#3fa2e8" stroke="#fff" stroke-width="3"/><path d="M-22 -50 l-18 34 22 -10zM22 -50 l18 34 -22 -10z" fill="#ff4a4a"/><path d="M-12 -40 h24 l-12 34z" fill="#ffc53d"/></g><g fill="#c39bff"><path d="M88 190 l12 -46 12 46z"/><path d="M300 190 l10 -38 10 38z"/></g><g fill="#fff"><circle cx="90" cy="90" r="3"/><circle cx="320" cy="70" r="2.5"/><circle cx="300" cy="120" r="2"/></g>`,
  };
  const pal = {
    1: ['#7fdc5a', '#4cb83c', '#c78a52', '#8c5a30'], 2: ['#f4fbff', '#cfe6f5', '#9fb7cc', '#6f879e'], 3: ['#5fd26a', '#2f9e45', '#b47b45', '#7a4f2a'],
    4: ['#ffe39b', '#f2c66d', '#5cb0d8', '#2d7fb0'], 5: ['#d8885a', '#b2583a', '#8a3d2d', '#5a2620'], 6: ['#a782ff', '#7350d8', '#4e3a9e', '#2e2366'],
  }[world];
  return `<svg viewBox="0 0 400 350" class="island-svg" aria-hidden="true">${islandBase(id, ...pal)}${props[world]}</svg>`;
}
export const castle = () => `<svg viewBox="0 0 400 350" class="island-svg" aria-hidden="true">${islandBase(uid(), '#7fdc5a', '#4cb83c', '#c78a52', '#8c5a30')}
<g transform="translate(200 190)"><rect x="-70" y="-90" width="140" height="90" fill="#fde3f0" stroke="#e7a6c8" stroke-width="3"/><rect x="-96" y="-120" width="40" height="120" fill="#fff0f7" stroke="#e7a6c8" stroke-width="3"/><rect x="56" y="-120" width="40" height="120" fill="#fff0f7" stroke="#e7a6c8" stroke-width="3"/><rect x="-24" y="-150" width="48" height="70" fill="#fff0f7" stroke="#e7a6c8" stroke-width="3"/><path d="M-102 -120 l26 -46 26 46zM50 -120 l26 -46 26 46zM-30 -150 l30 -54 30 54z" fill="#ff5fa2" stroke="#d0337a" stroke-width="3"/><path d="M-76 -166 v-22 l16 6 -16 6M76 -166 v-22 l16 6 -16 6M0 -204 v-26 l18 7 -18 7" stroke="#7a4520" stroke-width="2.5" fill="#ffc53d"/><path d="M-20 0 v-34 a20 20 0 0 1 40 0 v34z" fill="#8b5cff"/><circle cx="0" cy="-116" r="10" fill="#7cd0ff" stroke="#fff" stroke-width="3"/><g fill="#7cd0ff"><rect x="-84" y="-96" width="16" height="22" rx="8"/><rect x="68" y="-96" width="16" height="22" rx="8"/><rect x="-50" y="-66" width="16" height="20" rx="8"/><rect x="34" y="-66" width="16" height="20" rx="8"/></g></g>
${tree(80, 196, .8)}${tree(330, 196, .8, '#2fae5a')}</svg>`;

/* ---------------- bối cảnh game (viewBox 1600x900) ---------------- */
function bg(inner) { return `<svg class="bg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg>`; }
const sky = id => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fd0ff"/><stop offset="1" stop-color="#dff6ff"/></linearGradient></defs><rect width="1600" height="900" fill="url(#${id})"/>`;
const farCastle = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" opacity=".55"><rect x="-60" y="-80" width="120" height="80" fill="#cfd8f0"/><rect x="-80" y="-110" width="34" height="110" fill="#dfe6f7"/><rect x="46" y="-110" width="34" height="110" fill="#dfe6f7"/><path d="M-86 -110 l20 -40 20 40zM40 -110 l20 -40 20 40z" fill="#ff8fc0"/><rect x="-18" y="-130" width="36" height="60" fill="#dfe6f7"/><path d="M-24 -130 l24 -46 24 46z" fill="#ff8fc0"/></g>`;
export const SCENE = {
  adventure: () => { const s = uid(); return bg(`${sky(s)}<circle cx="1380" cy="140" r="70" fill="#ffe680" opacity=".6"/>${cloud(200, 120, 1.2)}${cloud(900, 90)}${cloud(1300, 260, .8, .8)}${farCastle(1200, 520, 1.6)}<path d="M0 560 q160-120 340-40 t360-30 380 20 320-40 200 10 V900H0z" fill="#9be07a"/><path d="M0 610 q240-90 520-10 t560-20 520 10 V900H0z" fill="#73c95a"/>${tree(120, 600, 1.6, '#4fb84a')}${tree(1480, 610, 1.4, '#3fa944')}`); },
  pond: () => { const s = uid(); return bg(`${sky(s)}${cloud(1100, 110, .9)}${cloud(260, 80, .7)}<path d="M0 330q200-120 420-40t460-30 420 10 300-40V420H0z" fill="#7ed957"/><path d="M0 360q300-60 600 0t600-10 400 0V440H0z" fill="#5cc244"/><rect y="400" width="1600" height="500" fill="#3fb0d6"/><g fill="none" stroke="#8fe0f5" stroke-width="8" opacity=".7"><ellipse cx="300" cy="560" rx="120" ry="20"/><ellipse cx="1250" cy="520" rx="150" ry="22"/><ellipse cx="800" cy="840" rx="180" ry="24"/></g><g stroke="#3f8f3a" stroke-width="12" stroke-linecap="round"><path d="M80 420v-170M110 420v-130M1520 420v-180M1490 420v-120"/></g><g fill="#a0612f"><rect x="70" y="230" width="22" height="70" rx="11"/><rect x="1510" y="220" width="22" height="70" rx="11"/></g><g fill="#ff8fc8"><circle cx="1350" cy="700" r="20"/><circle cx="210" cy="760" r="18"/></g>`); },
  factory: () => bg(`<rect width="1600" height="900" fill="#2f4a7c"/><g fill="#36548b">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<rect x="${i * 200 + 10}" y="20" width="180" height="560" rx="18"/>`).join('')}</g><g fill="#ffd23f" opacity=".9">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="${i * 200 + 100}" cy="60" r="14"/>`).join('')}</g><path d="M0 640H1600" stroke="#1e3157" stroke-width="16"/><g fill="#ff6b6b"><rect x="80" y="400" width="140" height="190" rx="16"/></g><g fill="#ffd23f"><circle cx="150" cy="450" r="22"/></g><path d="M110 520h80" stroke="#9fdcff" stroke-width="10" stroke-linecap="round"/><rect y="640" width="1600" height="260" fill="#25365e"/>`),
  race: () => { const s = uid(); return bg(`${sky(s)}${cloud(1250, 120, .8)}${cloud(300, 90, .7)}${farCastle(1300, 470, 1.3)}<path d="M0 520q200-140 400-40t420-60 420 30 360-40V900H0z" fill="#8ad86b"/><path d="M0 560q300-80 600 0t600-20 400 10V900H0z" fill="#6cc552"/>`); },
  space: () => { const s = uid(); return bg(`<defs><radialGradient id="${s}" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#3a2a8a"/><stop offset="1" stop-color="#0c0a2a"/></radialGradient></defs><rect width="1600" height="900" fill="url(#${s})"/><g fill="#fff">${Array.from({ length: 80 }, (_, i) => { const x = (i * 397) % 1600, y = (i * 233) % 900; return `<circle cx="${x}" cy="${y}" r="${1 + (i % 3)}" opacity="${0.4 + (i % 5) / 8}"/>`; }).join('')}</g><circle cx="1320" cy="200" r="90" fill="#ff8fb8"/><ellipse cx="1320" cy="200" rx="160" ry="30" fill="none" stroke="#ffd23f" stroke-width="12" transform="rotate(-18 1320 200)"/><circle cx="220" cy="680" r="60" fill="#7fe3b5" opacity=".8"/><ellipse cx="800" cy="900" rx="900" ry="90" fill="#3a2f7e"/>`); },
};

export const sprite = {
  frog: () => `<svg viewBox="0 0 120 100"><ellipse cx="60" cy="68" rx="42" ry="28" fill="#4cbf5e"/><ellipse cx="60" cy="74" rx="26" ry="16" fill="#c6f5b8"/><circle cx="36" cy="34" r="17" fill="#4cbf5e"/><circle cx="84" cy="34" r="17" fill="#4cbf5e"/><circle cx="36" cy="33" r="11" fill="#fff"/><circle cx="84" cy="33" r="11" fill="#fff"/><circle cx="38" cy="35" r="6" fill="#1d2b4f"/><circle cx="82" cy="35" r="6" fill="#1d2b4f"/><circle cx="40" cy="32" r="2" fill="#fff"/><circle cx="84" cy="32" r="2" fill="#fff"/><path d="M44 56q16 12 32 0" stroke="#1d2b4f" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="34" cy="52" rx="6" ry="4" fill="#ff8fa3"/><ellipse cx="86" cy="52" rx="6" ry="4" fill="#ff8fa3"/><ellipse cx="22" cy="92" rx="16" ry="7" fill="#3fae56"/><ellipse cx="98" cy="92" rx="16" ry="7" fill="#3fae56"/></svg>`,
  mushroom: () => `<svg viewBox="0 0 120 120"><ellipse cx="60" cy="112" rx="34" ry="6" fill="rgba(0,0,0,.2)"/><path d="M38 110q-4-30 2-40h40q6 10 2 40z" fill="#fff3dc" stroke="#d8b98a" stroke-width="3"/><path d="M44 92l8-6M76 92l-8-6" stroke="#1d2b4f" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="96" r="4" fill="#1d2b4f"/><circle cx="70" cy="96" r="4" fill="#1d2b4f"/><path d="M52 106q8-5 16 0" stroke="#1d2b4f" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M6 72q0-62 54-64 54 2 54 64z" fill="#ff4040" stroke="#c42020" stroke-width="4"/><circle cx="34" cy="44" r="11" fill="#fff"/><circle cx="72" cy="30" r="12" fill="#fff"/><circle cx="94" cy="58" r="8" fill="#fff"/><circle cx="54" cy="62" r="6" fill="#fff"/></svg>`,
  robot: () => `<svg viewBox="0 0 200 260"><ellipse cx="100" cy="252" rx="70" ry="8" fill="rgba(0,0,0,.25)"/><g class="rp" data-p="1"><rect x="60" y="180" width="26" height="60" rx="10" fill="#8a97b8"/><rect x="114" y="180" width="26" height="60" rx="10" fill="#8a97b8"/><rect x="50" y="230" width="44" height="18" rx="9" fill="#3fa2e8"/><rect x="106" y="230" width="44" height="18" rx="9" fill="#3fa2e8"/></g><g class="rp" data-p="2"><rect x="45" y="100" width="110" height="90" rx="24" fill="#eef3fb" stroke="#3fa2e8" stroke-width="5"/><circle cx="100" cy="140" r="16" fill="#7fe8ff"/><circle cx="100" cy="140" r="8" fill="#2fb6e8"/></g><g class="rp" data-p="3"><rect x="14" y="110" width="28" height="64" rx="14" fill="#cfd8ea"/><rect x="158" y="110" width="28" height="64" rx="14" fill="#cfd8ea"/><circle cx="28" cy="180" r="14" fill="#3fa2e8"/><circle cx="172" cy="180" r="14" fill="#3fa2e8"/></g><g class="rp" data-p="4"><rect x="50" y="30" width="100" height="74" rx="30" fill="#f5f8fd" stroke="#9fb3d6" stroke-width="5"/><rect x="36" y="56" width="16" height="24" rx="6" fill="#3fa2e8"/><rect x="148" y="56" width="16" height="24" rx="6" fill="#3fa2e8"/></g><g class="rp" data-p="5"><rect x="64" y="46" width="72" height="40" rx="16" fill="#14213d"/><path d="M80 66q6-8 12 0M108 66q6-8 12 0" stroke="#5ff0ff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M90 76q10 6 20 0" stroke="#5ff0ff" stroke-width="4" fill="none" stroke-linecap="round"/></g><g class="rp" data-p="6"><path d="M100 30V10" stroke="#9fb3d6" stroke-width="6"/><circle cx="100" cy="8" r="9" fill="#3fa2e8"/></g></svg>`,
  car: (col, head) => `<svg viewBox="0 0 200 120"><ellipse cx="100" cy="114" rx="88" ry="6" fill="rgba(0,0,0,.25)"/><path d="M8 86q0-24 26-28l30-26q10-8 26-8h34q14 0 22 10l18 24q26 4 26 28v8H8z" fill="${col}"/><path d="M8 86q0-24 26-28h150q16 4 16 28" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="4"/><path d="M70 38q8-6 20-6h30q10 0 16 8l14 20H58z" fill="#d9f6ff"/>${head ? `<image href="${head}" x="74" y="0" width="64" height="64"/>` : '<circle cx="104" cy="48" r="12" fill="#5b6b8f"/>'}<rect x="152" y="70" width="22" height="8" rx="4" fill="#fff" opacity=".7"/><circle cx="52" cy="96" r="18" fill="#1d2b4f"/><circle cx="52" cy="96" r="7" fill="#c9d3e6"/><circle cx="152" cy="96" r="18" fill="#1d2b4f"/><circle cx="152" cy="96" r="7" fill="#c9d3e6"/></svg>`,
  alien: (c, i) => `<svg viewBox="0 0 100 90"><path d="M30 22L20 6M70 22L80 6" stroke="${c}" stroke-width="5" stroke-linecap="round"/><circle cx="20" cy="6" r="6" fill="#ffd23f"/><circle cx="80" cy="6" r="6" fill="#ffd23f"/><path d="M10 60q0-44 40-44t40 44q0 14-12 14-6 0-8 8-4 6-10 0-4-6-10-6t-10 6q-6 6-10 0-2-8-8-8-12 0-12-14z" fill="${c}"/>${i % 2 ? `<circle cx="36" cy="46" r="10" fill="#fff"/><circle cx="64" cy="46" r="10" fill="#fff"/><circle cx="37" cy="48" r="5" fill="#1d2b4f"/><circle cx="63" cy="48" r="5" fill="#1d2b4f"/>` : `<circle cx="50" cy="44" r="14" fill="#fff"/><circle cx="51" cy="46" r="7" fill="#1d2b4f"/>`}<path d="M42 62q8 6 16 0" stroke="#1d2b4f" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg>`,
  rocket: () => `<svg viewBox="0 0 120 160"><path d="M60 6c26 20 30 60 20 100H40C30 66 34 26 60 6z" fill="#f2f5fb" stroke="#9aa8c8" stroke-width="4"/><path d="M60 6c10 8 16 18 19 30H41c3-12 9-22 19-30z" fill="#ff4a4a"/><circle cx="60" cy="62" r="14" fill="#3fa2e8" stroke="#fff" stroke-width="5"/><path d="M40 84 16 124l26-10zM80 84l24 40-26-10z" fill="#ff4a4a"/><path d="M46 106h28l-14 46z" fill="#ffc53d"/><path d="M52 108h16l-8 26z" fill="#fff3b0"/></svg>`,
};

/* ---------------- bàn tay hướng dẫn ngón ---------------- */
// Ngón 0..3 tay trái (út → trỏ), 4..7 tay phải (trỏ → út), 8 ngón cái. Tay phải là ảnh lật của tay trái.
export function hands(FCOL) {
  const SKIN = '#ffd6bd', EDGE = '#e7a37f';
  const geo = [[18, 62], [56, 36], [94, 26], [132, 42]]; // x trái của ngón, đỉnh ngón (út → trỏ)
  const hand = (side) => {
    const idx = side === 'L' ? [0, 1, 2, 3] : [7, 6, 5, 4];
    const fingers = geo.map(([x, top], i) => `<g class="fg" data-f="${idx[i]}"><rect x="${x}" y="${top}" width="34" height="${150 - top}" rx="17" fill="${SKIN}" stroke="${EDGE}" stroke-width="3"/><ellipse class="tip" cx="${x + 17}" cy="${top + 15}" rx="11" ry="12" fill="${FCOL[idx[i]]}" stroke="#fff" stroke-width="2"/></g>`).join('');
    const thumb = `<g class="fg" data-f="8"><g transform="rotate(52 178 150)"><rect x="161" y="78" width="34" height="96" rx="17" fill="${SKIN}" stroke="${EDGE}" stroke-width="3"/><ellipse class="tip" cx="178" cy="94" rx="11" ry="12" fill="${FCOL[8]}" stroke="#fff" stroke-width="2"/></g></g>`;
    const palm = `<path d="M16 120 Q14 196 54 222 L142 222 Q176 200 178 150 L176 120 Z" fill="${SKIN}" stroke="${EDGE}" stroke-width="3"/><path d="M19 118 H173" stroke="${SKIN}" stroke-width="10"/><path d="M60 180 q30 14 60 0" stroke="${EDGE}" stroke-width="2.5" fill="none" opacity=".6" stroke-linecap="round"/>`;
    const body = fingers + thumb + palm;
    return `<svg viewBox="0 0 230 230" class="hand hand-${side}" aria-hidden="true">${side === 'L' ? body : `<g transform="translate(230 0) scale(-1 1)">${body}</g>`}</svg>`;
  };
  return `<div class="hands">${hand('L')}${hand('R')}</div>`;
}
