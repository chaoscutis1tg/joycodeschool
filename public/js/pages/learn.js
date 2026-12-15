// Màn hình Học dạng lật: mặt Lý thuyết (video YouTube, nội dung, nhiệm vụ) ⇄ mặt Code (Joy Studio).
// Bấm Chạy: game mở trong cửa sổ Sân khấu nổi. Nội dung bài chỉ có khi ghi danh đúng khóa (máy chủ kiểm tra).
/* global YT, JoyTemplates */
import { api, mountHeader, esc, toast, fmtTime, miniMarkdown, STATE_VI } from '../common.js';
import { createStudio } from '../studio/studio.js';
import { runChecks } from '../studio/checks.js';
import { mountJoy } from '../joy.js';
let lockMsg = 'mở khi em ghi danh khóa học';

const user = await mountHeader('my');
const [, , slug, lessonIdStr] = location.pathname.split('/');
const lessonId = Number(lessonIdStr);
const $ = s => document.querySelector(s);
const learnEl = $('#learn');
const theory = $('.js-theory');

let data = null;          // dữ liệu bài
let stepIdx = 0;          // bước đang xem
let studio = null;
let player = null, playerReady = false, wasPlaying = false;
const progress = {};      // stepId -> {done, ratio, segments, last_position}
const shownCp = new Set();
let lastCp = null;
let lastFailing = [];
let joy = null;
// ---- Mặt Code bản 3: bảng bài học (tóm tắt, ghi chú, ví dụ, bài tập) + khung code ----
let panelTab = 'exercises';
let cur = 'task';              // đang làm: 'task' (nhiệm vụ của bài) | 'ex:<id>' (bài tập) | 'example'
let taskProject = null;        // dự án nhiệm vụ (game hoặc chương trình) của bài
let exCode = {};               // code bài tập: { id: { lang, python, cpp } }
let exampleProject = null;
const exState = {};            // id -> { result, open }

// ---------- Lật ----------
function setFace(face, { save = true } = {}) {
  const toCode = face === 'code';
  learnEl.classList.toggle('show-code', toCode);
  $('.js-flip-th').classList.toggle('active', !toCode);
  $('.js-flip-code').classList.toggle('active', toCode);
  if (toCode) {
    if (player && playerReady) { try { wasPlaying = player.getPlayerState() === 1; player.pauseVideo(); } catch (_) { /* bỏ qua */ } }
    flushVideo();
    setTimeout(() => studio && studio.refresh(), 380);
  } else {
    studio && studio.closeStage();
    if (player && playerReady && wasPlaying) { try { player.playVideo(); } catch (_) { /* bỏ qua */ } }
    wasPlaying = false;
  }
  if (save) try { localStorage.setItem('jc_face_' + lessonId, face); } catch (_) { /* bỏ qua */ }
}
$('.js-flip-th').onclick = () => setFace('theory');
$('.js-flip-code').onclick = () => setFace('code');
$('.js-to-theory').onclick = () => setFace('theory');
window.addEventListener('keydown', e => {
  if (e.ctrlKey && e.key === 'Enter' && !(e.target.closest && e.target.closest('.CodeMirror, input, textarea'))) {
    e.preventDefault();
    setFace(learnEl.classList.contains('show-code') ? 'theory' : 'code');
  }
});

// ---------- Mục lục ----------
const drawer = $('.js-outline-drawer');
$('.js-outline').onclick = () => drawer.classList.toggle('open');
function renderOutline(outline, lessonDone, courseSlug, courseTitle) {
  drawer.innerHTML = `<div class="row" style="justify-content:space-between"><b>${esc(courseTitle)}</b><button class="btn small ghost js-x">✕</button></div>
    <div class="outline" style="margin-top:10px">${outline.modules.map(m => `<div class="mod"><h4>${esc(m.title)}</h4>${outline.lessons.filter(l => l.module_id === m.id).map(l => `
      <div class="les" style="${l.id === lessonId ? 'border-color:#2563eb;background:#eff6ff' : ''}"><span class="st">${lessonDone && lessonDone[l.id] ? '✅' : (l.id === lessonId ? '▶️' : '○')}</span>
      <span class="t"><a href="/hoc/${esc(courseSlug)}/${l.id}">${esc(l.title)}</a></span><span class="small muted">${l.minutes}′</span></div>`).join('')}</div>`).join('')}</div>
    <p><a href="/khoa-hoc/${esc(courseSlug)}">Trang khóa học</a> · <a href="/cua-toi">Khóa học của tôi</a></p>`;
  drawer.querySelector('.js-x').onclick = () => drawer.classList.remove('open');
}

// ---------- Tải bài ----------
async function load() {
  try {
    data = await api(`/learn/${encodeURIComponent(slug)}/lessons/${lessonId}`);
  } catch (e) {
    if (e.status === 403 && e.data && e.data.locked) return renderLocked(e.data);
    theory.innerHTML = `<div class="lock-card"><div class="big">🙀</div><h2>${esc(e.message)}</h2><a class="btn" href="/">Về trang chủ</a></div>`;
    $('.js-crumb').textContent = 'Không mở được bài học';
    return;
  }
  const { course, lesson, steps, stepProgress, outline } = data;
  document.title = `${lesson.title} – ${course.title}`;
  $('.js-crumb').textContent = `${course.title} · ${lesson.title}`;
  setPct(data.progress.percent);
  linkNav(data.prevId, data.nextId);
  renderOutline(outline, data.progress.lessonDone, course.slug, course.title);
  for (const p of stepProgress) progress[p.step_id] = { done: p.done, ratio: p.video_ratio, segments: p.segments || [], last_position: p.last_position };
  // bước bắt đầu: bước đầu tiên chưa xong
  stepIdx = Math.max(0, steps.findIndex(s => !(progress[s.id] && progress[s.id].done)));
  if (stepIdx < 0) stepIdx = 0;

  const pdata = data.project.data || {};
  exCode = pdata.jcEx && typeof pdata.jcEx === 'object' ? pdata.jcEx : {};
  delete pdata.jcEx;
  taskProject = pdata;
  const codeOnly = data.course.code_mode !== 'blocks';
  studio = createStudio($('#studio'), {
    project: taskProject, showRun: false, loggedIn: !!user, codeOnly, mentor: false,
    mentorContext: () => { const t = currentTask(); return { stepId: t ? t.id : null, failing: lastFailing }; },
  });
  window.joyStudio = studio; // tiện kiểm thử, gỡ lỗi
  setupProjectSave();
  setupTaskbar();
  setupJoy();
  // mặc định mở tab Bài tập nếu bài có bài tập, không thì Tóm tắt
  panelTab = (data.extras.exercises || []).length ? 'exercises' : 'summary';
  renderPanel();
  renderTheory();
  if (data.preview) toast('Chế độ xem trước của quản trị: tiến độ không được lưu.', 'info', 6000);
  const face = localStorage.getItem('jc_face_' + lessonId);
  learnEl.classList.add('no-anim');
  setFace(face === 'code' ? 'code' : 'theory', { save: false });
  setTimeout(() => learnEl.classList.remove('no-anim'), 50);
}

