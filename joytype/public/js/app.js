import { api } from './api.js';
import { Typer, FCOL, FNAME, FINGER, strip, NFC } from './engine.js';
import { keyboardHTML, highlight, flashKey, heatmap } from './keyboard.js';
import { GAMES } from './games.js';
import { sfx, setSound } from './sound.js';
import { esc, logo, ICON, CHAR, PET, pet, charImg, headImg, island, castle, SCENE, sprite, spriteHTML, faceImg, FACES, FACE_VI, ANIM_VI, SPR } from './art.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view');
const S = { me: null, players: [], P: null, course: null, prog: {}, badges: [], world: 1, streak: 0 };
let session = null;

const BADGES = {
  first: ['Bước đầu tiên', 'Hoàn thành bài đầu tiên', '#2f8cff', 'star'],
  star3: ['Ba ngôi sao', 'Đạt 3 sao một bài', '#ffc928', 'star'],
  acc100: ['Không lỗi nào', 'Chính xác 100%', '#2fbf60', 'target'],
  wpm15: ['Tay nhanh', 'Đạt 15 WPM', '#ff8a1f', 'bolt'],
  wpm30: ['Tia chớp', 'Đạt 30 WPM', '#ff4f5e', 'bolt'],
  streak3: ['Chăm chỉ', 'Học 3 ngày liên tiếp', '#ff5fa2', 'star'],
  w1: ['Chúa đảo', 'Xong Đảo Bàn Phím', '#ffb020', 'key'],
  robot: ['Kỹ sư nhí', 'Hoàn thành 3 lượt Xưởng Robot', '#3fa2e8', 'key'],
  race: ['Tay đua', 'Thắng một cuộc đua', '#e0533f', 'bolt'],
  space: ['Phi hành gia', 'Bảo vệ vũ trụ thành công', '#7b4dff', 'target'],
};

/* ---------------- tiện ích giao diện ---------------- */
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2800); }
function modal(html, wide = false) { const b = $('#mbox'); b.className = 'mbox' + (wide ? ' wide' : ''); b.innerHTML = html; b._key = null; $('#modal').classList.add('on'); setTimeout(() => $('#mbox input,#mbox .btn')?.focus(), 60); }
function closeModal() { $('#modal').classList.remove('on'); }
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const level = xp => Math.floor(Math.sqrt((xp || 0) / 60)) + 1;
const lvlXp = l => (l - 1) * (l - 1) * 60;
const stars = (n, size = '') => [1, 2, 3].map(i => ICON.star(i <= n, size)).join('');
const lessonsOf = w => S.course.lessons.filter(l => Number(l.world_id) === w);
const done = id => (S.prog[id]?.s || 0) > 0;
function unlocked(w, n) { if (S.P?.unlock_all) return true; if (w === 1 && n === 1) return true; if (n > 1) return done(`${w}-${n - 1}`); return done(`${w - 1}-20`); }
const worldStars = w => lessonsOf(w).reduce((s, l) => s + (S.prog[l.id]?.s || 0), 0);
const worldDone = w => lessonsOf(w).filter(l => done(l.id)).length;
function currentLesson() { for (let w = 1; w <= 6; w++) for (const l of lessonsOf(w)) if (unlocked(w, l.num) && !done(l.id)) return l; return null; }
const gameName = g => S.course.games.find(x => x.code === g)?.name_vi || g;
const fmtTime = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function errMsg(e) { toast(e.message || 'Có lỗi xảy ra.'); }

/* ---------------- điều hướng ---------------- */
function renderNav() {
  const r = location.hash || '#/';
  const L = (h, t, match) => `<a href="${h}" class="${(match || (x => r.startsWith(h)))(r) ? 'on' : ''}">${t}</a>`;
  let links, right;
  if (S.me && S.P) {
    links = L('#/map', 'Trang chủ', x => x === '#/map') + L(`#/world/${S.world}`, 'Bài học', x => x.startsWith('#/world')) + L('#/games', 'Game') + '<a href="/heo-phu-ho/">🐷 Heo Phú Hộ</a>' + L('#/leaderboard', 'Bảng xếp hạng') + L('#/progress', 'Hồ sơ') + L('#/characters', 'Nhân vật');
    right = `<span class="pill">${ICON.coin} ${S.P.coins}</span>
      <div class="menu" id="menu"><button class="chip" id="mbtn" aria-haspopup="true">${headImg(S.P.character, 38)}<span><b>${esc(S.P.nickname)}</b><small>Cấp ${S.P.level} · ${ICON.star(1)} ${Object.values(S.prog).reduce((s, x) => s + x.s, 0)}</small></span></button>
      <div class="drop"><button data-a="settings">${ICON.gear} Cài đặt hồ sơ</button><button data-a="switch">Đổi người chơi</button>${S.me.user.role === 'admin' ? '<a href="#/admin">Quản trị nội dung</a>' : ''}<button data-a="logout">Đăng xuất</button></div></div>`;
  } else if (S.me) {
    links = L('#/', 'Trang chủ', x => x === '#/' || x === '') + L('#/guide', 'Hướng dẫn 10 ngón') + L('#/players', 'Chọn người chơi') + '<a href="/heo-phu-ho/">🐷 Heo Phú Hộ</a>';
    right = `<button class="btn ghost" data-a="logout">Đăng xuất</button>`;
  } else {
    links = L('#/', 'Trang chủ', x => x === '#/' || x === '') + L('#/guide', 'Hướng dẫn 10 ngón') + '<a href="/heo-phu-ho/">🐷 Heo Phú Hộ</a>';
    right = `<a class="btn ghost" href="#/login">Đăng nhập</a><a class="btn" href="#/register">Đăng ký</a>`;
  }
  $('#nav').innerHTML = `<div class="in"><a class="brand" href="${S.P ? '#/map' : '#/'}">${logo('sm')}</a><nav class="links">${links}</nav>${right}</div>`;
  $('#mbtn')?.addEventListener('click', e => { e.stopPropagation(); $('#menu').classList.toggle('open'); });
  $$('#nav [data-a]').forEach(b => b.addEventListener('click', async () => {
    const a = b.dataset.a;
    if (a === 'logout') { await api('/auth/logout', { method: 'POST' }).catch(() => {}); S.me = null; S.P = null; localStorage.removeItem('jt.player'); go('#/'); }
    if (a === 'switch') { S.P = null; localStorage.removeItem('jt.player'); go('#/players'); }
    if (a === 'settings') profileForm(S.P);
  }));
}
document.addEventListener('click', () => $('#menu')?.classList.remove('open'));

async function loadProgress() {
  const d = await api(`/progress?player=${S.P.id}`);
  S.P = d.player; S.prog = d.progress; S.badges = d.badges; S.streak = d.streak; S.world = d.current_world;
  setSound(S.P.sound);
  const i = S.players.findIndex(p => p.id === S.P.id); if (i >= 0) S.players[i] = S.P;
}

async function route() {
  stopSession();
  closeModal();
  const h = location.hash || '#/';
  const [, page, arg] = h.split('/');
  const needLogin = ['players', 'map', 'world', 'games', 'progress', 'characters', 'leaderboard', 'play', 'free', 'admin', 'weak'];
  const needPlayer = ['map', 'world', 'games', 'progress', 'characters', 'leaderboard', 'play', 'free', 'weak'];
  if (needLogin.includes(page) && !S.me) return go('#/login');
  if (needPlayer.includes(page) && !S.P) return go('#/players');
  renderNav();
  window.scrollTo(0, 0);
  try {
    if (!page) return viewLanding();
    if (page === 'login' || page === 'register') return S.me ? go(S.P ? '#/map' : '#/players') : viewAuth(page);
    if (page === 'guide') return viewGuide();
    if (page === 'players') return viewPlayers();
    if (page === 'map') return viewMap();
    if (page === 'world') return viewWorld(Number(arg) || S.world);
    if (page === 'games') return viewGames();
    if (page === 'progress') return viewProgress();
    if (page === 'characters') return viewCharacters();
    if (page === 'leaderboard') return viewLeaderboard();
    if (page === 'play') return startPlay({ lessonId: arg });
    if (page === 'free') return startPlay({ free: arg });
    if (page === 'weak') return startPlay({ weak: true });
    if (page === 'admin') return viewAdmin();
    viewLanding();
  } catch (e) { errMsg(e); }
}
window.addEventListener('hashchange', route);

