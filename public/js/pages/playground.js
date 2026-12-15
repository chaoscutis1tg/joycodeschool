// Sân chơi code miễn phí: ai cũng dùng được, không cần đăng nhập.
// Khách: dự án lưu trên trình duyệt (localStorage). Có tài khoản: lưu thêm lên máy chủ.
/* global JoyTemplates */
import { api, mountHeader, toast, modal, esc, fmtDate } from '../common.js';
import { createStudio } from '../studio/studio.js';
import { mountJoy } from '../joy.js';

const LOCAL_KEY = 'jc_play_current';
const user = await mountHeader('play');
const $ = s => document.querySelector(s);
const titleInput = $('.js-title');

let state = { serverId: null, revision: null };
let saved = null;
try { saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); } catch (_) { saved = null; }
const start = saved && saved.project ? saved : { title: 'Nhặt xu', project: JoyTemplates.TEMPLATES[0].project };
titleInput.value = start.title || 'Dự án của em';
if (saved && saved.serverId && user) state = { serverId: saved.serverId, revision: saved.revision || null };

const studio = createStudio($('#studio'), { project: start.project, loggedIn: !!user, mentor: false });
// Joy – trợ giảng nổi: giải thích lỗi, giải thích code, trả lời câu hỏi
const joy = mountJoy({ loggedIn: !!user, where: 'play', getContext: () => {
  const e = studio.lastError(); const p = studio.getProject();
  return { code: studio.effectiveCode(), lang: p.mode === 'cpp' || p.lang === 'cpp' ? 'cpp' : 'python', error: e ? `${e.line ? 'Dòng ' + e.line + ': ' : ''}${e.raw || e.friendly}` : '', selection: studio.cm.getSelection() };
} });
studio.on('error', err => joy.nudge(`Joy thấy lỗi${err.line ? ' ở dòng ' + err.line : ''}. Bấm vào đây để Joy giải thích nhé!`, 'explain_error'));
window.joyStudio = studio; // tiện kiểm thử, gỡ lỗi
updateWhere();

studio.on('change', p => {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ title: titleInput.value, project: p, serverId: state.serverId, revision: state.revision })); studio.setSaveStatus('Đã lưu nháp trên trình duyệt'); }
  catch (_) { studio.setSaveStatus('Không lưu được nháp (bộ nhớ trình duyệt đầy)'); }
});
titleInput.addEventListener('change', () => studio.getProject() && localStorage.setItem(LOCAL_KEY, JSON.stringify({ title: titleInput.value, project: studio.getProject(), serverId: state.serverId, revision: state.revision })));

function updateWhere() {
  $('.js-where').textContent = user ? (state.serverId ? 'Dự án đang lưu trong tài khoản của em' : 'Chưa lưu vào tài khoản') : 'Khách: dự án chỉ lưu trên trình duyệt này. Tải về để giữ lâu dài.';
  $('.js-mine').hidden = !user;
}

function loadProject(title, project, serverId = null, revision = null) {
  state = { serverId, revision };
  titleInput.value = title;
  studio.setProject(project);
  localStorage.setItem(LOCAL_KEY, JSON.stringify({ title, project, serverId, revision }));
  updateWhere();
}

$('.js-new').onclick = () => {
  const m = modal(`<h2>Chọn game mẫu hoặc dự án trống</h2>
    <p class="muted">Game mẫu là bản cơ bản để em thử và sửa tùy thích.</p>
    <div class="course-grid">${JoyTemplates.TEMPLATES.map(t => `
      <a class="course-card js-tpl" href="#" data-id="${t.id}"><div class="cover">${t.emoji}</div><div class="body"><h3>${esc(t.title)}</h3><span class="muted small">${esc(t.desc)}</span></div></a>`).join('')}</div>`, { wide: true });
  m.el.querySelectorAll('.js-tpl').forEach(a => a.onclick = e => {
    e.preventDefault();
    const t = JoyTemplates.TEMPLATES.find(x => x.id === a.dataset.id);
    if (!confirm(`Mở "${t.title}"? Dự án đang làm sẽ được thay thế (hãy Lưu hoặc Tải về trước nếu cần).`)) return;
    loadProject(t.title, t.project);
    m.close();
  });
};