function setPct(p) { $('.js-pct').textContent = `Tiến độ khóa ${p}%`; $('.js-bar').style.width = p + '%'; }
function linkNav(prev, next) {
  const pv = $('.js-prev'), nx = $('.js-next');
  if (prev) pv.href = `/hoc/${slug}/${prev}`; else { pv.removeAttribute('href'); pv.classList.add('disabled'); pv.style.opacity = .4; }
  if (next) nx.href = `/hoc/${slug}/${next}`; else { nx.removeAttribute('href'); nx.style.opacity = .4; }
}

// ---------- Bài bị khóa ----------
function renderLocked(info) {
  $('.js-crumb').textContent = `${info.course.title}${info.lesson ? ' · ' + info.lesson.title : ''}`;
  $('.js-prev').style.display = 'none'; $('.js-next').style.display = 'none'; document.querySelector('.learn-top .pg').style.display = 'none';
  const reasons = {
    login: ['Đăng nhập để học', 'Bài này thuộc khóa học có ghi danh. Hãy đăng nhập bằng tài khoản trung tâm cấp.'],
    not_enrolled: ['Bài này thuộc một khóa học', info.enrollment && info.enrollment !== 'none' ? `Ghi danh của em đang ở trạng thái “${STATE_VI[info.enrollment]}”. Hãy liên hệ trung tâm hoặc nhập mã kích hoạt mới.` : 'Đăng ký hoặc nhập mã kích hoạt để mở phần lý thuyết của khóa này.'],
    sequence: ['Hoàn thành bài trước để mở bài này', 'Khóa học này học theo thứ tự. Em hãy làm xong các bài phía trước nhé.'],
  };
  const [title, desc] = reasons[info.reason] || reasons.not_enrolled;
  theory.innerHTML = `<div class="lock-card"><div class="big">🔒</div>
    <h2>${esc(title)}</h2>
    <p>${info.lesson ? `<b>${esc(info.lesson.title)}</b> · ${info.lesson.minutes} phút<br>` : ''}Khóa: <b>${esc(info.course.cover_emoji)} ${esc(info.course.title)}</b></p>
    <p class="muted">${esc(desc)}</p>
    <p class="row" style="justify-content:center">
      ${info.reason === 'login' ? `<a class="btn" href="/dang-nhap?next=${encodeURIComponent(location.pathname)}">Đăng nhập</a><a class="btn signup" href="/dang-ky?next=${encodeURIComponent(location.pathname)}">Đăng ký</a>` : ''}
      <a class="btn ghost" href="/khoa-hoc/${esc(info.course.slug)}">${info.reason === 'sequence' ? 'Xem đề cương' : 'Đăng ký / nhập mã'}</a>
      <button class="btn run js-try">💻 Thử code miễn phí</button></p>
    <p class="small muted">Phần code vẫn mở cho mọi người: lật sang mặt Code để viết code tự do (không có nhiệm vụ và kiểm tra).</p></div>`;
  theory.querySelector('.js-try').onclick = () => setFace('code');
  renderOutline(info.outline, {}, info.course.slug, info.course.title);
  studio = createStudio($('#studio'), { project: JoyTemplates.TEMPLATES[3].project, showRun: false, loggedIn: !!user, codeOnly: true, mentor: false });
  setupTaskbar(true);
  $('.js-lptabs').innerHTML = '<button class="on">📌 Bài học</button>';
  lockMsg = info.reason === 'sequence' ? 'mở khi em học xong các bài trước' : info.reason === 'login' ? 'mở khi em đăng nhập và ghi danh khóa học' : 'mở khi em ghi danh khóa học';
  $('.js-lpbody').innerHTML = `<p class="muted">Tóm tắt, ghi chú, ví dụ và bài tập của bài sẽ ${lockMsg}.</p>`;
  joy = mountJoy({ loggedIn: !!user, where: 'learn', getContext: () => ({ code: studio.effectiveCode(), error: studio.lastError() ? (studio.lastError().raw || studio.lastError().friendly) : '' }) });
}

// ---------- Mặt Lý thuyết ----------
function currentTask() {
  const steps = data.steps;
  const sel = steps[stepIdx];
  if (sel && sel.type === 'code_task') return sel;
  return steps.find(s => s.type === 'code_task' && !(progress[s.id] && progress[s.id].done)) || [...steps].reverse().find(s => s.type === 'code_task') || null;
}