/* ---------------- trang giới thiệu ---------------- */
const RAINBOW = [['#b48cff', '#b48cff', '#5aa9ff', '#4cd07a', '#ffc53d', '#ffc53d', '#ffc53d', '#ffc53d', '#4cd07a', '#5aa9ff', '#b48cff', '#b48cff'], ['#b48cff', '#5aa9ff', '#4cd07a', '#ffc53d', '#ffc53d', '#ffc53d', '#ffc53d', '#4cd07a', '#5aa9ff', '#b48cff', '#b48cff'], ['#b48cff', '#5aa9ff', '#4cd07a', '#ffc53d', '#ffc53d', '#ffc53d', '#ffc53d', '#4cd07a', '#5aa9ff', '#b48cff']];
function heoBanner() {
  return `<div class="panel row" style="margin-top:18px;background:linear-gradient(135deg,#fff5d6 0%,#ffe3a3 100%);border:3px solid #ffc83d">
    <img src="/heo-phu-ho/img/mascot.webp" alt="Heo Phú Hộ" style="height:130px;width:auto;flex:none;filter:drop-shadow(0 6px 6px rgba(0,0,0,.18))">
    <div style="flex:1;min-width:220px">
      <div style="margin-bottom:4px"><span class="ribbon small" style="background:linear-gradient(180deg,#e0242d,#b51018)">BẢN MỚI VER 2.1 · GIỌNG ĐỌC ĐA TRÌNH DUYỆT</span></div>
      <h2 style="margin:4px 0;color:#9e0f15">Heo Phú Hộ – Bàn cờ tài chính cho trẻ em</h2>
      <p style="font-weight:700;color:#5a280c;margin:4px 0 12px">Tung xúc xắc, quản lý tiền tiêu vặt, mua tài sản sinh lời, nghe cô quản trò dẫn chuyện tiếng Việt và mở phòng chơi Online cùng bạn bè!</p>
      <a class="btn" href="/heo-phu-ho/" style="background:linear-gradient(180deg,#ffcf40,#f5a600);color:#4a2100">${ICON.play} Chơi Heo Phú Hộ ngay</a>
    </div>
  </div>`;
}
function gameCards(link) {
  const art = { g1: ['adventure', `<img class="spr" src="${CHAR.joy.img}" alt="" style="width:20%">`, 'asdf'], g2: ['pond', `<span class="spr">${sprite.frog()}</span>`, 'f j'], g3: ['factory', `<img class="spr" src="${CHAR.botty.img}" alt="" style="width:22%">`, 'robot'], g4: ['race', `<span class="spr" style="width:46%">${sprite.car('#ff4f5e', CHAR.joy.head)}</span>`, 'racing'], g5: ['space', `<span class="spr" style="width:16%">${sprite.rocket()}</span>`, 'planet'] };
  return `<div class="games">${S.course.games.map(g => { const [sc, spr, w] = art[g.code]; return `<${link ? `a href="#/free/${g.code}"` : 'div'} class="gcard" style="text-decoration:none;color:inherit"><div class="art">${SCENE[sc]()}<span class="ttl ribbon small">${esc(g.name_vi)}</span><span class="word">${w}</span>${spr}</div><div class="tx"><b>${esc(g.name_vi)}</b><small>${esc(g.name_en)} · ${esc(g.skill)}</small></div></${link ? 'a' : 'div'}>`; }).join('')}</div>`;
}
function fingerGuide() {
  const lg = [[0, 'Ngón út', 'Phím tím'], [1, 'Ngón áp út', 'Phím xanh dương'], [2, 'Ngón giữa', 'Phím xanh lá'], [3, 'Ngón trỏ', 'Phím vàng'], [8, 'Ngón cái', 'Phím Space']];
  return `<div class="guide"><div class="steps">${['Tư thế ngồi đúng: lưng thẳng, mắt nhìn màn hình', 'Đặt tay lên hàng cơ sở, ngón trỏ chạm gờ F và J', 'Gõ hàng cơ sở A S D F – J K L ;', 'Luyện các hàng phím trên và dưới', 'Tăng tốc độ và độ chính xác'].map((t, i) => `<div><span>${i + 1}</span>${t}</div>`).join('')}</div>
  <div class="panel">${keyboardHTML()}<div class="flegend">${lg.map(([f, n, k]) => `<div><i style="background:${FCOL[f]}"></i>${n}: ${k}</div>`).join('')}</div><p class="muted" style="margin:10px 0 0;font-size:14px">Trình duyệt không biết được bạn dùng ngón nào. JOYTYPE hướng dẫn ngón chuẩn theo từng phím và đo lỗi theo vị trí phím.</p></div></div>`;
}
function viewLanding() {
  const cta = S.me ? (S.P ? '#/map' : '#/players') : '#/register';
  view.innerHTML = `<div class="wrap">
  <section class="hero">
    <div class="bgart">${island(1).replace('class="island-svg"', 'class="island-svg" style="left:-4%;top:14%;width:20%;opacity:.9"')}${castle().replace('class="island-svg"', 'class="island-svg" style="right:-3%;top:8%;width:22%;opacity:.9"')}</div>
    ${logo('xl')}
    <div class="tag"><span class="ribbon pink">Luyện gõ 10 ngón – Học vui như chơi!</span></div>
    <div class="stagebox">${charImg('joy', 'c joy')}${charImg('botty', 'c botty')}${charImg('mia', 'c mia')}<div class="rainbowkb">${RAINBOW.map(r => `<div>${r.map(c => `<i style="background:${c}"></i>`).join('')}</div>`).join('')}</div></div>
    <a class="btn big" href="${cta}">${ICON.play} Bắt đầu hành trình</a>
    <div class="feats"><div>${ICON.target}Học đúng thật nhanh</div><div>${ICON.pad}Nhiều game cực vui</div><div>${ICON.chart}Theo dõi tiến bộ</div><div>${ICON.trophy}Nhận phần thưởng</div></div>
  </section>
  <section class="sec"><div class="head"><span class="ribbon">Chọn thế giới để khám phá</span></div>
    <div class="map">${mapIsles(true)}</div></section>
  <section class="sec"><div class="head"><span class="ribbon">Nhân vật & Bạn đồng hành</span></div>
    <div class="charcards">${Object.entries(CHAR).map(([k, c]) => `<div class="card charcard">${charImg(k)}<div><span class="ribbon" style="background:linear-gradient(180deg,${c.color},${c.color})">${c.name}</span></div><p class="muted" style="font-weight:800;margin:8px 0 0">${c.role}</p></div>`).join('')}</div>
    <div class="panel" style="margin-top:16px"><div class="center"><span class="ribbon small">Thú cưng đồng hành</span></div><div class="row" style="justify-content:center;margin-top:12px">${Object.entries(PET).map(([k, p]) => `<div class="center">${pet(k, 78)}<div style="font-weight:800">${p.name}</div></div>`).join('')}</div></div></section>
  <section class="sec"><div class="head"><span class="ribbon">Các mini game rèn luyện</span></div>${gameCards(false)}${heoBanner()}</section>
  <section class="sec"><div class="head"><span class="ribbon">Hướng dẫn gõ 10 ngón</span></div>${fingerGuide()}</section>
  <div class="center" style="margin-top:30px"><a class="btn big" href="${cta}">${ICON.play} ${S.me ? 'Vào học ngay' : 'Tạo tài khoản miễn phí'}</a></div>
  <p class="foot">JOYTYPE · Gõ 10 ngón – Chơi vui mỗi ngày · Thành viên hệ sinh thái JOYCODER</p></div>`;
}
function viewGuide() { view.innerHTML = `<div class="wrap"><div class="center" style="margin-bottom:16px"><span class="sign">Hướng dẫn gõ 10 ngón</span></div>${fingerGuide()}</div>`; }