$('.js-save').onclick = async () => {
  const project = studio.getProject();
  const title = titleInput.value.trim() || 'Dự án của em';
  localStorage.setItem(LOCAL_KEY, JSON.stringify({ title, project, serverId: state.serverId, revision: state.revision }));
  if (!user) { toast('Đã lưu trên trình duyệt này. Muốn giữ lâu dài, bấm “Tải về”.', 'ok'); return; }
  try {
    if (state.serverId) {
      const r = await api(`/me/projects/${state.serverId}`, { method: 'PUT', body: { title, data: project, revision: state.revision } });
      state.revision = r.revision;
    } else {
      const r = await api('/me/projects', { method: 'POST', body: { title, data: project } });
      state.serverId = r.id; state.revision = r.revision;
    }
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ title, project, serverId: state.serverId, revision: state.revision }));
    updateWhere();
    toast('Đã lưu vào tài khoản.', 'ok');
  } catch (e) { toast(e.message, 'err'); }
};

$('.js-mine').onclick = async () => {
  const { projects } = await api('/me/projects');
  const m = modal(`<h2>Dự án của tôi</h2>${projects.length ? `<table class="tbl"><tr><th>Tên</th><th>Sửa lần cuối</th><th></th></tr>${projects.map(p => `
    <tr><td>${esc(p.title)}</td><td>${fmtDate(p.updated_at)}</td><td class="row"><button class="btn small js-open" data-id="${p.id}">Mở</button><button class="btn small ghost js-del" data-id="${p.id}">Xóa</button></td></tr>`).join('')}</table>` : '<p class="empty">Chưa có dự án nào được lưu vào tài khoản.</p>'}`);
  m.el.querySelectorAll('.js-open').forEach(b => b.onclick = async () => {
    const { project } = await api(`/me/projects/${b.dataset.id}`);
    loadProject(project.title, project.data, project.id, project.revision);
    m.close();
  });
  m.el.querySelectorAll('.js-del').forEach(b => b.onclick = async () => {
    if (!confirm('Xóa dự án này khỏi tài khoản?')) return;
    await api(`/me/projects/${b.dataset.id}`, { method: 'DELETE' });
    if (+b.dataset.id === state.serverId) { state.serverId = null; updateWhere(); }
    b.closest('tr').remove();
  });
};

$('.js-export').onclick = () => {
  const data = JSON.stringify({ app: 'joycoder', title: titleInput.value, project: studio.getProject() }, null, 1);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = (titleInput.value.trim() || 'du-an').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/[^\w-]+/g, '-') + '.joy';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

$('.js-import').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 3e6) throw new Error('File quá lớn (tối đa 3 MB).');
    const text = await f.text();
    const base = f.name.replace(/\.\w+$/, '');
    // Mở thẳng file code: .py → Python thuần, .cpp/.c/.cc → C++ thuần
    if (/\.(py|txt)$/i.test(f.name)) { loadProject(base, { version: 1, mode: 'python', level: 4, code: text }); toast('Đã mở file Python.', 'ok'); }
    else if (/\.(cpp|cc|cxx|c|h|hpp)$/i.test(f.name)) { loadProject(base, { version: 1, mode: 'cpp', level: 4, code: text }); toast('Đã mở file C++.', 'ok'); }
    else {
      let d;
      try { d = JSON.parse(text); } catch (_) { throw new Error('File này không phải dự án JOYCODER. Hãy chọn file .joy đã tải về, hoặc file code .py / .cpp.'); }
      if (!d || !d.project) throw new Error('File không đúng định dạng dự án JOYCODER.');
      loadProject(d.title || base, d.project);
      toast('Đã mở dự án từ file.', 'ok');
    }
  } catch (err) { toast(err.message, 'err'); }
  e.target.value = '';
};