function renderTheory() {
  const steps = data.steps;
  const s = steps[stepIdx];
  const task = currentTask();
  destroyPlayer();
  let main = '';
  if (!s) main = '<p class="muted">Bài học chưa có nội dung.</p>';
  else if (s.type === 'video') {
    main = `<h2 style="color:#fff">${esc(s.title)}</h2>
      <div class="video-wrap">${s.video_id ? `<div class="yt-box"><div id="yt"></div></div>` : '<div class="lock-card"><p>Bước này chưa có video. Quản trị viên dán link YouTube trong trang Quản trị.</p></div>'}
        <div class="turn-card js-turn" hidden></div>
        <div class="cp-bar js-cpbar"><div class="track"></div></div>
        <div class="cp-legend"><span class="js-vtime">0:00</span><span>${s.checkpoints.length} mốc thực hành · Nhúng từ YouTube</span></div></div>
      ${s.body ? `<div class="reading" style="margin-top:12px">${miniMarkdown(s.body)}</div>` : ''}`;
  } else if (s.type === 'reading') {
    main = `<h2 style="color:#fff">${esc(s.title)}</h2><div class="reading">${miniMarkdown(s.body)}</div>`;
    markStep(s, { done: true });
  } else {
    main = `<h2 style="color:#fff">💻 ${esc(s.title)}</h2><div class="reading">${miniMarkdown(s.body)}</div>
      <p style="margin-top:18px"><button class="btn big warn js-go-code">💻 Lật sang Code để làm</button></p>`;
  }
  theory.innerHTML = `<div class="theory-in">
    <div class="th-main">${main}</div>
    <div class="th-side">
      <div class="steps-list">${steps.map((st, i) => {
        const done = progress[st.id] && progress[st.id].done;
        const ic = done ? '✔' : { video: '▶', reading: '📄', code_task: '💻' }[st.type];
        return `<button class="${i === stepIdx ? 'cur' : ''} ${done ? 'done' : ''}" data-i="${i}"><span class="ic">${ic}</span>${esc(st.title)}${st.is_required ? '' : ' <span class="small muted">(tùy chọn)</span>'}</button>`;
      }).join('')}</div>
      ${task ? `<div class="task-card"><b>Nhiệm vụ:</b> ${miniMarkdown(task.body).replace(/^<p>|<\/p>$/g, '')}</div>` : ''}
      ${task ? '<button class="btn warn js-go-code">💻 Lật sang Code để làm</button>' : '<button class="btn warn js-go-code">💻 Mở mặt Code</button>'}
      ${s && s.type === 'video' && s.video_id ? '<button class="btn ghost js-play">▶ Xem tiếp video</button>' : ''}
      ${stepIdx < steps.length - 1 ? '<button class="btn ghost js-next-step">Bước tiếp theo ▸</button>' : (data.nextId ? `<a class="btn ghost" href="/hoc/${slug}/${data.nextId}">Bài tiếp theo ▸</a>` : '')}
    </div></div>`;
  theory.querySelectorAll('.steps-list button').forEach(b => b.onclick = () => { stepIdx = +b.dataset.i; renderTheory(); });
  theory.querySelectorAll('.js-go-code').forEach(b => b.onclick = () => setFace('code'));
  const np = theory.querySelector('.js-next-step');
  if (np) np.onclick = () => { stepIdx++; renderTheory(); };
  const pl = theory.querySelector('.js-play');
  if (pl) pl.onclick = () => { if (player && playerReady) player.playVideo(); };
  updateTaskbar();
  if (s && s.type === 'video' && s.video_id) setupVideo(s);
}

// ---------- Video YouTube + mốc ----------
function ytReady() {
  return new Promise((resolve, reject) => {
    if (window.YT && YT.Player) return resolve();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev && prev(); resolve(); };
    setTimeout(() => reject(new Error('timeout')), 9000);
  });
}

function destroyPlayer() {
  flushVideo();
  clearInterval(pollTimer);
  if (player) { try { player.destroy(); } catch (_) { /* bỏ qua */ } }
  player = null; playerReady = false;
}

let pollTimer = null, lastT = null, saveTimer = null, curVideoStep = null;
async function setupVideo(step) {
  curVideoStep = step;
  const p = progress[step.id] || (progress[step.id] = { done: false, ratio: 0, segments: [], last_position: 0 });
  drawCpBar(step, 0);
  try { await ytReady(); } catch (_) {
    const box = document.getElementById('yt');
    if (box) {
      box.parentElement.outerHTML = `<div class="lock-card" style="margin:0"><p>⚠️ Không tải được video YouTube (mạng có thể đang chặn YouTube). Em vẫn làm phần code được.</p>
        ${data.enrollmentId && !p.done ? '<button class="btn ghost js-skipv">Không xem được video – đánh dấu đã qua bước này</button>' : ''}</div>`;
      const sk = theory.querySelector('.js-skipv');
      if (sk) sk.onclick = async () => { p.done = true; await markStep(step, { done: true, position: 0 }); renderTheory(); };
    }
    return;
  }
  if (curVideoStep !== step) return;
  player = new YT.Player('yt', {
    host: 'https://www.youtube-nocookie.com',
    videoId: step.video_id,
    playerVars: { rel: 0, modestbranding: 1, playsinline: 1, start: Math.floor(p.last_position || 0) },
    events: {
      onReady: () => { playerReady = true; drawCpBar(step, p.last_position || 0); },
      onStateChange: ev => {
        if (ev.data === 1) { lastT = player.getCurrentTime(); clearInterval(pollTimer); pollTimer = setInterval(() => tick(step), 400); }
        else { clearInterval(pollTimer); if (ev.data === 2 || ev.data === 0) flushVideo(); }
        if (ev.data === 0) showEndCard(step);
      },
    },
  });
}

function tick(step) {
  if (!player || !playerReady) return;
  const t = player.getCurrentTime(), dur = player.getDuration() || 1;
  const p = progress[step.id];
  if (lastT != null && t >= lastT && t - lastT < 1.5) {
    addSegment(p.segments, lastT, t);
    for (const cp of step.checkpoints) {
      const key = step.id + ':' + cp.t;
      if (!shownCp.has(key) && lastT < cp.t && t >= cp.t) { shownCp.add(key); lastCp = cp; showTurnCard(step, cp); break; }
    }
  }
  lastT = t;
  p.last_position = t;
  p.ratio = coverage(p.segments) / dur;
  drawCpBar(step, t);
  if (!p.done && p.ratio >= 0.8) { p.done = true; markStep(step, { done: true, videoRatio: p.ratio, segments: p.segments, position: t }); renderStepsOnly(); }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushVideo, 15000);
}