/* ---------------- đăng nhập / đăng ký ---------------- */
function viewAuth(mode) {
  const reg = mode === 'register';
  view.innerHTML = `<div class="wrap"><div class="card authbox">
    <div class="side"><div class="bubble">${reg ? 'Tài khoản dành cho phụ huynh hoặc giáo viên. Sau đó bạn tạo hồ sơ riêng cho từng bé nhé!' : 'Chào mừng trở lại! Đăng nhập để tiếp tục hành trình gõ phím.'}</div>${charImg(reg ? 'mia' : 'joy')}</div>
    <form id="af" novalidate><div style="margin-bottom:10px">${logo('md')}</div><h2>${reg ? 'Đăng ký tài khoản' : 'Đăng nhập'}</h2>
    ${reg ? '<div class="fld"><label for="an">Tên phụ huynh / giáo viên</label><input class="inp" id="an" autocomplete="name" maxlength="80"></div>' : ''}
    <div class="fld"><label for="ae">Email</label><input class="inp" id="ae" type="email" autocomplete="email"></div>
    <div class="fld"><label for="ap">Mật khẩu${reg ? ' (ít nhất 8 ký tự)' : ''}</label><input class="inp" id="ap" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}"></div>
    <p class="err" id="aerr"></p>
    <button class="btn big" style="width:100%" type="submit">${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
    <p class="center" style="font-weight:700">${reg ? 'Đã có tài khoản? <a href="#/login">Đăng nhập</a>' : 'Chưa có tài khoản? <a href="#/register">Đăng ký miễn phí</a>'}</p></form></div></div>`;
  $('#af').addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('#af button[type=submit]'); btn.disabled = true; $('#aerr').textContent = '';
    try {
      await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body: { email: $('#ae').value, password: $('#ap').value, display_name: $('#an')?.value } });
      S.me = await api('/auth/me'); S.players = S.me.players; go('#/players');
    } catch (err) { $('#aerr').textContent = err.message; btn.disabled = false; }
  });
}

/* ---------------- chọn hồ sơ ---------------- */
function viewPlayers() {
  S.players = S.me.players;
  view.innerHTML = `<div class="wrap"><div class="center"><span class="sign">Ai đang chơi hôm nay?</span></div>
    <div class="plist">${S.players.map(p => `<button class="pcard" data-id="${p.id}">${headImg(p.character, 110)}<b>${esc(p.nickname)}</b><span class="muted" style="font-weight:800">Cấp ${p.level} · ${ICON.coin} ${p.coins}${p.has_pin ? ' · có PIN' : ''}</span></button>`).join('')}
    <button class="pcard" id="newp"><span class="plus">+</span><b>Thêm hồ sơ</b><span class="muted" style="font-weight:800">Mỗi bé một hồ sơ riêng</span></button></div>
    <p class="center" style="font-weight:800;color:#2e4a7a">Tài khoản: ${esc(S.me.user.name)} (${esc(S.me.user.email)}) · Hồ sơ chỉ hiện biệt danh trên bảng xếp hạng.</p></div>`;
  $('#newp').onclick = () => profileForm(null);
  $$('.pcard[data-id]').forEach(b => b.onclick = () => { const p = S.players.find(x => x.id === Number(b.dataset.id)); p.has_pin && sessionStorage.getItem('jt.unlocked') !== String(p.id) ? pinPad(p) : selectPlayer(p); });
}
async function selectPlayer(p) {
  S.P = p; localStorage.setItem('jt.player', String(p.id)); sessionStorage.setItem('jt.unlocked', String(p.id));
  try { await loadProgress(); sfx('pop'); go('#/map'); } catch (e) { errMsg(e); }
}
function pinPad(p) {
  let v = '';
  modal(`<div class="center">${headImg(p.character, 100)}<h2>Chào ${esc(p.nickname)}!</h2><p class="muted" style="font-weight:800;margin:4px 0">Nhập mã PIN 4 số</p><div class="dots" id="dots"><i></i><i></i><i></i><i></i></div>
  <div class="pad3">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="x">Xóa</button><button data-n="0">0</button><button data-n="c">Hủy</button></div>
  <p class="muted" style="font-size:14px;font-weight:700;margin-top:14px">Quên PIN? Phụ huynh đăng nhập tài khoản, mở hồ sơ rồi đặt lại trong Cài đặt hồ sơ (cần mã PIN cũ), hoặc xóa và tạo lại hồ sơ.</p></div>`);
  const draw = () => $$('#dots i').forEach((e, i) => e.classList.toggle('f', i < v.length));
  const press = async n => {
    if (n === 'c') return closeModal();
    if (n === 'x') { v = v.slice(0, -1); return draw(); }
    if (v.length >= 4) return; v += n; draw(); sfx('tick');
    if (v.length === 4) {
      try { await api(`/players/${p.id}/unlock`, { method: 'POST', body: { pin: v } }); closeModal(); selectPlayer(p); }
      catch (e) { const d = $('#dots'); d.classList.remove('bad'); void d.offsetWidth; d.classList.add('bad'); sfx('err'); v = ''; draw(); if (e.status === 429) toast(e.message); }
    }
  };
  $('#mbox').onclick = e => { const b = e.target.closest('[data-n]'); if (b) press(b.dataset.n); };
  $('#mbox')._key = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('x'); };
}
function profileForm(edit) {
  const p = edit || { character: 'joy', lang: 'vi', accent: true, mode: 'kids', sound: true, unlock_all: false };
  const st = { character: p.character, lang: p.lang, accent: p.accent, mode: p.mode, sound: p.sound, unlock_all: p.unlock_all };
  const og = (k, opts) => `<div class="opts" data-g="${k}">${opts.map(([v, l]) => `<button type="button" class="opt ${String(st[k]) === String(v) ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
  modal(`<h2>${edit ? 'Cài đặt hồ sơ' : 'Tạo hồ sơ người chơi'}</h2>
  <div class="fld"><label for="fn">Biệt danh (hiện trên bảng xếp hạng, không dùng tên thật)</label><input class="inp" id="fn" maxlength="24" value="${esc(p.nickname || '')}" placeholder="Ví dụ: Bin Siêu Tốc"></div>
  <div class="fld"><span class="lb">Nhân vật</span><div class="opts" data-g="character">${Object.entries(CHAR).map(([k, c]) => `<button type="button" class="opt ${st.character === k ? 'on' : ''}" data-v="${k}"><img src="${c.head}" alt="">${c.name}</button>`).join('')}</div></div>
  <div class="fld"><span class="lb">Ngôn ngữ nội dung</span>${og('lang', [['vi', 'Tiếng Việt'], ['en', 'Tiếng Anh']])}</div>
  <div class="fld"><span class="lb">Gõ tiếng Việt</span>${og('accent', [['true', 'Có dấu (Telex / VNI)'], ['false', 'Không dấu']])}</div>
  <div class="fld"><span class="lb">Chế độ</span>${og('mode', [['kids', 'Kids 5–10 tuổi'], ['student', 'Student 11–18'], ['pro', 'Pro người lớn']])}</div>
  ${edit ? `<div class="fld"><span class="lb">Âm thanh</span>${og('sound', [['true', 'Bật'], ['false', 'Tắt']])}</div><div class="fld"><span class="lb">Mở khóa tất cả bài (dành cho giáo viên, phụ huynh)</span>${og('unlock_all', [['false', 'Không'], ['true', 'Có']])}</div>` : ''}
  <div class="fld"><label for="fp">${edit ? (edit.has_pin ? 'Đổi mã PIN (để trống nếu giữ nguyên, nhập 0000 rồi xóa trắng để bỏ PIN)' : 'Đặt mã PIN 4 số (không bắt buộc)') : 'Mã PIN 4 số để mở hồ sơ (không bắt buộc)'}</label><input class="inp" id="fp" inputmode="numeric" maxlength="4" autocomplete="off"></div>
  ${edit && edit.has_pin ? '<label style="font-weight:700;display:flex;gap:8px;align-items:center"><input type="checkbox" id="nopin"> Bỏ mã PIN của hồ sơ này</label>' : ''}
  <p class="err" id="ferr"></p>
  <div class="mact">${edit ? '<button class="btn red" id="fdel" style="margin-right:auto">Xóa hồ sơ</button>' : ''}<button class="btn ghost" id="fc">Hủy</button><button class="btn" id="fok">${edit ? 'Lưu' : 'Tạo hồ sơ'}</button></div>`);
  $$('#mbox .opts').forEach(g => g.onclick = e => { const b = e.target.closest('.opt'); if (!b) return; const v = b.dataset.v; st[g.dataset.g] = v === 'true' ? true : v === 'false' ? false : v; $$('.opt', g).forEach(x => x.classList.toggle('on', x === b)); });
  $('#fc').onclick = closeModal;
  if (edit) $('#fdel').onclick = () => {
    modal(`<h2>Xóa hồ sơ ${esc(edit.nickname)}?</h2><p>Toàn bộ tiến độ, sao, xu và huy hiệu của hồ sơ này sẽ bị xóa vĩnh viễn và không khôi phục được.</p><div class="mact"><button class="btn ghost" id="dn">Giữ lại</button><button class="btn red" id="dy">Xóa vĩnh viễn</button></div>`);
    $('#dn').onclick = closeModal;
    $('#dy').onclick = async () => { try { await api(`/players/${edit.id}`, { method: 'DELETE' }); S.me = await api('/auth/me'); S.players = S.me.players; S.P = null; localStorage.removeItem('jt.player'); closeModal(); go('#/players'); } catch (e) { errMsg(e); } };
  };
  $('#fok').onclick = async () => {
    const body = { nickname: $('#fn').value, ...st };
    const pin = $('#fp').value.trim();
    if (pin) body.pin = pin;
    if ($('#nopin')?.checked) body.pin = '';
    try {
      if (edit) { const r = await api(`/players/${edit.id}`, { method: 'PATCH', body }); S.P = r.player; setSound(S.P.sound); closeModal(); toast('Đã lưu cài đặt'); route(); }
      else { const r = await api('/players', { method: 'POST', body }); S.me = await api('/auth/me'); S.players = S.me.players; closeModal(); selectPlayer(r.player); }
    } catch (e) { $('#ferr').textContent = e.message; }
  };
}

