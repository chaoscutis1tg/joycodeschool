import { api, mountHeader, esc, toast, STATE_VI, fmtDate } from '../common.js';
const user = await mountHeader('courses');
const app = document.getElementById('app');
const slug = decodeURIComponent(location.pathname.split('/')[2] || '');

async function load() {
  let d;
  try { d = await api(`/public/courses/${encodeURIComponent(slug)}`); }
  catch (e) { app.innerHTML = `<div class="empty"><h2>${esc(e.message)}</h2><a class="btn" href="/">Về trang chủ</a></div>`; return; }
  const { course: c, modules, lessons, enrollment } = d;
  document.title = c.title + ' – JOYCODER';
  const state = enrollment ? enrollment.state : 'none';
  const active = state === 'active' || state === 'completed';
  const done = active ? enrollment.lessonDone || {} : {};
  const nextId = active ? enrollment.nextLessonId : null;
  const firstId = lessons[0] && lessons[0].id;
  const byMod = m => lessons.filter(l => (m ? l.module_id === m.id : !modules.some(x => x.id === l.module_id)));
  const lessonRow = l => `<div class="les"><span class="st">${active ? (done[l.id] ? '✅' : (l.id === nextId ? '▶️' : '○')) : '🔒'}</span>
      <span class="t">${active ? `<a href="/hoc/${esc(c.slug)}/${l.id}">${esc(l.title)}</a>` : esc(l.title)}</span>
      <span class="muted small">${l.minutes} phút</span></div>`;

  let action;
  if (!user) action = `<a class="btn big signup" href="/dang-ky?next=${encodeURIComponent(location.pathname)}">🚀 Đăng ký miễn phí để học</a>
      <p class="muted small">Đã có tài khoản? <a href="/dang-nhap?next=${encodeURIComponent(location.pathname)}">Đăng nhập</a>. ${c.is_free ? 'Khóa này miễn phí: đăng ký xong là vào học được.' : 'Khóa có phí: sau khi đăng ký, nhập mã kích hoạt do trung tâm cấp.'}</p>`;
  else if (active) action = `<a class="btn big run" href="/hoc/${esc(c.slug)}/${nextId || firstId}">${enrollment.percent > 0 ? '▶ Học tiếp' : '▶ Vào học'}</a>
      <div style="margin-top:12px"><div class="progress"><i style="width:${enrollment.percent}%"></i></div>
      <p class="small muted">Đã xong ${enrollment.completed}/${enrollment.required} bài · ${STATE_VI[state]}${enrollment.expires_at ? ' · hạn đến ' + fmtDate(enrollment.expires_at) : ''}</p></div>`;
  else action = `${state !== 'none' ? `<p class="pill red">${STATE_VI[state]}</p>` : ''}
      ${c.is_free ? '<button class="btn big run js-free">Đăng ký miễn phí</button>' : ''}
      <form class="js-code" style="margin-top:12px"><label class="field"><span>Nhập mã kích hoạt</span>
      <div class="row"><input name="code" placeholder="JOY-XXXX-XXXX" style="flex:1;text-transform:uppercase" required><button class="btn">Kích hoạt</button></div></label></form>
      <p class="muted small">Mã kích hoạt do trung tâm phát khi em đăng ký khóa học.</p>`;

  app.innerHTML = `
    <p class="small"><a href="/#khoa-hoc">← Tất cả khóa học</a></p>
    <div class="course-head">
      <div>
        <h1>${esc(c.cover_emoji)} ${esc(c.title)}</h1>
        <p class="muted" style="font-size:17px">${esc(c.summary)}</p>
        <div class="row small" style="margin:10px 0 16px">
          ${c.age_min ? `<span class="pill">${c.age_min}–${c.age_max} tuổi</span>` : ''}<span class="pill blue">${esc(c.language)}</span>
          <span class="pill">${esc(c.level)}</span><span class="pill">${lessons.length} bài</span>${c.is_free ? '<span class="pill green">Miễn phí</span>' : ''}
        </div>
        ${c.intro_video_id ? `<div class="yt-box"><iframe src="https://www.youtube-nocookie.com/embed/${esc(c.intro_video_id)}?rel=0&modestbranding=1" title="Video giới thiệu" allow="encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>` : ''}
        <div class="card" style="margin-top:16px">${esc(c.description).split(/\n{2,}/).map(p => p.trim().startsWith('- ') ? '<ul>' + p.split('\n').map(li => `<li>${li.replace(/^-\s*/, '')}</li>`).join('') + '</ul>' : `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}</div>
      </div>
      <div>
        <div class="card">${action}</div>
        <div class="card" style="margin-top:14px"><b>Thử trước khi học</b><p class="muted small">Joy Studio mở miễn phí cho mọi người. Em có thể vào sân chơi để kéo khối, viết code và chạy game ngay.</p><a class="btn ghost" href="/thu-code">🎮 Thử code miễn phí</a></div>
      </div>
    </div>
    <h2 style="margin-top:28px">Đề cương</h2>
    ${!active ? '<p class="muted small">🔒 Nội dung bài học (video, nhiệm vụ, kiểm tra) mở khi em ghi danh khóa này.</p>' : ''}
    <div class="outline">${modules.map(m => `<div class="mod"><h4>${esc(m.title)}</h4>${byMod(m).map(lessonRow).join('')}</div>`).join('')}
      ${byMod(null).length ? `<div class="mod">${byMod(null).map(lessonRow).join('')}</div>` : ''}</div>`;

  const form = app.querySelector('.js-code');
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('/enroll/redeem', { method: 'POST', body: { code: form.code.value } });
      toast('Kích hoạt thành công: ' + r.courses.join(', '), 'ok');
      load();
    } catch (ex) { toast(ex.message, 'err'); }
  };
  const free = app.querySelector('.js-free');
  if (free) free.onclick = async () => {
    try { await api(`/courses/${c.id}/enroll`, { method: 'POST' }); toast('Đã ghi danh khóa miễn phí.', 'ok'); load(); }
    catch (ex) { toast(ex.message, 'err'); }
  };
}
load();