function addSegment(segs, a, b) {
  segs.push([Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
  segs.sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const s of segs) {
    if (out.length && s[0] <= out[out.length - 1][1] + 0.6) out[out.length - 1][1] = Math.max(out[out.length - 1][1], s[1]);
    else out.push(s.slice());
  }
  segs.length = 0; segs.push(...out.slice(0, 200));
}
const coverage = segs => segs.reduce((a, s) => a + (s[1] - s[0]), 0);

function flushVideo() {
  if (!curVideoStep || !data || !data.enrollmentId) return;
  const p = progress[curVideoStep.id];
  if (!p) return;
  api('/learn/progress', { method: 'PUT', body: { stepId: curVideoStep.id, videoRatio: p.ratio, segments: p.segments, position: p.last_position, done: p.done } }).catch(() => {});
}

function drawCpBar(step, t) {
  const bar = theory.querySelector('.js-cpbar');
  if (!bar) return;
  const dur = (player && playerReady && player.getDuration()) || Math.max(30, ...step.checkpoints.map(c => c.t + 10));
  const p = progress[step.id] || { segments: [] };
  bar.innerHTML = '<div class="track"></div>' + p.segments.map(s => `<div class="watched" style="left:${s[0] / dur * 100}%;width:${(s[1] - s[0]) / dur * 100}%"></div>`).join('')
    + step.checkpoints.map(c => `<div class="cp ${shownCp.has(step.id + ':' + c.t) ? 'done' : ''}" style="left:${Math.min(100, c.t / dur * 100)}%" title="${fmtTime(c.t)} – ${esc(c.task)}" data-t="${c.t}"></div>`).join('');
  bar.querySelectorAll('.cp').forEach(el => el.onclick = () => { if (player && playerReady) { player.seekTo(+el.dataset.t - 0.5, true); player.playVideo(); } });
  const vt = theory.querySelector('.js-vtime');
  if (vt) vt.textContent = `${fmtTime(t)} / ${fmtTime(dur)} · đã xem ${Math.round((p.ratio || 0) * 100)}%`;
}

function showTurnCard(step, cp) {
  try { player.pauseVideo(); } catch (_) { /* bỏ qua */ }
  const card = theory.querySelector('.js-turn');
  if (!card) return;
  card.hidden = false;
  card.innerHTML = `<b>⏸ Đến lượt em!</b><p>${esc(cp.task)}</p><div class="row" style="justify-content:center"><button class="btn warn js-cp-code">Lật sang Code ▸</button><button class="btn ghost js-cp-cont">Xem tiếp</button></div>`;
  card.querySelector('.js-cp-code').onclick = () => { card.hidden = true; wasPlaying = false; setFace('code'); };
  card.querySelector('.js-cp-cont').onclick = () => { card.hidden = true; player.playVideo(); };
  updateTaskbar(cp);
}

function showEndCard(step) {
  const card = theory.querySelector('.js-turn');
  if (!card) return;
  card.hidden = false;
  const next = data.steps[stepIdx + 1];
  card.innerHTML = `<b>🎬 Hết video</b><p>Làm bài tiếp theo nhé!</p><div class="row" style="justify-content:center">
    ${next ? `<button class="btn warn js-end-next">${next.type === 'code_task' ? '💻 ' : ''}${esc(next.title)} ▸</button>` : '<button class="btn warn js-end-code">Lật sang Code ▸</button>'}
    <button class="btn ghost js-end-replay">Xem lại</button></div>`;
  const n = card.querySelector('.js-end-next');
  if (n) n.onclick = () => { stepIdx++; renderTheory(); if (next.type === 'code_task') setFace('code'); };
  const c = card.querySelector('.js-end-code');
  if (c) c.onclick = () => setFace('code');
  card.querySelector('.js-end-replay').onclick = () => { card.hidden = true; player.seekTo(0, true); player.playVideo(); };
  void step;
}

function renderStepsOnly() {
  theory.querySelectorAll('.steps-list button').forEach(b => {
    const st = data.steps[+b.dataset.i];
    const done = progress[st.id] && progress[st.id].done;
    b.classList.toggle('done', !!done);
    if (done) b.querySelector('.ic').textContent = '✔';
  });
}

async function markStep(step, body) {
  if (!data.enrollmentId) return null;
  try {
    const r = await api('/learn/progress', { method: 'PUT', body: { stepId: step.id, ...body } });
    progress[step.id] = { ...(progress[step.id] || { segments: [] }), done: !!(body.done || (progress[step.id] && progress[step.id].done)) };
    setPct(r.percent);
    const wasDone = data.progress.lessonDone[lessonId];
    data.progress.lessonDone = r.lessonDone;
    if (!wasDone && r.lessonDone[lessonId]) {
      toast('🎉 Em đã hoàn thành bài học này!', 'ok', 5000);
      renderOutline(data.outline, r.lessonDone, data.course.slug, data.course.title);
    }
    return r;
  } catch (e) { toast(e.message, 'err'); return null; }
}

// ---------- Thanh nhiệm vụ & kiểm tra ----------
function setupTaskbar(lockedMode) {
  $('.js-run').onclick = () => studio.run();
  $('.js-mentor-bar').onclick = () => joy && joy.open();
  $('.js-panel-toggle').onclick = () => { $('.js-lpanel').classList.toggle('collapsed'); setTimeout(() => studio.refresh(), 220); };
  if (lockedMode) {
    $('.js-task').innerHTML = `<b>Sân chơi:</b> viết code tự do. Bài tập và chấm bài ${lockMsg}.`;
    return;
  }
  $('.js-check').onclick = () => (cur.startsWith('ex:') ? checkExercise(cur.slice(3)) : doCheck());
  $('.js-reload-cp').onclick = reloadStarter;
}
function updateTaskbar(cp) {
  if (!data || !data.steps) return;
  const task = currentTask();
  const chk = $('.js-check'), rl = $('.js-reload-cp');
  if (cur.startsWith('ex:')) {
    const ex = exById(cur.slice(3));
    $('.js-task').innerHTML = `<b>🎯 Bài tập:</b> ${esc(ex ? ex.title : '')} <span class="muted small">· viết chương trình, bấm ▶ Chạy để thử, rồi ✓ Chấm bài</span>`;
    chk.hidden = false; chk.textContent = '✓ Chấm bài';
    rl.hidden = false; rl.textContent = '⟲ Code mẫu';
    return;
  }
  if (cur === 'example') {
    $('.js-task').innerHTML = '<b>💡 Đang thử ví dụ.</b> Sửa và bấm ▶ Chạy thoải mái. <a href="#" class="js-back-task">Quay lại nhiệm vụ của bài</a>';
    $('.js-task .js-back-task').onclick = e => { e.preventDefault(); switchTo('task'); };
    chk.hidden = true; rl.hidden = true;
    return;
  }
  $('.js-task').innerHTML = cp ? `<b>Đến lượt em (mốc ${fmtTime(cp.t)}):</b> ${esc(cp.task)}`
    : task ? `<b>🎮 Nhiệm vụ:</b> ${miniMarkdown(task.body).replace(/<\/?p>/g, ' ')}` : '<b>Viết code tự do</b> hoặc chọn một bài tập ở bảng bên trái.';
  chk.hidden = !task; chk.textContent = '✓ Kiểm tra';
  rl.hidden = !(data.lesson.starter || (lastCp && lastCp.starter));
  rl.textContent = lastCp && lastCp.starter ? '⟲ Nạp code đến mốc' : '⟲ Làm lại từ đầu';
}

// ---------- Bảng bài học bên trái mặt Code ----------
const exById = id => (data.extras.exercises || []).find(e => e.id === id);
const exProg = id => (data.exProgress || []).find(p => p.ex_id === id);
// Bài chưa có tóm tắt / ví dụ: lấy từ các bước đọc của bài
function autoSummary() {
  return data.steps.filter(s => s.type === 'reading' || (s.type === 'video' && s.body && !/^Video mẫu/.test(s.body))).map(s => `**${s.title}**\n\n${s.body}`).join('\n\n');
}
function autoExamples() {
  const out = [];
  for (const s of data.steps) for (const m of String(s.body || '').matchAll(/```(\w*)\n?([\s\S]*?)```/g)) out.push({ title: s.title, lang: /cout|#include/.test(m[2]) ? 'cpp' : 'python', code: m[2].trim(), explain: '' });
  return out;
}
function renderPanel() {
  const x = data.extras || {};
  const exs = x.exercises || [];
  const passed = exs.filter(e => (exProg(e.id) || {}).passed).length;
  const task = data.steps.find(s => s.type === 'code_task');
  $('.js-lptabs').innerHTML = [['summary', '📌 Tóm tắt'], ['notes', '📝 Ghi chú'], ['examples', '💡 Ví dụ'], ['exercises', `🎯 Bài tập${exs.length ? ` <span class="lp-count">${passed}/${exs.length}</span>` : ''}`]]
    .map(([k, l]) => `<button data-t="${k}" class="${k === panelTab ? 'on' : ''}" role="tab" aria-selected="${k === panelTab}">${l}</button>`).join('');
  $('.js-lptabs').querySelectorAll('button').forEach(b => b.onclick = () => { panelTab = b.dataset.t; renderPanel(); });
  const body = $('.js-lpbody');
  if (panelTab === 'summary') {
    const sm = x.summary || autoSummary();
    body.innerHTML = sm ? `<div class="lp-md">${miniMarkdown(sm)}</div>` : '<p class="muted">Bài này chưa có tóm tắt.</p>';
  } else if (panelTab === 'notes') {
    let mine = ''; try { mine = localStorage.getItem('jc_note_' + lessonId) || ''; } catch (_) { /* bỏ qua */ }
    body.innerHTML = `${x.notes ? `<div class="lp-note"><h4>Lưu ý của thầy cô</h4><div class="lp-md">${miniMarkdown(x.notes)}</div></div>` : ''}
      <div class="lp-mine"><h4>Sổ tay của em</h4><textarea class="js-mynote" rows="8" placeholder="Ghi lại điều em mới học, lỗi em hay gặp…">${esc(mine)}</textarea><p class="small muted">Lưu trên máy này.</p></div>`;
    const t = body.querySelector('.js-mynote');
    t.oninput = () => { try { localStorage.setItem('jc_note_' + lessonId, t.value); } catch (_) { /* bỏ qua */ } };
  } else if (panelTab === 'examples') {
    const exm = (x.examples && x.examples.length) ? x.examples : autoExamples();
    body.innerHTML = exm.length ? exm.map((e, i) => `<div class="lp-ex"><div class="lp-ex-h"><b>${esc(e.title || 'Ví dụ ' + (i + 1))}</b><span class="lang-pill">${e.lang === 'cpp' ? 'C++' : 'Python'}</span></div>
        ${e.explain ? `<div class="lp-md small">${miniMarkdown(e.explain)}</div>` : ''}<pre class="lp-code">${esc(e.code)}</pre>
        <button class="btn tiny js-try-ex" data-i="${i}">▶ Mở ví dụ trong khung code</button></div>`).join('')
      : '<p class="muted">Bài này chưa có ví dụ.</p>';
    body.querySelectorAll('.js-try-ex').forEach(b => b.onclick = () => openExample(exm[+b.dataset.i]));
  } else {
    const taskCard = task ? `<div class="ex-card task ${cur === 'task' ? 'cur' : ''}"><div class="ex-h"><span class="ex-st">${progress[task.id] && progress[task.id].done ? '✅' : '🎮'}</span><b>Nhiệm vụ của bài: ${esc(task.title)}</b></div>
        <div class="ex-b"><div class="lp-md small">${miniMarkdown(task.body)}</div><div class="row ex-actions"><button class="btn tiny js-do-task">${cur === 'task' ? 'Đang làm' : '✎ Làm nhiệm vụ'}</button><button class="btn tiny check js-chk-task">✓ Kiểm tra</button></div></div></div>` : '';
    body.innerHTML = `${exs.length ? `<p class="lp-prog">Đã đạt <b>${passed}/${exs.length}</b> bài tập${passed === exs.length && exs.length ? ' 🎉' : ''}</p>` : ''}${taskCard}
      ${exs.map((e, i) => exCard(e, i)).join('') || '<p class="muted">Bài này chưa có bài tập vào/ra.</p>'}`;
    const dt = body.querySelector('.js-do-task'); if (dt) dt.onclick = () => switchTo('task');
    const ct = body.querySelector('.js-chk-task'); if (ct) ct.onclick = () => { switchTo('task'); doCheck(); };
    body.querySelectorAll('[data-ex]').forEach(c => {
      const id = c.dataset.ex;
      const h = c.querySelector('.ex-h');
      const toggle = () => { exState[id] = { ...(exState[id] || {}), open: !(exState[id] || {}).open }; renderPanel(); };
      h.onclick = toggle; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
      const go = c.querySelector('.js-do'); if (go) go.onclick = () => switchTo('ex:' + id);
      const ck = c.querySelector('.js-chk'); if (ck) ck.onclick = () => checkExercise(id);
      c.querySelectorAll('.js-use').forEach(b => b.onclick = () => { if (cur !== 'ex:' + id) switchTo('ex:' + id); studio.setStdin(exById(id).samples[+b.dataset.s].input); toast('Đã điền dữ liệu ví dụ vào ô “Dữ liệu vào”. Bấm ▶ Chạy để thử.', 'ok', 2200); });
      c.querySelectorAll('.js-lang').forEach(b => b.onclick = () => setExLang(id, b.dataset.l));
      const hb = c.querySelector('.js-hint'); if (hb) hb.onclick = () => { hb.nextElementSibling.hidden = !hb.nextElementSibling.hidden; };
    });
  }
}
function exCard(e, i) {
  const pr = exProg(e.id) || {}, st = exState[e.id] || {}, isCur = cur === 'ex:' + e.id;
  const open = st.open !== undefined ? st.open : isCur;
  const lang = (exCode[e.id] && exCode[e.id].lang) || e.langs[0];
  const res = st.result;
  return `<div class="ex-card ${isCur ? 'cur' : ''} ${pr.passed ? 'passed' : ''}" data-ex="${esc(e.id)}">
    <div class="ex-h" role="button" tabindex="0" aria-expanded="${!!open}"><span class="ex-st">${pr.passed ? '✅' : pr.attempts ? '◐' : (i + 1)}</span><b>${esc(e.title)}</b><span class="muted small">${pr.attempts ? `${pr.best}/${pr.total} test` : `${e.test_count} test`}</span><span class="ex-caret">${open ? '▾' : '▸'}</span></div>
    ${open ? `<div class="ex-b">
      <div class="lp-md">${miniMarkdown(e.statement)}</div>
      ${e.input_desc ? `<h5>Dữ liệu vào</h5><div class="lp-md small">${miniMarkdown(e.input_desc)}</div>` : ''}
      ${e.output_desc ? `<h5>Kết quả</h5><div class="lp-md small">${miniMarkdown(e.output_desc)}</div>` : ''}
      ${e.samples.map((s, k) => `<div class="io"><div><span>Ví dụ ${e.samples.length > 1 ? k + 1 + ' ' : ''}– vào</span><pre>${esc(s.input)}</pre></div><div><span>ra</span><pre>${esc(s.output)}</pre></div><button class="btn tiny ghost js-use" data-s="${k}" title="Điền vào ô Dữ liệu vào để bấm Chạy thử">Dùng thử</button></div>`).join('')}
      ${e.hint ? `<button class="btn tiny ghost js-hint">💡 Gợi ý</button><div class="lp-md small ex-hint" hidden>${miniMarkdown(e.hint)}</div>` : ''}
      <div class="row ex-actions">${e.langs.length > 1 ? `<span class="seg mini">${e.langs.map(l => `<button class="js-lang ${l === lang ? 'on' : ''}" data-l="${l}">${l === 'cpp' ? 'C++' : 'Python'}</button>`).join('')}</span>` : ''}
        <button class="btn tiny js-do">${isCur ? 'Đang làm bài này' : '✎ Làm bài này'}</button><button class="btn tiny check js-chk">✓ Chấm bài</button></div>
      ${res ? exResultHtml(res) : ''}
    </div>` : ''}</div>`;
}
const V = { AC: ['Đúng', 'ac'], WA: ['Sai', 'wa'], TLE: ['Quá giờ', 'tle'], RE: ['Lỗi chạy', 're'], SKIP: ['Bỏ qua', 'skip'], CE: ['Lỗi biên dịch', 're'] };
function exResultHtml(r) {
  if (r.pending) return '<div class="ex-res pending">⏳ Đang chấm trên máy chủ…</div>';
  if (r.error) return `<div class="ex-res bad">${esc(r.error)}</div>`;
  const bad = (r.detail || []).find(d => d.expected != null || d.err);
  return `<div class="ex-res ${r.ok ? 'ok' : 'bad'}"><b>${r.ok ? '🎉 Đúng hết!' : r.verdict === 'CE' ? 'Lỗi biên dịch' : `Đúng ${r.passed}/${r.total} test`}</b>${r.ok ? ` <span class="small">${r.time_ms} ms</span>` : ''}
    ${r.message ? `<pre class="err">${esc(r.message)}</pre>` : ''}
    <div class="tchips">${(r.detail || []).map(d => `<span class="tc ${V[d.v][1]}" title="Test ${d.i}${d.sample ? ' (ví dụ)' : ''}: ${V[d.v][0]}${d.ms != null ? ' · ' + d.ms + ' ms' : ''}">${d.i}</span>`).join('')}</div>
    ${bad ? `<div class="io diff">${bad.expected != null ? `<div><span>Vào (test ${bad.i})</span><pre>${esc(bad.input)}</pre></div><div><span>Đúng phải là</span><pre>${esc(bad.expected)}</pre></div><div><span>Em in ra</span><pre>${esc(bad.got) || '(không in gì)'}</pre></div>` : ''}${bad.err ? `<pre class="err">${esc(bad.err)}</pre>` : ''}</div>` : ''}
    ${!r.ok && r.verdict !== 'CE' && !bad ? '<p class="small">Test ví dụ đúng nhưng còn test ẩn sai: em thử nghĩ các trường hợp đặc biệt (số 0, số âm, số rất lớn…).</p>' : ''}</div>`;
}

// ---------- Đổi việc đang làm (nhiệm vụ ⇄ bài tập ⇄ ví dụ) ----------
function stash() {
  if (!studio) return;
  const p = studio.getProject();
  if (cur === 'task') taskProject = p;
  else if (cur.startsWith('ex:')) { const id = cur.slice(3); const c = exCode[id] || (exCode[id] = {}); c.lang = p.mode === 'cpp' ? 'cpp' : 'python'; c[c.lang] = p.code || ''; }
  else if (cur === 'example') exampleProject = p;
}
function exProject(id) {
  const e = exById(id);
  const c = exCode[id] || (exCode[id] = { lang: e.langs[0] });
  const lang = c.lang && e.langs.includes(c.lang) ? c.lang : e.langs[0];
  c.lang = lang;
  if (c[lang] == null) c[lang] = (e.starter && e.starter[lang]) || (lang === 'cpp' ? '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n' : '');
  return { version: 1, mode: lang, level: 4, code: c[lang] };
}
function switchTo(key) {
  if (key === cur && key !== 'example') { renderPanel(); return; }
  stash();
  cur = key;
  if (key === 'task') studio.setProject(taskProject);
  else if (key.startsWith('ex:')) { studio.setProject(exProject(key.slice(3))); exState[key.slice(3)] = { ...(exState[key.slice(3)] || {}), open: true }; }
  else studio.setProject(exampleProject);
  studio.setStdin('');
  if (joy) joy.resetHints();
  updateTaskbar(); renderPanel();
  if (!learnEl.classList.contains('show-code')) setFace('code');
}
function setExLang(id, lang) {
  if (cur === 'ex:' + id) stash();
  (exCode[id] || (exCode[id] = {})).lang = lang;
  if (cur === 'ex:' + id) { studio.setProject(exProject(id)); renderPanel(); queueSave(); } else switchTo('ex:' + id);
}
function openExample(e) {
  stash();
  exampleProject = { version: 1, mode: e.lang === 'cpp' ? 'cpp' : 'python', level: 4, code: e.code };
  // ví dụ có code game (nhân vật, sự kiện): mở trên dự án nhiệm vụ để có sân khấu
  if (/@on_|@every|joycoder|On(Key|Start|Collide)\(/.test(e.code) && taskProject && taskProject.scene) {
    const g = JSON.parse(JSON.stringify(taskProject));
    const head = e.lang === 'cpp' ? '' : (/from joycoder import/.test(e.code) ? '' : 'from joycoder import *\n\n');
    exampleProject = { ...g, lang: e.lang === 'cpp' ? 'cpp' : 'python', codeOverride: e.lang === 'cpp' ? g.codeOverride : head + e.code, cppOverride: e.lang === 'cpp' ? e.code : g.cppOverride };
  }
  cur = 'example';
  studio.setProject(exampleProject);
  updateTaskbar(); renderPanel();
  if (!learnEl.classList.contains('show-code')) setFace('code');
  toast('Đã mở ví dụ. Bấm ▶ Chạy để xem kết quả. Code nhiệm vụ của em vẫn được giữ.', 'ok', 3500);
}

async function checkExercise(id) {
  const e = exById(id);
  if (!e) return;
  if (cur !== 'ex:' + id) switchTo('ex:' + id);
  queueSave();
  const c = exCode[id];
  if (!data.enrollmentId && !data.preview) return toast('Em cần ghi danh khóa học để chấm bài tập.', 'err');
  exState[id] = { ...(exState[id] || {}), open: true, result: { pending: true } };
  panelTab = 'exercises'; renderPanel();
  const btn = $('.js-check'); btn.disabled = true;
  try {
    const r = await api('/learn/exercise/check', { method: 'POST', body: { lessonId, exId: id, lang: c.lang, code: c[c.lang] } });
    exState[id].result = r;
    const p = exProg(id);
    if (p) { p.passed = p.passed || (r.ok ? 1 : 0); p.best = Math.max(p.best, r.passed); p.total = r.total; p.attempts++; }
    else (data.exProgress || (data.exProgress = [])).push({ ex_id: id, passed: r.ok ? 1 : 0, best: r.passed, total: r.total, attempts: 1 });
    if (r.ok) { toast('🎉 Đúng hết các test!', 'ok', 4000); exState[id].fails = 0; lastFailing = []; }
    else {
      exState[id].fails = (exState[id].fails || 0) + 1;
      lastFailing = (r.detail || []).filter(d => d.v !== 'AC' && d.v !== 'SKIP').slice(0, 4).map(d => ({ msg: `Test ${d.i}${d.sample ? ' (ví dụ)' : ''}: ${V[d.v][0]}`, hint: d.err || '' }));
      if (exState[id].fails >= 2 && joy) joy.nudge('Bài này hơi khó nhỉ? Bấm vào Joy để nhận gợi ý nhé!', 'hint');
    }
  } catch (ex) { exState[id].result = { error: ex.message }; }
  finally { btn.disabled = false; }
  renderPanel();
}

// ---------- Joy ----------
function setupJoy() {
  joy = mountJoy({
    loggedIn: !!user, where: 'learn',
    getContext: () => {
      const sc = studio ? (studio.lastError() || null) : null;
      const t = data && data.steps ? currentTask() : null;
      const proj = studio ? studio.getProject() : {};
      return {
        lessonId: data && data.lesson ? lessonId : undefined,
        exId: cur.startsWith('ex:') ? cur.slice(3) : undefined,
        stepId: cur === 'task' && t ? t.id : undefined,
        summary: data && data.extras ? (data.extras.summary || autoSummary()) : '',
        code: studio ? studio.effectiveCode() : '', lang: proj.mode === 'cpp' || proj.lang === 'cpp' ? 'cpp' : 'python',
        error: sc ? `${sc.line ? 'Dòng ' + sc.line + ': ' : ''}${sc.raw || sc.friendly}` : '',
        selection: studio && studio.cm ? studio.cm.getSelection() : '',
        failing: lastFailing,
      };
    },
  });
  studio.on('error', err => { if (joy) joy.nudge(`Joy thấy lỗi${err.line ? ' ở dòng ' + err.line : ''}. Bấm vào đây để Joy giải thích nhé!`, 'explain_error'); });
}


async function doCheck() {
  const task = currentTask();
  if (!task) return;
  if (cur !== 'task') switchTo('task');
  const dr = $('.js-drawer');
  dr.classList.add('open');
  dr.innerHTML = '<h3>Đang kiểm tra…</h3>';
  const res = await runChecks(task.checks, studio);
  lastFailing = res.items.filter(i => !i.ok).map(i => ({ msg: i.msg, hint: i.hint }));
  const r = data.enrollmentId ? await markStep(task, { done: res.ok, attempt: true }) : null;
  void r;
  const vstep = data.steps.find(s => s.type === 'video');
  dr.innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${res.ok ? '🎉 Đạt rồi!' : 'Kết quả kiểm tra'}</h3><button class="btn small ghost js-dx">✕</button></div>
    <p class="small muted">${esc(task.title)}</p>
    ${res.items.map(i => `<div class="item ${i.ok ? 'ok' : 'bad'}"><span class="ic">${i.ok ? '✔' : '✘'}</span><div>${esc(i.msg)}
      ${i.hint ? `<div class="hint">${esc(i.hint)}${i.t != null && vstep ? ` <a href="#" class="js-seek" data-t="${i.t}">Xem lại từ ${fmtTime(i.t)}</a>` : ''}</div>` : ''}</div></div>`).join('')}
    ${!res.items.length ? '<p class="muted">Bước này chưa có tiêu chí kiểm tra.</p>' : ''}
    <div class="row" style="margin-top:14px">${res.ok
      ? `<button class="btn ghost js-back-th">📖 Lật về Lý thuyết</button>${data.nextId ? `<a class="btn run" href="/hoc/${slug}/${data.nextId}">Bài tiếp theo ▸</a>` : ''}`
      : '<button class="btn ghost js-dx2">Sửa tiếp</button><button class="btn purple js-mentor">🤖 Hỏi Joy gợi ý</button>'}</div>
    <p class="small muted" style="margin-top:10px">Kết quả tự kiểm tra dùng để tính tiến độ tự học. Bài nộp chấm điểm do giáo viên đánh giá.</p>`;
  dr.querySelectorAll('.js-dx, .js-dx2').forEach(b => b.onclick = () => dr.classList.remove('open'));
  const bt = dr.querySelector('.js-back-th');
  if (bt) bt.onclick = () => { dr.classList.remove('open'); setFace('theory'); };
  const mt = dr.querySelector('.js-mentor');
  if (mt) mt.onclick = () => { dr.classList.remove('open'); joy.open(false); joy.ask('hint'); };
  dr.querySelectorAll('.js-seek').forEach(a => a.onclick = e => {
    e.preventDefault();
    const t = +a.dataset.t;
    dr.classList.remove('open');
    stepIdx = data.steps.indexOf(vstep);
    renderTheory();
    setFace('theory');
    const trySeek = () => { if (player && playerReady) { player.seekTo(t, true); player.playVideo(); } else setTimeout(trySeek, 400); };
    trySeek();
  });
  if (res.ok) renderStepsOnly();
  else if (joy) joy.nudge('Còn tiêu chí chưa đạt. Joy gợi ý cho em nhé?', 'hint');
  renderPanel();
}

function reloadStarter() {
  if (cur.startsWith('ex:')) {
    const id = cur.slice(3), e = exById(id), c = exCode[id];
    if (!confirm('Thay code đang viết bằng code mẫu của bài tập?')) return;
    c[c.lang] = (e.starter && e.starter[c.lang]) || '';
    studio.setProject(exProject(id)); queueSave();
    return;
  }
  const starter = lastCp && lastCp.starter ? lastCp.starter : data.lesson.starter;
  if (!starter) return;
  if (!confirm('Thay code hiện tại bằng code mẫu? Bản đang làm sẽ được giữ lại để em lấy lại nếu cần.')) return;
  if (cur !== 'task') switchTo('task');
  try { localStorage.setItem('jc_backup_' + lessonId, JSON.stringify(studio.getProject())); } catch (_) { /* bỏ qua */ }
  studio.setProject(starter);
  queueSave();
  toast('Đã nạp code mẫu. Bản cũ lưu tạm trên trình duyệt.', 'ok');
  showUndo();
}
function showUndo() {
  let b = document.querySelector('.js-undo');
  if (!b) {
    b = document.createElement('button');
    b.className = 'btn small ghost js-undo';
    b.textContent = '↶ Lấy lại bản trước';
    $('.js-reload-cp').after(b);
  }
  b.onclick = () => {
    const raw = localStorage.getItem('jc_backup_' + lessonId);
    if (!raw) return;
    studio.setProject(JSON.parse(raw));
    queueSave();
    b.remove();
  };
}

// ---------- Lưu dự án của bài ----------
let revision = null, saving = false, pending = null;
function setupProjectSave() {
  revision = data.project.revision;
  studio.on('change', () => { if (cur !== 'example') queueSave(); });
}
// Lưu: dự án nhiệm vụ + code các bài tập trong cùng một bản (jcEx)
function queueSave() { stash(); saveProject({ ...taskProject, jcEx: exCode }); }
async function saveProject(p) {
  if (!data || !data.project) return;
  if (p && !p.jcEx) p = { ...p, jcEx: exCode };
  if (saving) { pending = p; return; }
  saving = true;
  studio.setSaveStatus('Đang lưu…');
  try {
    const r = await api(`/learn/project/${lessonId}`, { method: 'PUT', body: { data: p, revision } });
    revision = r.revision;
    studio.setSaveStatus('Đã lưu');
  } catch (e) {
    studio.setSaveStatus('Chưa lưu được');
    if (e.status === 409) toast(e.message, 'err', 8000);
    else try { localStorage.setItem('jc_offline_' + lessonId, JSON.stringify(p)); } catch (_) { /* bỏ qua */ }
  }
  saving = false;
  if (pending) { const q = pending; pending = null; saveProject(q); }
}
window.addEventListener('beforeunload', () => flushVideo());

void user;
load();