/* ---------------- bản đồ thế giới ---------------- */
const ISLE_POS = [[16, 30], [50, 22], [84, 30], [18, 76], [50, 80], [82, 74]];
function mapIsles(preview) {
  const paths = `<svg class="paths" viewBox="0 0 100 56.25" preserveAspectRatio="none" aria-hidden="true">${[[0, 1], [1, 2], [2, 5], [5, 4], [4, 3]].map(([a, b]) => { const [x1, y1] = ISLE_POS[a], [x2, y2] = ISLE_POS[b]; return `<path d="M${x1} ${y1 * .5625} Q50 ${28} ${x2} ${y2 * .5625}" fill="none" stroke="#fff6a8" stroke-width=".6" stroke-dasharray="1 1.6" stroke-linecap="round" opacity=".9"/>`; }).join('')}</svg>`;
  const hubImg = S.P ? `<div class="you">${headImg(S.P.character, 80)}</div>` : '';
  return `<div class="waves"></div>${preview ? '' : '<div class="title"><span class="sign">Hành trình chinh phục 10 ngón</span></div>'}<div class="isles">${paths}
  <div class="isle hub" style="left:50%;top:50%">${castle()}</div>
  ${S.course.worlds.map((w, i) => {
    const id = Number(w.id), lock = !preview && !unlocked(id, 1);
    const cur = !preview && S.P && id === S.world;
    return `<${preview ? 'div' : 'button'} class="isle ${lock ? 'lock' : ''}" data-w="${id}" style="left:${ISLE_POS[i][0]}%;top:${ISLE_POS[i][1]}%" aria-label="${esc(w.name_vi)}${lock ? ' (đang khóa)' : ''}">${island(id)}${cur ? hubImg : ''}
      <span class="lbl"><b>${id}. ${esc(w.name_vi)}</b><span>${lock ? ICON.lock + ' Khóa' : preview ? esc(w.level) : `${ICON.star(1)} ${worldStars(id)}/60`}</span></span></${preview ? 'div' : 'button'}>`;
  }).join('')}</div>`;
}
function viewMap() {
  const cl = currentLesson();
  view.innerHTML = `<div class="wrap">
  <div class="grid2" style="margin-bottom:18px;align-items:stretch">
    <div class="panel row" style="flex-wrap:nowrap">${charImg(S.P.character, '')}<div><h2 style="font-size:clamp(24px,3vw,34px)">Chào ${esc(S.P.nickname)}!</h2><p style="font-weight:800;margin:4px 0 12px">${cl ? `Bài tiếp theo: ${esc(cl.title_vi)} (Thế giới ${cl.world_id})` : 'Bạn đã hoàn thành tất cả 120 bài. Tuyệt vời!'}</p>
      ${cl ? `<a class="btn" href="#/play/${cl.id}">${ICON.play} Học tiếp</a>` : ''} <a class="btn blue" href="#/games">Chơi tự do</a> <a class="btn" href="/heo-phu-ho/" style="background:linear-gradient(180deg,#ffcf40,#f5a600);color:#4a2100">🐷 Heo Phú Hộ</a></div></div>
    <div class="panel"><div class="slist">
      <div>${ICON.check} Bài học đã xong <b>${Object.values(S.prog).filter(x => x.s > 0).length}/120</b></div>
      <div>${ICON.star(1)} Sao đã nhận <b>${Object.values(S.prog).reduce((s, x) => s + x.s, 0)}</b></div>
      <div>${ICON.fire} Chuỗi ngày học <b>${S.streak} ngày</b></div>
      <div>${ICON.coin} Xu <b>${S.P.coins}</b></div></div></div>
  </div>
  <div class="map" id="map">${mapIsles(false)}</div></div>`;
  $('.panel.row img').style.cssText = 'height:150px;width:auto;flex:none;filter:drop-shadow(0 6px 6px rgba(0,0,0,.18))';
  $$('#map .isle[data-w]').forEach(b => b.onclick = () => { const w = Number(b.dataset.w); if (!unlocked(w, 1)) return toast('Hoàn thành bài 20 của thế giới trước để mở khóa nhé!'); go(`#/world/${w}`); });
}

/* ---------------- danh sách bài ---------------- */
function viewWorld(w) {
  if (!unlocked(w, 1)) { toast('Thế giới này đang khóa.'); w = S.world; }
  const W = S.course.worlds.find(x => Number(x.id) === w);
  const ls = lessonsOf(w); const cur = ls.find(l => unlocked(w, l.num) && !done(l.id)) || ls[0];
  view.innerHTML = `<div class="wrap"><div class="course">
  <nav class="wtabs">${S.course.worlds.map(x => { const id = Number(x.id), ok = unlocked(id, 1); return `<button class="wtab ${id === w ? 'on' : ''} ${ok ? '' : 'lock'}" data-w="${id}"><span class="dot">${ok ? id : ICON.lock}</span>${esc(x.name_vi)}</button>`; }).join('')}</nav>
  <section><div class="whead"><span class="sign" style="font-size:clamp(20px,2.4vw,30px)">${w}. ${esc(W.name_vi)}</span><span class="pill">${ICON.star(1)} ${worldStars(w)}/60</span><span class="pill">${worldDone(w)}/20 bài</span></div>
  <p style="font-weight:800;color:#1f3a6a;margin:-4px 0 12px">${esc(W.name_en)} · ${esc(W.level)} · ${esc(W.description)}</p>
  <div class="lessons">${ls.map(l => { const ok = unlocked(w, l.num), s = S.prog[l.id]?.s || 0; return `<button class="lrow ${l.id === cur.id ? 'cur' : ''} ${ok ? '' : 'lock'}" data-id="${l.id}">
    <span class="no" style="background:${W.color}">${l.num}</span><span class="t"><b>${esc(l.title_vi)}</b><small>${esc(gameName(l.game))}${S.prog[l.id] ? ` · kỷ lục ${S.prog[l.id].w} WPM, ${S.prog[l.id].a}%` : ''}</small></span>
    <span class="stars">${stars(s)}</span><span class="go">${ok ? ICON.play : ICON.lock}</span></button>`; }).join('')}</div></section>
  <aside class="side"><div class="panel">${charImg(w % 3 === 1 ? 'joy' : w % 3 === 2 ? 'mia' : 'botty', 'guidechar')}<h3>Mục tiêu bài học</h3><ul class="goal"><li>${ICON.check} ${esc(cur.goal || W.description)}</li><li>${ICON.check} Độ chính xác từ 95%</li><li>${ICON.check} Tốc độ từ ${Math.max(4, Math.round(cur.target_wpm * ({ kids: .8, student: 1, pro: 1.4 }[S.P.mode])))} WPM</li></ul></div>
  <div class="panel"><h3>Phần thưởng</h3><div class="reward"><span class="pill">${ICON.coin} tới +15</span><span class="pill">${ICON.star(1)} tới +3</span><span class="pill">XP</span></div><p class="muted" style="font-weight:700;margin-bottom:0">Đạt 1 sao để mở bài kế tiếp. Chơi lại bao nhiêu lần cũng được, kỷ lục tốt nhất được giữ lại.</p></div></aside>
  </div></div>`;
  $$('.wtab').forEach(b => b.onclick = () => { const id = Number(b.dataset.w); if (!unlocked(id, 1)) return toast('Thế giới này đang khóa.'); go(`#/world/${id}`); });
  $$('.lrow').forEach(b => b.onclick = () => { const l = ls.find(x => x.id === b.dataset.id); if (!unlocked(w, l.num)) return toast('Hoàn thành bài trước để mở khóa nhé!'); go(`#/play/${l.id}`); });
}

/* ---------------- chơi tự do ---------------- */
async function viewGames() {
  view.innerHTML = `<div class="wrap"><div class="center" style="margin-bottom:8px"><span class="sign">Các mini game rèn luyện</span></div>
  <p class="center" style="font-weight:800;color:#1f3a6a">Chơi bất kỳ game nào với nội dung hợp trình độ hiện tại. Được cộng XP, không ảnh hưởng tiến độ bản đồ.</p>${gameCards(true)}
  ${heoBanner()}
  <div class="panel row" style="margin-top:18px">${charImg('botty', '')}<div style="flex:1"><h2>Thử thách: luyện phím yếu</h2><p style="font-weight:700">Botty tạo bài luyện riêng từ những phím bạn hay gõ sai nhất.</p><a class="btn purple" href="#/weak">${ICON.play} Luyện ngay</a></div></div></div>`;
  $$('.panel.row img')[1].style.cssText = 'height:140px;width:auto;flex:none';
}

/* ---------------- phiên chơi ---------------- */
function stopSession() {
  if (!session) return;
  clearInterval(session.iv); clearTimeout(session.cd);
  session.G?.destroy?.(); session = null;
}
async function startPlay(src) {
  view.innerHTML = '<div class="loading">Đang chuẩn bị màn chơi…</div>';
  let L;
  try {
    if (src.lessonId) { const r = await api(`/lessons/${encodeURIComponent(src.lessonId)}?player=${S.P.id}`); L = r.lesson; L.best = r.best; }
    else if (src.free) L = (await api(`/players/${S.P.id}/freeplay/${src.free}`)).lesson;
    else L = (await api(`/players/${S.P.id}/practice/weak`)).lesson;
  } catch (e) { errMsg(e); return go(`#/world/${S.world}`); }
  if (L.input_mode === 'text' && S.P.lang === 'vi' && !S.P.accent) L.words = L.words.map(w => strip(w));
  intro(L, src);
}
function intro(L, src) {
  const guide = L.input_mode === 'key' ? 'botty' : 'mia';
  const keys = (L.new_keys || '').split('').filter(Boolean);
  view.innerHTML = `<div class="wrap"><div class="panel" style="max-width:1000px;margin:0 auto">
    <div class="row" style="justify-content:space-between"><span class="ribbon">${L.free ? esc(L.title) : `Bài ${L.num}: ${esc(L.title)}`}</span><span class="pill">${esc(gameName(L.game))}</span></div>
    <div class="intro" style="margin-top:14px">${charImg(guide)}<div class="bubble">${esc(L.goal || (L.input_mode === 'key' ? 'Đặt 8 ngón tay lên hàng cơ sở, hai ngón cái trên phím Space. Nhìn màn hình, đừng nhìn bàn phím nhé!' : 'Gõ đúng từng từ, gõ xong từ là tự chuyển sang từ tiếp theo.'))}
      ${keys.length ? `<ul class="fl">${keys.map(c => `<li><i style="background:${FCOL[FINGER[c]]}"></i>${esc(c.toUpperCase())}: ${FNAME[FINGER[c]]}</li>`).join('')}</ul>` : ''}
      <div style="margin-top:6px">Mục tiêu 3 sao: chính xác từ 95% và tốc độ từ ${L.target_wpm} WPM.${L.best?.s ? ` Kỷ lục của bạn: ${L.best.w} WPM, ${L.best.a}%.` : ''}</div>
      ${L.input_mode === 'text' && S.P.lang === 'vi' && S.P.accent ? '<div style="margin-top:6px;color:#7b4dff">Bật bộ gõ tiếng Việt (Unikey, EVKey…) kiểu Telex hoặc VNI để gõ chữ có dấu.</div>' : ''}
      ${L.input_mode === 'key' ? '<div style="margin-top:6px;color:#7b4dff">Bài luyện phím: hãy tắt bộ gõ tiếng Việt (chuyển sang chữ E).</div>' : ''}</div></div>
    <div style="margin-top:18px" id="ikb">${keyboardHTML()}</div>
    <div class="mact" style="justify-content:center"><a class="btn ghost" href="${L.free ? '#/games' : `#/world/${L.world_id}`}">Để sau</a><button class="btn big green" id="gostart">${ICON.play} Bắt đầu chơi</button></div></div></div>`;
  const ikb = $('#ikb');
  keys.forEach(c => ikb.querySelector(`.k[data-k="${CSS.escape(c)}"]`)?.classList.add('next'));
  if (!keys.length) highlight(ikb, L.input_mode === 'key' ? L.text[0] : L.words[0][0]);
  $('#gostart').onclick = () => play(L, src);
}
async function play(L, src) {
  let attemptId = null;
  try { attemptId = (await api('/attempts', { method: 'POST', body: { player_id: S.P.id, lesson_id: L.free ? null : L.id, game: L.game } })).attempt_id; }
  catch (e) { return errMsg(e); }
  const mode = L.input_mode;
  view.innerHTML = `<div class="wrap play">
    <div class="hud"><button class="btn purple round" id="gpause" aria-label="Tạm dừng">${ICON.pause}</button>
      <div class="ttl"><span class="ribbon small">${L.free ? esc(L.title) : `Bài ${L.num}: ${esc(L.title)}`}</span></div>
      <span class="stat score">Điểm: <b id="cS">0</b></span><span class="stat">WPM <b id="cW">0</b></span><span class="stat acc">Chính xác <b id="cA">100%</b></span><span class="stat time">${ICON.clock} <b id="cT">0:00</b></span></div>
    <div class="pbar"><i id="gprog"></i></div>
    <div class="stage" id="stage"></div>
    ${mode === 'key' ? `<div class="typeline"><div class="tl" id="tl">${[...L.text].map(c => `<span>${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</div></div>` : ''}
    <div class="tinrow ${mode === 'text' ? 'on' : ''}"><input id="tin" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Gõ từ ở đây…" aria-label="Ô gõ chữ" disabled>
      <span class="imehint">${S.P.lang === 'vi' && S.P.accent ? 'Bật Telex hoặc VNI để gõ có dấu.' : S.P.lang === 'vi' ? 'Gõ không dấu: tắt bộ gõ tiếng Việt.' : 'Tắt bộ gõ tiếng Việt khi gõ tiếng Anh.'}</span></div>
    <div class="kbwrap" id="kbg">${keyboardHTML({ compact: true })}</div><p class="fhint" id="fhint"></p></div>`;
  const stage = $('#stage'), input = $('#tin'), kbg = $('#kbg'), hint = $('#fhint');
  const typer = new Typer();
  const tlSpans = mode === 'key' ? $$('#tl span') : [];
  const ui = {
    prog: f => { $('#gprog').style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; },
    line: pos => { tlSpans.forEach((s, i) => { s.className = i < pos ? 'd' : i === pos ? 'c' : ''; }); const c = tlSpans[pos]; if (c) $('#tl').style.transform = `translateX(${-c.offsetLeft - c.offsetWidth / 2}px)`; },
    toast, flash: ch => flashKey(kbg, ch),
  };
  session = { L, src, typer, attemptId, ready: false, paused: false, over: false };
  const ctx = { stage, lesson: L, player: S.P, typer, ui, input, paused: () => !session || session.paused, end: res => finish(res) };
  session.G = GAMES[L.game](ctx);
  const sync = () => { if (session?.G) highlight(kbg, session.G.next(), hint); };
  session.sync = sync;
  sync();
  // đếm ngược
  const o = document.createElement('div'); o.className = 'cd'; stage.appendChild(o); let n = 3;
  const step = () => {
    if (!session) return;
    if (n > 0) { o.textContent = n; o.classList.remove('pop'); void o.offsetWidth; o.classList.add('pop'); sfx('tick'); n--; session.cd = setTimeout(step, 700); }
    else {
      o.textContent = 'Bắt đầu!'; o.classList.remove('pop'); void o.offsetWidth; o.classList.add('pop');
      session.cd = setTimeout(() => { o.remove(); if (!session) return; session.ready = true; session.G.start?.(); if (mode === 'text') { input.disabled = false; input.focus(); } sync(); }, 550);
    }
  };
  step();
  session.iv = setInterval(() => {
    if (!session) return;
    $('#cT').textContent = fmtTime(typer.elapsed()); $('#cW').textContent = typer.wpm(); $('#cA').textContent = typer.acc() + '%'; $('#cS').textContent = typer.score;
  }, 200);
  $('#gpause').onclick = pause;
  let composing = false;
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; feed(); });
  input.addEventListener('input', e => { if (composing || e.isComposing) return; feed(); });
  input.addEventListener('paste', e => e.preventDefault());
  input.addEventListener('drop', e => e.preventDefault());
  function feed() { if (session?.ready && !session.paused && session.G.text) { const before = typer.err; session.G.text(input.value); if (typer.err > before) flashKey(kbg, session.G.next()); sync(); } }
}
function keyHandler(e) {
  if ($('#modal').classList.contains('on')) {
    if (e.key === 'Escape') { if (session?.paused) resume(); else closeModal(); return; }
    if ($('#mbox')._key && !e.target.closest('input,textarea')) $('#mbox')._key(e);
    return;
  }
  if (!session) return;
  if (e.key === 'Escape') { e.preventDefault(); return pause(); }
  if (!session.ready || session.paused || session.G.mode !== 'key') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Process' || e.isComposing || e.keyCode === 229) { toast('Hãy tắt bộ gõ tiếng Việt (chuyển sang chữ E) cho bài luyện phím này.'); return; }
  if (e.key.length !== 1) return;
  e.preventDefault();
  if (e.getModifierState?.('CapsLock') && /[A-Z]/.test(e.key) && !e.shiftKey) { toast('Caps Lock đang bật, hãy tắt đi nhé!'); return; }
  const before = session.typer.err;
  session.G.key(e.key);
  if (session && session.typer.err > before) flashKey($('#kbg'), e.key);
  session?.sync();
}
document.addEventListener('keydown', keyHandler);
document.addEventListener('visibilitychange', () => { if (document.hidden && session?.ready && !session.over) pause(); });

function pause() {
  if (!session || session.over || session.paused) return;
  session.paused = true; session.typer.pause();
  modal(`<div class="center">${spriteHTML('botty', 'sit', 'pausespr')}<h2>Tạm dừng</h2><p style="font-weight:700">Nghỉ tay một chút, duỗi các ngón tay rồi chơi tiếp nhé.</p>
  <div class="mact" style="justify-content:center"><button class="btn ghost" id="px">Thoát</button><button class="btn blue" id="pr">Chơi lại</button><button class="btn green" id="pc">${ICON.play} Tiếp tục</button></div></div>`);
  $('#pc').onclick = resume;
  $('#pr').onclick = () => { const s = session; closeModal(); stopSession(); startPlay(s.src); };
  $('#px').onclick = () => { const L = session.L; closeModal(); stopSession(); go(L.free ? '#/games' : `#/world/${L.world_id}`); };
}
function resume() { closeModal(); if (!session) return; session.paused = false; session.typer.resume(); if (session.G.mode === 'text' && session.ready) $('#tin').focus(); }

async function finish(res) {
  if (!session || session.over) return;
  session.over = true;
  const { L, typer, attemptId, src } = session;
  const local = { wpm: typer.wpm(), acc: typer.acc(), dur: Math.round(typer.elapsed() * 1000) };
  const body = { duration_ms: local.dur, correct_chars: typer.correct, errors: typer.err, key_stats: typer.keys, won: !!res.won, fail: !!res.fail };
  stopSession();
  view.innerHTML = '<div class="loading">Đang lưu kết quả…</div>';
  let r = null;
  for (let i = 0; i < 3 && !r; i++) {
    try { r = await api(`/attempts/${attemptId}/finish`, { method: 'POST', body }); }
    catch (e) { if (e.status && e.status < 500) { toast(e.message); break; } await new Promise(ok => setTimeout(ok, 800 * (i + 1))); }
  }
  if (r?.player) { S.P = r.player; try { await loadProgress(); } catch (e) { /* bỏ qua */ } }
  renderNav();
  viewResult(L, src, res, r, local, typer);
}
function viewResult(L, src, res, r, local, typer) {
  const st = r ? r.stars : 0;
  const msg = !r ? 'Chưa lưu được kết quả' : res.fail ? 'Cố lên nhé!' : st === 3 ? 'Hoàn thành xuất sắc!' : st === 2 ? 'Làm tốt lắm!' : st === 1 ? 'Hoàn thành rồi!' : 'Cố lên nhé!';
  const wk = Object.entries(typer.keys).filter(([, v]) => v[1] > 0).sort((a, b) => b[1][1] - a[1][1]).slice(0, 5);
  const ls = L.free ? [] : lessonsOf(L.world_id);
  const next = L.free ? null : (ls.find(l => l.num === L.num + 1) || (L.world_id < 6 ? lessonsOf(L.world_id + 1)[0] : null));
  const canNext = next && unlocked(Number(next.world_id), next.num);
  view.innerHTML = `<div class="wrap"><div class="panel result">
    <div class="rstars">${[1, 2, 3].map(i => `<span class="${i <= st ? 'on' : ''}" style="animation-delay:${i * .2}s">${ICON.star(i <= st)}</span>`).join('')}</div>
    <div>${faceImg(S.P.character, st === 3 ? 'victory' : st === 2 ? 'excited' : st === 1 ? 'happy' : 'sad', 84)}</div>
    <h2 style="font-size:clamp(32px,4.4vw,48px)"><span class="ribbon pink" style="font-size:inherit">${msg}</span></h2>
    <p style="font-weight:800;margin:12px 0 0">${esc(res.msg || L.title)}</p>
    <div class="rgrid"><div>${ICON.bolt}<b>${r ? r.wpm : local.wpm}</b><small>Tốc độ (WPM)</small></div><div>${ICON.target}<b>${r ? r.accuracy : local.acc}%</b><small>Độ chính xác</small></div><div>${ICON.clock}<b>${fmtTime((r ? r.duration_ms : local.dur) / 1000)}</b><small>Thời gian</small></div><div>${ICON.star(1)}<b>${typer.score}</b><small>Điểm</small></div></div>
    ${r ? `<div class="row" style="justify-content:center"><span class="pill">${ICON.coin} +${r.coins} xu</span>${L.free ? '' : `<span class="pill">${ICON.star(1)} +${r.stars} sao</span>`}<span class="pill">+${r.xp} XP</span>${r.first_clear ? '<span class="pill">Mở khóa bài mới</span>' : ''}<span class="pill">Net WPM ${r.net_wpm}</span></div>` : `<p class="err">Kết quả chưa được lưu do lỗi mạng. Bạn có thể chơi lại.</p>`}
    ${r?.new_badges?.length ? `<div class="newbadge">Huy hiệu mới: ${r.new_badges.map(b => esc(BADGES[b]?.[0] || b)).join(', ')}</div>` : ''}
    ${wk.length ? `<div style="margin-top:14px;font-weight:800">Phím hay sai trong lượt này</div><div class="kchips">${wk.map(([k, v]) => `<span>${esc(k === 'space' ? 'Space' : k.toUpperCase())} ×${v[1]}</span>`).join('')}</div>` : ''}
    ${r?.advice ? `<div class="tip">${esc(r.advice.text)}</div>` : ''}
    <div class="mact" style="justify-content:center"><a class="btn ghost" href="${L.free ? '#/games' : `#/world/${L.world_id}`}">Về danh sách</a><button class="btn blue" id="again">Làm lại</button>${canNext ? `<a class="btn" href="#/play/${next.id}">Bài tiếp theo ${ICON.play}</a>` : ''}</div>
    <div class="chars">${spriteHTML(S.P.character, st >= 1 ? 'success' : 'fail', 'l')}${spriteHTML(S.P.character === 'botty' ? 'mia' : 'botty', st >= 2 ? 'success' : 'idle', 'r')}</div></div></div>`;
  $('#again').onclick = () => startPlay(src);
  sfx(st >= 2 ? 'win' : 'pop');
}

/* ---------------- hồ sơ & tiến độ ---------------- */
async function viewProgress() {
  view.innerHTML = '<div class="loading">Đang tải tiến độ…</div>';
  const d = await api(`/statistics?player=${S.P.id}`); const t = d.totals;
  const lv = S.P.level, a = lvlXp(lv), b = lvlXp(lv + 1), pct = Math.round(t.lessons_done / 120 * 100);
  const maxW = Math.max(10, ...d.recent.map(x => Number(x.wpm)));
  view.innerHTML = `<div class="wrap">
  <div class="panel prof">${headImg(S.P.character, 96)}<div style="flex:1"><h2 style="font-size:34px">${esc(S.P.nickname)}</h2><div class="row"><b>Cấp ${lv}</b><div class="xpbar" style="flex:1;max-width:320px"><i style="width:${Math.round((S.P.xp - a) / (b - a) * 100)}%"></i></div><span class="muted" style="font-weight:800">${S.P.xp} / ${b} XP</span></div></div>
    <span class="pill">${ICON.coin} ${S.P.coins}</span><button class="btn ghost" id="pset">${ICON.gear} Cài đặt</button></div>
  <div class="grid2" style="margin-top:18px">
   <div class="panel"><div class="center"><span class="ribbon small">Tiến độ học tập</span></div><div class="row" style="margin-top:14px;gap:20px;align-items:center"><div class="ring" style="--p:${pct}"><div><span><b>${pct}%</b>Hoàn thành</span></div></div>
    <div class="slist"><div>${ICON.check} Bài học đã xong <b>${t.lessons_done}/120</b></div><div>${ICON.target} Độ chính xác TB <b>${t.avg_acc}%</b></div><div>${ICON.bolt} Tốc độ TB (WPM) <b>${t.avg_wpm}</b></div><div>${ICON.fire} Chuỗi ngày học <b>${t.streak} ngày</b></div></div></div>
    <p class="muted" style="font-weight:700;margin-bottom:0">Trung bình 10 lượt gần nhất · Kỷ lục ${t.best_wpm} WPM · Tổng ${t.minutes} phút luyện tập · ${t.attempts} lượt chơi</p></div>
   <div class="panel"><div class="center"><span class="ribbon small">Tốc độ các lượt gần đây</span></div>${d.recent.length ? `<div class="bars">${d.recent.slice(-20).map(x => `<div style="height:${Math.max(3, x.wpm / maxW * 100)}%;background:${x.accuracy >= 95 ? '#2fbf60' : x.accuracy >= 85 ? '#ffc928' : '#ff4f5e'}" title="${x.wpm} WPM · ${x.accuracy}%"><span>${x.wpm}</span></div>`).join('')}</div>
    <div class="legend"><span><i style="background:#2fbf60"></i>Chính xác từ 95%</span><span><i style="background:#ffc928"></i>85–94%</span><span><i style="background:#ff4f5e"></i>Dưới 85%</span></div>` : '<p class="center muted" style="font-weight:800;padding:40px 0">Chơi bài đầu tiên để xem biểu đồ nhé!</p>'}</div>
  </div>
  <div class="panel" style="margin-top:18px"><div class="center"><span class="ribbon small">Bản đồ phím hay sai</span></div><p class="center muted" style="font-weight:700">Phím càng đỏ càng hay gõ nhầm. Phím chưa đủ dữ liệu giữ màu ngón tay.</p><div id="heat">${keyboardHTML({ withHands: false })}</div>
   ${d.weak.length ? `<p class="center" style="font-weight:800">Cần luyện thêm: ${d.weak.map(x => `${esc(x.key.toUpperCase())} (${Math.round(x.rate * 100)}% sai)`).join(', ')}</p><div class="center"><a class="btn purple" href="#/weak">Luyện phím yếu ngay</a></div>` : ''}</div>
  <div class="panel" style="margin-top:18px"><div class="center"><span class="ribbon small">Huy hiệu của bạn</span></div><div class="badges" style="margin-top:14px">${Object.entries(BADGES).map(([k, [n, de, c, g]]) => `<div class="badge ${S.badges.includes(k) ? '' : 'off'}">${ICON.medal(c, g)}<b>${n}</b>${de}</div>`).join('')}</div></div></div>`;
  heatmap($('#heat'), d.keys);
  $('#pset').onclick = () => profileForm(S.P);
}

/* ---------------- nhân vật & thú cưng ---------------- */
function viewCharacters() {
  const prices = S.course.pets;
  view.innerHTML = `<div class="wrap"><div class="center" style="margin-bottom:14px"><span class="sign">Nhân vật & Vật phẩm</span></div>
  <div class="panel"><div class="center"><span class="ribbon small">Chọn nhân vật của bạn</span></div><div class="chars3" style="margin-top:14px">${Object.entries(CHAR).map(([k, c]) => `<button data-c="${k}" class="${S.P.character === k ? 'on' : ''}">${charImg(k)}<div><span class="ribbon small" style="background:${c.color};box-shadow:none">${c.name}</span></div><div style="font-weight:800;margin-top:6px">${c.role}</div></button>`).join('')}</div></div>
  <div class="panel" style="margin-top:18px"><div class="center"><span class="ribbon small">Bộ tư thế của ${esc(CHAR[S.P.character].name)}</span></div>
   <div class="anims" style="margin-top:14px">${Object.keys(SPR[S.P.character]).map(a => `<div>${spriteHTML(S.P.character, a)}${esc(ANIM_VI[a])}</div>`).join('')}</div>
   <div class="center" style="margin-top:16px"><span class="ribbon small pink">Biểu cảm khuôn mặt</span></div>
   <div class="faces" style="margin-top:12px">${FACES.map(f => `<div>${faceImg(S.P.character, f, 72)}<br>${FACE_VI[f]}</div>`).join('')}</div></div>
  <div class="panel" style="margin-top:18px"><div class="row" style="justify-content:space-between"><span class="ribbon small">Thú cưng đồng hành</span><span class="pill">${ICON.coin} ${S.P.coins} xu</span></div>
  <div class="shop" style="margin-top:14px">${Object.entries(PET).map(([k, p]) => { const own = S.P.pets_owned.includes(k); return `<div class="item ${S.P.pet === k ? 'on' : ''}">${pet(k, 90)}<b>${p.name}</b>${S.P.pet === k ? '<span class="pill">Đang đồng hành</span>' : own ? `<button class="btn green" data-use="${k}">Chọn</button>` : `<button class="btn" data-buy="${k}">${ICON.coin} ${prices[k]}</button>`}</div>`; }).join('')}</div>
  <p class="muted" style="font-weight:700">Kiếm xu bằng cách hoàn thành bài học: 1 sao = 5 xu, thắng game được thêm 5 xu.</p></div></div>`;
  $$('[data-c]').forEach(b => b.onclick = async () => { try { S.P = (await api(`/players/${S.P.id}`, { method: 'PATCH', body: { character: b.dataset.c } })).player; sfx('pop'); renderNav(); viewCharacters(); } catch (e) { errMsg(e); } });
  $$('[data-use]').forEach(b => b.onclick = async () => { try { S.P = (await api(`/players/${S.P.id}`, { method: 'PATCH', body: { pet: b.dataset.use } })).player; viewCharacters(); } catch (e) { errMsg(e); } });
  $$('[data-buy]').forEach(b => b.onclick = async () => { try { S.P = (await api(`/players/${S.P.id}/shop/buy`, { method: 'POST', body: { pet: b.dataset.buy } })).player; sfx('coin'); toast('Đã mua thú cưng mới!'); renderNav(); viewCharacters(); } catch (e) { errMsg(e); } });
}

/* ---------------- bảng xếp hạng ---------------- */
async function viewLeaderboard(period = 'week') {
  view.innerHTML = '<div class="loading">Đang tải bảng xếp hạng…</div>';
  const d = await api(`/leaderboard?period=${period}`);
  view.innerHTML = `<div class="wrap" style="max-width:820px"><div class="center" style="margin-bottom:14px"><span class="sign">Bảng xếp hạng</span></div>
  <div class="panel"><div class="row" style="justify-content:space-between"><div class="tabs">${[['week', 'Tuần này'], ['month', 'Tháng này'], ['all', 'Tất cả']].map(([k, t]) => `<button data-p="${k}" class="${k === period ? 'on' : ''}">${t}</button>`).join('')}</div><span class="muted" style="font-weight:800">Xếp theo điểm XP · chỉ hiện biệt danh</span></div>
  <div class="lb" style="margin-top:14px">${d.rows.length ? d.rows.map(r => `<div class="r${r.rank} ${r.mine ? 'me' : ''}"><span class="rk">${r.rank}</span>${headImg(r.character, 44)}<span>${esc(r.nickname)}<br><small class="muted">Kỷ lục ${r.best_wpm} WPM</small></span><span class="sc">${ICON.star(1)} ${r.score.toLocaleString('vi-VN')}</span></div>`).join('') : '<p class="center muted" style="font-weight:800;padding:30px">Chưa có ai trong bảng xếp hạng kỳ này. Hãy là người đầu tiên!</p>'}</div></div></div>`;
  $$('.tabs button').forEach(b => b.onclick = () => viewLeaderboard(b.dataset.p));
}

/* ---------------- quản trị (CMS) ---------------- */
async function viewAdmin(tab = 'overview') {
  if (S.me.user.role !== 'admin') { view.innerHTML = '<div class="wrap"><div class="panel center"><h2>Chỉ quản trị viên mới truy cập được trang này.</h2></div></div>'; return; }
  view.innerHTML = '<div class="loading">Đang tải trang quản trị…</div>';
  const head = `<div class="row" style="justify-content:space-between;margin-bottom:14px"><span class="sign">Quản trị JOYTYPE</span><div class="tabs">${[['overview', 'Tổng quan'], ['lessons', 'Bài học'], ['users', 'Tài khoản'], ['io', 'Nhập / Xuất']].map(([k, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
  let body = '';
  if (tab === 'overview') {
    const o = await api('/admin/overview');
    const map = {}; o.lessons.forEach(x => { map[x.lesson_id] = x; });
    body = `<div class="kpis"><div><b>${o.users}</b><small>Tài khoản</small></div><div><b>${o.players}</b><small>Hồ sơ người chơi</small></div><div><b>${o.finished_7d}/${o.attempts_7d}</b><small>Lượt hoàn thành / bắt đầu (7 ngày)</small></div><div><b>${o.first_lesson_completion ?? '–'}${o.first_lesson_completion != null ? '%' : ''}</b><small>Hoàn thành bài đầu tiên</small></div></div>
    <div class="panel" style="margin-top:16px"><h3>Thống kê theo bài</h3><div class="scroll"><table class="tbl"><thead><tr><th>Bài</th><th>Tên</th><th>Game</th><th class="n">Bắt đầu</th><th class="n">Hoàn thành</th><th class="n">Chính xác TB</th><th class="n">WPM TB</th></tr></thead><tbody>
    ${S.course.lessons.filter(l => map[l.id]).map(l => { const x = map[l.id]; return `<tr><td>${l.id}</td><td>${esc(l.title_vi)}</td><td>${esc(gameName(l.game))}</td><td class="n">${x.starts}</td><td class="n">${x.finishes}</td><td class="n">${x.acc ?? '–'}${x.acc != null ? '%' : ''}</td><td class="n">${x.wpm ?? '–'}</td></tr>`; }).join('') || '<tr><td colspan="7">Chưa có dữ liệu.</td></tr>'}</tbody></table></div></div>`;
  } else if (tab === 'lessons') {
    const { lessons } = await api('/admin/lessons');
    S.adminLessons = lessons;
    body = `<div class="panel"><div class="scroll"><table class="tbl"><thead><tr><th>Bài</th><th>Tên (VI)</th><th>Game</th><th class="n">WPM mục tiêu</th><th>Xuất bản</th><th class="n">Phiên bản</th><th></th></tr></thead><tbody>
    ${lessons.map(l => `<tr><td>${l.id}</td><td>${esc(l.title_vi)}</td><td>${esc(gameName(l.game))}</td><td class="n">${l.target_wpm}</td><td>${Number(l.published) ? 'Có' : 'Ẩn'}</td><td class="n">${l.version}</td><td><button class="btn ghost" style="min-height:36px;padding:4px 14px" data-edit="${l.id}">Sửa</button></td></tr>`).join('')}</tbody></table></div></div>`;
  } else if (tab === 'users') {
    const { users } = await api('/admin/users');
    body = `<div class="panel"><div class="scroll"><table class="tbl"><thead><tr><th>Email</th><th>Tên</th><th>Vai trò</th><th class="n">Hồ sơ</th><th>Ngày tạo</th></tr></thead><tbody>${users.map(u => `<tr><td>${esc(u.email)}</td><td>${esc(u.display_name)}</td><td>${u.role === 'admin' ? 'Quản trị' : 'Phụ huynh'}</td><td class="n">${u.players}</td><td>${new Date(Number(u.created_at)).toLocaleDateString('vi-VN')}</td></tr>`).join('')}</tbody></table></div></div>`;
  } else {
    body = `<div class="grid2"><div class="panel"><h3>Xuất nội dung</h3><p>Tải toàn bộ 120 bài học dưới dạng JSON để sao lưu hoặc chỉnh sửa hàng loạt.</p><a class="btn blue" href="/api/v1/admin/export">Tải file JSON</a></div>
    <div class="panel"><h3>Nhập nội dung</h3><p>Chọn file JSON đã xuất (giữ nguyên trường id). Chỉ các bài có id trùng được cập nhật.</p><input type="file" id="imp" accept="application/json"><p class="err" id="ierr"></p><button class="btn" id="ibtn">Nhập</button></div></div>`;
  }
  view.innerHTML = `<div class="wrap">${head}${body}</div>`;
  $$('.tabs button').forEach(b => b.onclick = () => viewAdmin(b.dataset.t));
  $$('[data-edit]').forEach(b => b.onclick = () => editLesson(S.adminLessons.find(l => l.id === b.dataset.edit)));
  if ($('#ibtn')) $('#ibtn').onclick = async () => {
    const f = $('#imp').files[0]; if (!f) return ($('#ierr').textContent = 'Hãy chọn file.');
    try { const data = JSON.parse(await f.text()); const r = await api('/admin/import', { method: 'POST', body: { lessons: data.lessons || data } }); toast(`Đã cập nhật ${r.updated} bài`); S.course = await api('/courses'); }
    catch (e) { $('#ierr').textContent = e.message; }
  };
}
function editLesson(l) {
  const games = S.course.games;
  modal(`<h2>Sửa bài ${l.id}</h2>
  <div class="grid2"><div class="fld"><label for="et">Tên tiếng Việt</label><input class="inp" id="et" value="${esc(l.title_vi)}"></div><div class="fld"><label for="ee">Tên tiếng Anh</label><input class="inp" id="ee" value="${esc(l.title_en)}"></div></div>
  <div class="grid2"><div class="fld"><label for="eg">Mini-game</label><select class="inp" id="eg">${games.map(g => `<option value="${g.code}" ${g.code === l.game ? 'selected' : ''}>${esc(g.name_vi)} (${g.input_mode === 'key' ? 'luyện phím' : 'gõ từ'})</option>`).join('')}</select></div>
  <div class="fld"><label for="ew">WPM mục tiêu (chế độ Student)</label><input class="inp" id="ew" type="number" min="2" max="150" value="${l.target_wpm}"></div></div>
  <div class="grid2"><div class="fld"><label for="ek">Phím mới</label><input class="inp" id="ek" value="${esc(l.new_keys)}"></div><div class="fld"><label for="ep">Trạng thái</label><select class="inp" id="ep"><option value="1" ${Number(l.published) ? 'selected' : ''}>Xuất bản</option><option value="0" ${Number(l.published) ? '' : 'selected'}>Ẩn</option></select></div></div>
  <div class="fld"><label for="eo">Mục tiêu bài học</label><input class="inp" id="eo" value="${esc(l.goal)}"></div>
  <div class="fld"><label for="ec">Nội dung (JSON). Game luyện phím: {"text":"..."}; game gõ từ: {"vi":[...],"en":[...]}</label><textarea class="inp" id="ec">${esc(JSON.stringify(l.content, null, 1))}</textarea></div>
  <p class="err" id="eerr"></p><div class="mact"><button class="btn ghost" id="ecl">Hủy</button><button class="btn" id="esv">Lưu và xuất bản</button></div>`, true);
  $('#ecl').onclick = closeModal;
  $('#esv').onclick = async () => {
    let content; try { content = JSON.parse($('#ec').value); } catch (e) { return ($('#eerr').textContent = 'Nội dung JSON chưa hợp lệ.'); }
    try {
      await api(`/admin/lessons/${l.id}`, { method: 'PUT', body: { title_vi: $('#et').value, title_en: $('#ee').value, game: $('#eg').value, target_wpm: $('#ew').value, new_keys: $('#ek').value, published: $('#ep').value === '1', goal: $('#eo').value, content } });
      S.course = await api('/courses'); closeModal(); toast('Đã lưu bài ' + l.id); viewAdmin('lessons');
    } catch (e) { $('#eerr').textContent = e.message; }
  };
}

/* ---------------- khởi động ---------------- */
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !session?.paused) closeModal(); });
(async () => {
  try { S.course = await api('/courses'); } catch (e) { view.innerHTML = `<div class="loading">${esc(e.message)}</div>`; return; }
  try { S.me = await api('/auth/me'); S.players = S.me.players; } catch (e) { S.me = null; }
  const saved = Number(localStorage.getItem('jt.player'));
  if (S.me && saved) {
    const p = S.players.find(x => x.id === saved);
    if (p && (!p.has_pin || sessionStorage.getItem('jt.unlocked') === String(p.id))) { S.P = p; try { await loadProgress(); } catch (e) { S.P = null; } }
  }
  route();
})();
