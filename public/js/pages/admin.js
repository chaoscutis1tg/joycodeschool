// Trang quản trị: học sinh, ghi danh, mã kích hoạt, khóa học, nhật ký
import { api, mountHeader, esc, toast, modal, fmtDate, fmtTime, STATE_VI } from '../common.js';

const user = await mountHeader('admin');
const app = document.getElementById('app');
if (!user || user.role !== 'admin') {
  app.innerHTML = `<div class="empty"><h2>Trang này dành cho quản trị viên</h2><a class="btn" href="/dang-nhap?next=/quan-tri">Đăng nhập</a></div>`;
  throw new Error('stop');
}

let courses = [];
async function loadCourses() { courses = (await api('/admin/courses')).courses; }
await loadCourses();

app.innerHTML = `
  <div class="row" style="justify-content:space-between"><h1>Quản trị</h1><span class="muted small">Đăng nhập: ${esc(user.username)}</span></div>
  <div class="stats" id="stats"></div>
  <div class="admin-tabs">
    <button data-tab="stats" class="active">📊 Thống kê</button><button data-tab="students">👩‍🎓 Học sinh</button><button data-tab="courses">📚 Khóa học</button>
    <button data-tab="codes">🎟 Mã kích hoạt</button><button data-tab="arena">🏆 Lôi Đài</button><button data-tab="ai">🤖 AI Mentor</button><button data-tab="audit">📜 Nhật ký</button>
  </div>
  <div id="tab"></div>`;
const tabEl = document.getElementById('tab');
app.querySelectorAll('.admin-tabs button').forEach(b => b.onclick = () => {
  app.querySelectorAll('.admin-tabs button').forEach(x => x.classList.toggle('active', x === b));
  clearInterval(statTimer);
  ({ stats: tabStats, students: tabStudents, courses: tabCourses, codes: tabCodes, arena: tabArena, ai: tabAI, audit: tabAudit })[b.dataset.tab]();
});
async function loadStats() {
  const s = await api('/admin/stats');
  document.getElementById('stats').innerHTML = `
    <div class="card"><b>${s.students}</b><span class="muted">học sinh</span></div>
    <div class="card"><b>${s.enrollments}</b><span class="muted">lượt ghi danh hiệu lực</span></div>
    <div class="card"><b>${s.courses}</b><span class="muted">khóa đang mở</span></div>
    <div class="card"><b>${s.codes_unused}</b><span class="muted">lượt mã chưa dùng</span></div>`;
}
loadStats();

const courseOptions = (sel, withEmpty = 'Tất cả khóa') => `${withEmpty ? `<option value="">${withEmpty}</option>` : ''}${courses.map(c => `<option value="${c.id}" ${String(sel) === String(c.id) ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}`;
function downloadCsv(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name; a.click();
}
function printCards(list) {
  const w = window.open('', '_blank');
  w.document.write(`<html><head><title>Thẻ đăng nhập</title><style>body{font-family:Arial;display:flex;flex-wrap:wrap;gap:10px;padding:10px}
    .c{border:2px dashed #17365d;border-radius:10px;padding:12px;width:300px}.c b{color:#17365d}h3{margin:0 0 6px}</style></head><body>
    ${list.map(s => `<div class="c"><h3>🎮 JOYCODER</h3>${esc(s.full_name || '')}<br>Trang: <b>${location.host}</b><br>Tên đăng nhập: <b>${esc(s.username)}</b><br>Mật khẩu: <b>${esc(s.password)}</b></div>`).join('')}
    <script>window.print()<\/script></body></html>`);
  w.document.close();
}

// ================= THỐNG KÊ =================
let statPeriod = 'day', statTimer = null;
const METRICS = [
  ['trial', 'Người dùng thử', 'Khách chưa đăng nhập đã mở Sân chơi code hoặc bấm Chạy'],
  ['signups', 'Người đăng ký', 'Tài khoản học sinh mới (tự đăng ký + trung tâm tạo)'],
  ['buyers', 'Người mua khóa học', 'Học sinh được mở khóa có phí (nhập mã hoặc trung tâm ghi danh)'],
  ['active', 'Người hoạt động', 'Số người (trình duyệt hoặc tài khoản) có vào trang'],
  ['submissions', 'Bài nộp Lôi Đài', 'Số lần nộp bài thi'],
];
const PERIOD_VI = { day: ['Ngày', 'hôm nay', 'hôm qua', '30 ngày gần nhất'], week: ['Tuần', 'tuần này', 'tuần trước', '12 tuần gần nhất'], month: ['Tháng', 'tháng này', 'tháng trước', '12 tháng gần nhất'], year: ['Năm', 'năm nay', 'năm trước', '5 năm gần nhất'] };
function barChart(series, key) {
  const W = 520, H = 150, padL = 30, padB = 22, padT = 8;
  const vals = series.map(s => s[key]);
  const max = Math.max(1, ...vals);
  const nice = max <= 5 ? max : Math.ceil(max / Math.pow(10, Math.floor(Math.log10(max)) - 0) * 1) * Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.max(nice, max);
  const n = series.length, slot = (W - padL) / n, bw = Math.max(3, Math.min(28, slot - 2));
  const y = v => H - padB - (v / top) * (H - padB - padT);
  const every = Math.ceil(n / 8);
  let g = `<line x1="${padL}" x2="${W}" y1="${H - padB}" y2="${H - padB}" class="ax"/><line x1="${padL}" x2="${W}" y1="${y(top)}" y2="${y(top)}" class="grid"/><line x1="${padL}" x2="${W}" y1="${y(top / 2)}" y2="${y(top / 2)}" class="grid"/>
    <text x="${padL - 6}" y="${y(top) + 4}" class="tick" text-anchor="end">${top}</text><text x="${padL - 6}" y="${y(top / 2) + 4}" class="tick" text-anchor="end">${Math.round(top / 2 * 10) / 10}</text><text x="${padL - 6}" y="${H - padB + 4}" class="tick" text-anchor="end">0</text>`;
  series.forEach((s, i) => {
    const x = padL + i * slot + (slot - bw) / 2, v = s[key], yy = y(v), h = H - padB - yy;
    const tip = `${s.from === s.to ? s.from.split('-').reverse().join('/') : s.from.split('-').reverse().join('/') + ' – ' + s.to.split('-').reverse().join('/')}: ${v}`;
    g += `<g class="bar"><rect class="hit" x="${padL + i * slot}" y="${padT}" width="${slot}" height="${H - padB - padT}"><title>${tip}</title></rect>`;
    if (v > 0) g += `<path d="M${x},${H - padB} V${yy + Math.min(4, h)} q0,-${Math.min(4, h)} ${Math.min(4, bw / 2)},-${Math.min(4, h)} H${x + bw - Math.min(4, bw / 2)} q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, h)} V${H - padB} Z"><title>${tip}</title></path>`;
    g += '</g>';
    if ((i % every === 0 && n - 1 - i >= every * 0.6) || i === n - 1) g += `<text x="${padL + i * slot + slot / 2}" y="${H - 6}" class="tick" text-anchor="middle">${esc(s.label)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="mini-chart" role="img" aria-label="Biểu đồ cột">${g}</svg>`;
}
async function tabStats() {
  clearInterval(statTimer);
  tabEl.innerHTML = `<div class="stat-head row">
      <div class="seg">${Object.entries(PERIOD_VI).map(([k, v]) => `<button data-p="${k}" class="${k === statPeriod ? 'on' : ''}">${v[0]}</button>`).join('')}</div>
      <span class="muted small js-range"></span>
      <label class="row small" style="margin-left:auto"><input type="checkbox" class="js-tbl"> Xem dạng bảng</label>
      <button class="btn small ghost js-scsv">⬇ CSV</button></div>
    <div class="kpis js-kpi">Đang tải…</div>
    <div class="js-charts"></div>`;
  let data = null;
  const show = () => {
    const P = PERIOD_VI[data.period], S = data.series, cur = S[S.length - 1], prev = S[S.length - 2] || {};
    tabEl.querySelector('.js-range').textContent = P[3] + ' · giờ Việt Nam';
    const delta = k => { const d = cur[k] - (prev[k] || 0); return d === 0 ? `<span class="muted">bằng ${P[2]}</span>` : `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)} so với ${P[2]}</span>`; };
    tabEl.querySelector('.js-kpi').innerHTML = `
      <div class="kpi live"><span class="k-lbl"><i class="dot"></i> Đang sử dụng ngay lúc này</span><b>${data.online.total}</b><span class="small">${data.online.users} học sinh đăng nhập · ${data.online.guests} khách</span><span class="small muted">trong 5 phút qua, tự cập nhật</span></div>
      ${METRICS.slice(0, 4).map(([k, name]) => `<div class="kpi"><span class="k-lbl">${name} – ${P[1]}</span><b>${cur[k]}</b><span class="small">${delta(k)}</span></div>`).join('')}
      <div class="kpi"><span class="k-lbl">Tổng cộng từ trước tới nay</span><span class="small">👩‍🎓 <b class="sm">${data.totals.students}</b> học sinh (${data.totals.self_signups} tự đăng ký)</span><span class="small">💳 <b class="sm">${data.totals.buyers}</b> đã mua khóa · 📚 <b class="sm">${data.totals.learning}</b> đang học</span><span class="small">🧪 <b class="sm">${data.totals.trial_all}</b> khách từng dùng thử</span></div>`;
    const asTable = tabEl.querySelector('.js-tbl').checked;
    tabEl.querySelector('.js-charts').innerHTML = asTable
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${P[0]}</th>${METRICS.map(m => `<th>${m[1]}</th>`).join('')}<th>Trong đó tự đăng ký</th></tr></thead><tbody>${S.slice().reverse().map(s => `<tr><td>${s.from === s.to ? s.from.split('-').reverse().join('/') : s.from.split('-').reverse().join('/') + ' – ' + s.to.split('-').reverse().join('/')}</td>${METRICS.map(m => `<td>${s[m[0]]}</td>`).join('')}<td>${s.signups_self}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="charts">${METRICS.map(([k, name, help]) => `<div class="card chart-card"><div class="row" style="justify-content:space-between"><h4>${name}</h4><span class="muted small">tổng ${S.reduce((a, s) => a + s[k], 0)}</span></div><p class="muted small">${help}</p>${barChart(S, k)}</div>`).join('')}</div>`;
  };
  const load = async () => { data = await api('/admin/stats/series?period=' + statPeriod); show(); };
  tabEl.querySelectorAll('.seg button').forEach(b => b.onclick = () => { statPeriod = b.dataset.p; tabEl.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); load(); });
  tabEl.querySelector('.js-tbl').onchange = show;
  tabEl.querySelector('.js-scsv').onclick = () => data && downloadCsv(`thong-ke-${data.period}.csv`, [['Từ ngày', 'Đến ngày', ...METRICS.map(m => m[1]), 'Tự đăng ký'], ...data.series.map(s => [s.from, s.to, ...METRICS.map(m => s[m[0]]), s.signups_self])]);
  await load();
  statTimer = setInterval(() => { if (document.body.contains(tabEl.querySelector('.js-kpi'))) load(); else clearInterval(statTimer); }, 30000);
}

// ================= HỌC SINH =================
let stuFilter = { q: '', course: '', status: '' };
async function tabStudents() {
  tabEl.innerHTML = `
    <div class="row" style="margin-bottom:12px">
      <input class="js-q" placeholder="Tìm tên hoặc tên đăng nhập" value="${esc(stuFilter.q)}" style="width:240px">
      <select class="js-course">${courseOptions(stuFilter.course)}</select>
      <select class="js-status"><option value="">Mọi trạng thái</option><option value="active">Đang hoạt động</option><option value="locked">Đã khóa</option><option value="no_consent">Chưa có đồng ý PH</option><option value="self">Tự đăng ký trên trang</option></select>
      <span class="st-spacer"></span>
      <button class="btn ghost js-enroll-sel">Ghi danh học sinh đã chọn</button>
      <button class="btn ghost js-import">⬆ Nhập danh sách</button>
      <button class="btn js-add">+ Thêm học sinh</button>
    </div>
    <div class="js-list"><div class="empty">Đang tải…</div></div>`;
  tabEl.querySelector('.js-status').value = stuFilter.status;
  const reload = async () => {
    const qs = new URLSearchParams(stuFilter).toString();
    const { students } = await api('/admin/students?' + qs);
    tabEl.querySelector('.js-list').innerHTML = students.length ? `<table class="tbl"><tr><th><input type="checkbox" class="js-all"></th><th>Họ tên</th><th>Tên đăng nhập</th><th>Lớp · Trường</th><th>SĐT phụ huynh · Email</th><th>Khóa</th><th>Đồng ý PH</th><th>Trạng thái</th><th>Ngày tạo</th><th>Lần học gần nhất</th></tr>
      ${students.map(s => `<tr class="click" data-id="${s.id}"><td><input type="checkbox" class="js-sel" value="${s.id}"></td><td><b>${esc(s.full_name)}</b>${s.signup_source === 'self' ? ' <span class="pill blue" title="Tự đăng ký trên trang">Tự ĐK</span>' : ''}</td><td>${esc(s.username)}</td>
        <td class="small">${esc(s.school_grade || '—')}${s.school ? '<br>' + esc(s.school) : ''}</td><td class="small">${esc(s.guardian_contact || '—')}${s.email ? '<br>' + esc(s.email) : ''}</td>
        <td>${s.course_count}</td><td>${s.consent_account ? '<span class="pill green">Có</span>' : '<span class="pill red">Chưa</span>'}</td>
        <td>${s.status === 'active' ? 'Hoạt động' : '<span class="pill red">Đã khóa</span>'}</td><td>${fmtDate(s.created_at)}</td><td>${fmtDate(s.last_login_at)}</td></tr>`).join('')}</table>
      <p class="muted small">${students.length} học sinh</p>` : '<div class="empty">Không có học sinh phù hợp.</div>';
    tabEl.querySelectorAll('tr.click').forEach(tr => tr.onclick = e => { if (!e.target.closest('input')) studentDetail(+tr.dataset.id, reload); });
    const all = tabEl.querySelector('.js-all');
    if (all) all.onchange = () => tabEl.querySelectorAll('.js-sel').forEach(c => { c.checked = all.checked; });
  };
  let t;
  tabEl.querySelector('.js-q').oninput = e => { clearTimeout(t); t = setTimeout(() => { stuFilter.q = e.target.value; reload(); }, 300); };
  tabEl.querySelector('.js-course').onchange = e => { stuFilter.course = e.target.value; reload(); };
  tabEl.querySelector('.js-status').onchange = e => { stuFilter.status = e.target.value; reload(); };
  tabEl.querySelector('.js-add').onclick = () => addStudent(reload);
  tabEl.querySelector('.js-import').onclick = () => importStudents(reload);
  tabEl.querySelector('.js-enroll-sel').onclick = () => {
    const ids = [...tabEl.querySelectorAll('.js-sel:checked')].map(c => +c.value);
    if (!ids.length) return toast('Hãy tích chọn học sinh trong bảng trước.', 'err');
    enrollDialog(ids, reload);
  };
  reload();
}

function studentForm(s = {}) {
  return `<div class="grid2">
    <label class="field"><span>Họ tên *</span><input name="full_name" value="${esc(s.full_name || '')}" required></label>
    <label class="field"><span>Tên hiển thị</span><input name="display_name" value="${esc(s.display_name || '')}" placeholder="Tự lấy tên cuối"></label>
    <label class="field"><span>Năm sinh</span><input name="birth_year" type="number" value="${s.birth_year || ''}"></label>
    <label class="field"><span>Lớp ở trường</span><input name="school_grade" value="${esc(s.school_grade || '')}"></label>
    <label class="field"><span>Phụ huynh</span><input name="guardian_name" value="${esc(s.guardian_name || '')}"></label>
    <label class="field"><span>SĐT / liên hệ phụ huynh</span><input name="guardian_contact" value="${esc(s.guardian_contact || '')}"></label>
    <label class="field"><span>Trường</span><input name="school" value="${esc(s.school || '')}"></label>
    <label class="field"><span>Email</span><input name="email" type="email" value="${esc(s.email || '')}"></label>
  </div>
  <label class="field"><span>Ghi chú nội bộ (học sinh không thấy; không ghi nhận xét nhạy cảm)</span><textarea name="internal_note" rows="2">${esc(s.internal_note || '')}</textarea></label>
  <label class="row"><input type="checkbox" name="consent_account" ${s.consent_account ? 'checked' : ''}> Đã có đồng ý của phụ huynh cho tài khoản và học tập</label>`;
}
const formData = f => {
  const o = Object.fromEntries(new FormData(f));
  o.consent_account = f.consent_account ? f.consent_account.checked : false;
  return o;
};

function addStudent(after) {
  const m = modal(`<h2>Thêm học sinh</h2><form>${studentForm({ consent_account: 1 })}
    <label class="field" style="margin-top:8px"><span>Tên đăng nhập (để trống để tự tạo)</span><input name="username"></label>
    <button class="btn">Tạo tài khoản</button></form>`);
  const f = m.el.querySelector('form');
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      const { student } = await api('/admin/students', { method: 'POST', body: formData(f) });
      m.el.innerHTML = `<h2>Đã tạo tài khoản</h2><div class="card"><p>${esc(student.full_name)}</p><p>Tên đăng nhập: <b>${esc(student.username)}</b><br>Mật khẩu tạm: <b>${esc(student.password)}</b></p></div>
        <p class="muted small">Mật khẩu chỉ hiện một lần. Học sinh được nhắc đổi mật khẩu sau khi đăng nhập.</p>
        <button class="btn js-print">🖨 In thẻ đăng nhập</button> <button class="btn ghost js-close">Đóng</button>`;
      m.el.querySelector('.js-print').onclick = () => printCards([student]);
      m.el.querySelector('.js-close').onclick = m.close;
      after(); loadStats();
    } catch (ex) { toast(ex.message, 'err'); }
  };
}

function importStudents(after) {
  const m = modal(`<h2>Nhập danh sách học sinh</h2>
    <p class="muted small">Mỗi dòng một học sinh: <code>Họ tên, Năm sinh, Lớp, Phụ huynh, Liên hệ</code>. Có thể dán trực tiếp từ Excel (các cột cách nhau bằng Tab).</p>
    <textarea class="js-csv" rows="8" placeholder="Nguyễn Minh Khang, 2014, Lớp 6, Nguyễn Văn Hải, 0912xxxxxx&#10;Trần Thảo Vy, 2015, Lớp 5, Trần Thị Mai, 0987xxxxxx"></textarea>
    <label class="row" style="margin:8px 0"><input type="checkbox" class="js-consent"> Đã có đồng ý của phụ huynh cho tất cả học sinh trong danh sách</label>
    <button class="btn js-go">Tạo tài khoản</button><div class="js-out"></div>`, { wide: true });
  m.el.querySelector('.js-go').onclick = async () => {
    try {
      const r = await api('/admin/students/import', { method: 'POST', body: { csv: m.el.querySelector('.js-csv').value, consent_account: m.el.querySelector('.js-consent').checked } });
      m.el.querySelector('.js-out').innerHTML = `<h3 style="margin-top:16px">Đã tạo ${r.created.length} tài khoản</h3>
        ${r.created.length ? `<table class="tbl"><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Mật khẩu tạm</th></tr>${r.created.map(s => `<tr><td>${esc(s.full_name)}</td><td>${esc(s.username)}</td><td><b>${esc(s.password)}</b></td></tr>`).join('')}</table>
        <p class="row" style="margin-top:10px"><button class="btn js-csvdl">⬇ Tải danh sách (CSV)</button><button class="btn ghost js-print">🖨 In thẻ đăng nhập</button><span class="muted small">Mật khẩu chỉ hiện một lần – hãy tải hoặc in ngay.</span></p>` : ''}
        ${r.errors.length ? `<h4>Dòng bị lỗi</h4><ul>${r.errors.map(e => `<li>Dòng ${e.line}: ${esc(e.text)} – <b>${esc(e.error)}</b></li>`).join('')}</ul>` : ''}`;
      const dl = m.el.querySelector('.js-csvdl');
      if (dl) dl.onclick = () => downloadCsv('tai-khoan-hoc-sinh.csv', [['Họ tên', 'Tên đăng nhập', 'Mật khẩu tạm'], ...r.created.map(s => [s.full_name, s.username, s.password])]);
      const pr = m.el.querySelector('.js-print');
      if (pr) pr.onclick = () => printCards(r.created);
      after(); loadStats();
    } catch (ex) { toast(ex.message, 'err'); }
  };
}

function enrollDialog(ids, after) {
  const m = modal(`<h2>Ghi danh ${ids.length} học sinh</h2>
    <label class="field"><span>Khóa học</span><select class="js-c">${courseOptions('', '')}</select></label>
    <label class="field"><span>Số ngày truy cập (để trống = theo cấu hình khóa)</span><input class="js-d" type="number" min="1"></label>
    <button class="btn js-go">Ghi danh</button>`);
  m.el.querySelector('.js-go').onclick = async () => {
    try {
      const r = await api('/admin/enrollments', { method: 'POST', body: { userIds: ids, courseId: +m.el.querySelector('.js-c').value, days: m.el.querySelector('.js-d').value } });
      const bad = r.results.filter(x => x.error);
      toast(`Đã ghi danh ${r.results.length - bad.length} học sinh${bad.length ? `, ${bad.length} học sinh chưa có đồng ý của phụ huynh` : ''}.`, bad.length ? 'err' : 'ok', 6000);
      m.close(); after(); loadStats();
    } catch (ex) { toast(ex.message, 'err'); }
  };
}

async function studentDetail(id, after) {
  const d = await api('/admin/students/' + id);
  const s = d.student;
  const m = modal(`<h2>${esc(s.full_name)} <span class="muted small">@${esc(s.username)}</span></h2>
    <div class="row small muted" style="margin-bottom:10px">Tạo ngày ${fmtDate(s.created_at)} · Đăng nhập gần nhất ${fmtDate(s.last_login_at)} · ${d.activity.steps_last_7_days} bước học trong 7 ngày qua · ${d.projects.length} dự án</div>
    <form class="js-f">${studentForm(s)}<p class="row"><button class="btn">Lưu thông tin</button>
      <button type="button" class="btn ghost js-reset">🔑 Đặt lại mật khẩu</button>
      <button type="button" class="btn ${s.status === 'active' ? 'warn' : 'run'} js-lock">${s.status === 'active' ? 'Khóa tài khoản' : 'Mở khóa'}</button>
      <button type="button" class="btn danger js-del">Xóa</button></p></form>
    <h3>Khóa học đã ghi danh</h3>
    ${d.enrollments.length ? `<table class="tbl"><tr><th>Khóa</th><th>Trạng thái</th><th>Tiến độ</th><th>Hạn</th><th>Nguồn</th><th></th></tr>${d.enrollments.map(e => `
      <tr><td>${esc(e.title)}</td><td>${STATE_VI[e.state]}</td><td>${e.completed}/${e.required} bài (${e.percent}%)</td><td>${fmtDate(e.expires_at)}</td><td>${{ admin: 'Trung tâm', code: 'Mã kích hoạt', self: 'Tự đăng ký' }[e.source] || e.source}</td>
      <td class="row"><button class="btn small ghost" data-e="${e.id}" data-a="extend">+30 ngày</button>
        ${e.status === 'paused' || e.status === 'cancelled' ? `<button class="btn small run" data-e="${e.id}" data-a="active">Kích hoạt</button>` : `<button class="btn small warn" data-e="${e.id}" data-a="paused">Tạm dừng</button><button class="btn small danger" data-e="${e.id}" data-a="cancelled">Hủy</button>`}</td></tr>`).join('')}</table>` : '<p class="muted">Chưa ghi danh khóa nào.</p>'}
    <div class="row" style="margin-top:10px"><select class="js-ec">${courseOptions('', '')}</select><button class="btn js-enroll">Ghi danh vào khóa</button></div>`, { wide: true });
  const f = m.el.querySelector('.js-f');
  const refresh = () => { m.close(); studentDetail(id, after); after(); };
  f.onsubmit = async e => { e.preventDefault(); try { await api('/admin/students/' + id, { method: 'PATCH', body: formData(f) }); toast('Đã lưu.', 'ok'); refresh(); } catch (ex) { toast(ex.message, 'err'); } };
  m.el.querySelector('.js-reset').onclick = async () => {
    if (!confirm('Tạo mật khẩu tạm mới cho học sinh này?')) return;
    const r = await api(`/admin/students/${id}/reset-password`, { method: 'POST' });
    alert(`Tên đăng nhập: ${r.username}\nMật khẩu tạm mới: ${r.password}\n\n(Mật khẩu chỉ hiện một lần)`);
  };
  m.el.querySelector('.js-lock').onclick = async () => { await api('/admin/students/' + id, { method: 'PATCH', body: { status: s.status === 'active' ? 'locked' : 'active' } }); refresh(); };
  m.el.querySelector('.js-del').onclick = async () => {
    if (prompt(`Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu học tập của ${s.full_name}? Gõ XOA để xác nhận.`) !== 'XOA') return;
    await api('/admin/students/' + id, { method: 'DELETE' }); m.close(); after(); loadStats();
  };
  m.el.querySelectorAll('[data-e]').forEach(b => b.onclick = async () => {
    const body = b.dataset.a === 'extend' ? { extendDays: 30 } : { status: b.dataset.a };
    if (b.dataset.a === 'cancelled' && !confirm('Hủy ghi danh? Phần lý thuyết của khóa sẽ bị khóa với học sinh này.')) return;
    await api('/admin/enrollments/' + b.dataset.e, { method: 'PATCH', body }); refresh();
  });
  m.el.querySelector('.js-enroll').onclick = async () => {
    const r = await api('/admin/enrollments', { method: 'POST', body: { userIds: [id], courseId: +m.el.querySelector('.js-ec').value } });
    if (r.results[0] && r.results[0].error) toast(r.results[0].error, 'err'); else toast('Đã ghi danh.', 'ok');
    refresh();
  };
}

// ================= MÃ KÍCH HOẠT =================
let codeFilter = { q: '', state: '', batch: '' };
async function tabCodes() {
  tabEl.innerHTML = `
    <details class="card code-new" ${courses.length ? '' : 'open'}><summary><b>➕ Tạo lô mã mới</b> <span class="muted small">– bấm để mở</span></summary>
      <div class="field"><span>Mở các khóa (chọn nhiều = mã combo)</span><div class="row">${courses.map(c => `<label class="row chk"><input type="checkbox" class="js-cc" value="${c.id}"> ${esc(c.title)}</label>`).join('')}</div></div>
      <div class="grid4">
        <label class="field"><span>Số mã</span><input class="js-n" type="number" value="10" min="1" max="500"></label>
        <label class="field"><span>Mỗi mã dùng được (lượt)</span><input class="js-max" type="number" value="1" min="1"></label>
        <label class="field"><span>Mã hết hạn sau (ngày)</span><input class="js-exp" type="number" placeholder="Không hết hạn"></label>
        <label class="field"><span>Thời hạn học (ngày)</span><input class="js-acc" type="number" placeholder="Theo khóa"></label>
      </div>
      <label class="field"><span>Tên lô (để tra cứu)</span><input class="js-batch" placeholder="VD: Lớp hè 2027 – cơ sở 1"></label>
      <button class="btn js-gen">Tạo mã</button><div class="js-res"></div>
    </details>
    <div class="code-sum js-sum"></div>
    <div class="row code-filter">
      <input class="js-q" placeholder="🔎 Tìm mã, tên lô, tên học sinh, tên đăng nhập…" value="${esc(codeFilter.q)}">
      <select class="js-state">
        <option value="">Mọi trạng thái</option><option value="unused">Chưa dùng</option><option value="partial">Đang dùng (còn lượt)</option>
        <option value="used">Đã dùng hết</option><option value="expired">Hết hạn</option><option value="revoked">Đã thu hồi</option>
      </select>
      <select class="js-batchf"><option value="">Mọi lô</option></select>
      <button class="btn small ghost js-csv">⬇ Xuất CSV (danh sách đang lọc)</button>
    </div>
    <div class="js-list">Đang tải…</div>`;
  const STATE = { unused: ['Chưa dùng', 'green'], partial: ['Đang dùng', 'blue'], used: ['Đã dùng', 'yellow'], expired: ['Hết hạn', 'red'], revoked: ['Đã thu hồi', 'red'] };
  let all = [], shown = [];
  const fmtDT = s => { if (!s) return '—'; const d = new Date(String(s).replace(' ', 'T') + 'Z'); return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  const who = u => `${esc(u.full_name || u.display_name)} <span class="muted">(@${esc(u.username)}${u.school_grade ? ' · ' + esc(u.school_grade) : ''})</span>`;
  const render = () => {
    const q = codeFilter.q.trim().toLowerCase();
    shown = all.filter(c => (!codeFilter.state || c.state === codeFilter.state) && (!codeFilter.batch || (c.batch_label || '') === codeFilter.batch) &&
      (!q || [c.code, c.code_hint, c.batch_label, ...c.users.flatMap(u => [u.username, u.full_name, u.display_name])].some(v => String(v || '').toLowerCase().includes(q))));
    const n = k => all.filter(c => c.state === k).length;
    tabEl.querySelector('.js-sum').innerHTML = `<span><b>${all.length}</b> mã</span><span class="pill green">${n('unused')} chưa dùng</span><span class="pill blue">${n('partial')} đang dùng</span><span class="pill yellow">${n('used')} đã dùng hết</span><span class="pill red">${n('expired') + n('revoked')} hết hạn / thu hồi</span>${shown.length !== all.length ? `<span class="muted">· đang lọc: ${shown.length}</span>` : ''}`;
    tabEl.querySelector('.js-list').innerHTML = shown.length ? `<div class="tbl-wrap"><table class="tbl code-tbl"><thead><tr><th>Mã kích hoạt</th><th>Trạng thái</th><th>Khóa học</th><th>Lượt</th><th>Tài khoản đã dùng mã</th><th>Lô</th><th>Ngày tạo</th><th>Hết hạn</th><th></th></tr></thead><tbody>${shown.map(c => `
      <tr class="${c.state === 'revoked' || c.state === 'expired' ? 'dim' : ''}">
        <td>${c.code ? `<span class="code-full">${esc(c.code)}</span> <button class="btn tiny ghost" data-copy="${esc(c.code)}" title="Sao chép mã">📋</button>` : `<span class="code-full muted" title="Mã tạo trước bản 2.2: máy chủ chỉ còn 4 ký tự cuối">…${esc(c.code_hint)}</span>`}</td>
        <td><span class="pill ${STATE[c.state][1]}">${STATE[c.state][0]}</span></td>
        <td class="small">${c.courses.map(esc).join('<br>')}</td>
        <td>${c.used_count}/${c.max_uses}</td>
        <td class="small">${c.users.length ? c.users.map(u => `<div>👤 ${who(u)}<br><span class="muted">dùng lúc ${fmtDT(u.redeemed_at)}</span></div>`).join('') : '<span class="muted">Chưa ai dùng</span>'}</td>
        <td class="small">${esc(c.batch_label || '—')}</td>
        <td class="small">${fmtDT(c.created_at)}</td>
        <td class="small">${c.expires_at ? fmtDate(c.expires_at) : 'Không'}</td>
        <td>${c.revoked_at ? `<button class="btn tiny ghost" data-restore="${c.id}">Khôi phục</button>` : `<button class="btn tiny ghost" data-r="${c.id}">Thu hồi</button>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Không có mã nào khớp.</p>';
    tabEl.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy).then(() => toast('Đã sao chép ' + b.dataset.copy, 'ok')); });
    tabEl.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { if (!confirm('Thu hồi mã này? Học sinh sẽ không nhập được mã nữa (các khóa đã mở vẫn giữ).')) return; await api(`/admin/codes/${b.dataset.r}/revoke`, { method: 'PATCH' }); reload(); loadStats(); });
    tabEl.querySelectorAll('[data-restore]').forEach(b => b.onclick = async () => { await api(`/admin/codes/${b.dataset.restore}/restore`, { method: 'PATCH' }); reload(); loadStats(); });
  };
  const reload = async () => {
    all = (await api('/admin/codes')).codes;
    const batches = [...new Set(all.map(c => c.batch_label || '').filter(Boolean))];
    const bs = tabEl.querySelector('.js-batchf');
    bs.innerHTML = '<option value="">Mọi lô</option>' + batches.map(b => `<option ${b === codeFilter.batch ? 'selected' : ''}>${esc(b)}</option>`).join('');
    render();
  };
  tabEl.querySelector('.js-state').value = codeFilter.state;
  tabEl.querySelector('.js-q').oninput = e => { codeFilter.q = e.target.value; render(); };
  tabEl.querySelector('.js-state').onchange = e => { codeFilter.state = e.target.value; render(); };
  tabEl.querySelector('.js-batchf').onchange = e => { codeFilter.batch = e.target.value; render(); };
  tabEl.querySelector('.js-csv').onclick = () => downloadCsv('ma-kich-hoat.csv', [['Mã', 'Trạng thái', 'Khóa học', 'Lượt dùng', 'Tối đa', 'Tài khoản đã dùng', 'Lô', 'Ngày tạo', 'Hết hạn'],
    ...shown.map(c => [c.code || '…' + c.code_hint, STATE[c.state][0], c.courses.join(' + '), c.used_count, c.max_uses, c.users.map(u => `${u.full_name || u.display_name} (${u.username}) ${fmtDT(u.redeemed_at)}`).join('; '), c.batch_label, fmtDT(c.created_at), c.expires_at ? fmtDate(c.expires_at) : ''])]);
  tabEl.querySelector('.js-gen').onclick = async () => {
    const courseIds = [...tabEl.querySelectorAll('.js-cc:checked')].map(c => +c.value);
    try {
      const r = await api('/admin/codes', { method: 'POST', body: { courseIds, count: tabEl.querySelector('.js-n').value, maxUses: tabEl.querySelector('.js-max').value, expiresDays: tabEl.querySelector('.js-exp').value, accessDays: tabEl.querySelector('.js-acc').value, batch: tabEl.querySelector('.js-batch').value } });
      tabEl.querySelector('.js-res').innerHTML = `<h4 style="margin-top:14px">✔ Đã tạo ${r.codes.length} mã mới (luôn xem lại được ở bảng bên dưới)</h4><textarea rows="${Math.min(10, r.codes.length + 1)}" readonly>${r.codes.join('\n')}</textarea>
        <p class="row"><button class="btn small js-copy">📋 Sao chép</button><button class="btn small ghost js-dl">⬇ Tải CSV</button></p>`;
      tabEl.querySelector('.js-copy').onclick = () => { navigator.clipboard.writeText(r.codes.join('\n')); toast('Đã sao chép.', 'ok'); };
      tabEl.querySelector('.js-dl').onclick = () => downloadCsv('ma-kich-hoat-moi.csv', [['Mã kích hoạt'], ...r.codes.map(c => [c])]);
      reload(); loadStats();
    } catch (ex) { toast(ex.message, 'err'); }
  };
  reload();
}

// ================= LÔI ĐÀI =================
const toLocalInput = s => { if (!s) return ''; const d = new Date(String(s).replace(' ', 'T') + 'Z'); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const fmtDTa = s => new Date(String(s).replace(' ', 'T') + 'Z').toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const A_STATE = { live: ['Đang diễn ra', 'green'], upcoming: ['Sắp diễn ra', 'blue'], ended: ['Đã kết thúc', ''] };
const V_VI = { AC: 'Đúng hết', PART: 'Một phần', WA: 'Sai', TLE: 'Quá giờ', RE: 'Lỗi chạy', CE: 'Lỗi biên dịch' };
async function tabArena() {
  tabEl.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:12px"><h3 style="margin:0">Các Lôi Đài</h3><button class="btn js-new">➕ Tạo Lôi Đài</button></div><div class="js-list">Đang tải…</div>`;
  const { arenas } = await api('/admin/arenas');
  tabEl.querySelector('.js-list').innerHTML = arenas.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tên</th><th>Trạng thái</th><th>Công bố</th><th>Bắt đầu</th><th>Kết thúc</th><th>Bài</th><th>Võ sĩ</th><th>Bài nộp</th><th></th></tr></thead><tbody>
    ${arenas.map(a => `<tr class="click" data-id="${a.id}"><td><b>${esc(a.title)}</b><br><span class="muted small">/loi-dai/${esc(a.slug)}</span></td><td><span class="pill ${A_STATE[a.state][1]}">${A_STATE[a.state][0]}</span></td>
      <td>${a.status === 'published' ? '<span class="pill green">Đã công bố</span>' : '<span class="pill yellow">Bản nháp</span>'}</td><td class="small">${fmtDTa(a.starts_at)}</td><td class="small">${fmtDTa(a.ends_at)}</td>
      <td>${a.problem_count}</td><td>${a.players}</td><td>${a.submissions}</td><td><a class="btn tiny ghost" href="/loi-dai/${esc(a.slug)}" target="_blank" onclick="event.stopPropagation()">Xem trang</a></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Chưa có Lôi Đài nào. Bấm “Tạo Lôi Đài”.</div>';
  tabEl.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => arenaEditor(+tr.dataset.id));
  tabEl.querySelector('.js-new').onclick = () => arenaForm();
}
function arenaForm(a = null) {
  const now = new Date(); const later = new Date(now.getTime() + 7 * 86400e3);
  const m = modal(`<h2>${a ? 'Sửa Lôi Đài' : 'Tạo Lôi Đài mới'}</h2><form class="js-f">
    <label class="field"><span>Tên Lôi Đài *</span><input name="title" required value="${esc(a ? a.title : '')}" placeholder="Lôi Đài tháng 1"></label>
    <div class="grid2"><label class="field"><span>Bắt đầu *</span><input name="starts_at" type="datetime-local" required value="${a ? toLocalInput(a.starts_at) : toLocalInput(now.toISOString().slice(0, 19).replace('T', ' '))}"></label>
      <label class="field"><span>Kết thúc *</span><input name="ends_at" type="datetime-local" required value="${a ? toLocalInput(a.ends_at) : toLocalInput(later.toISOString().slice(0, 19).replace('T', ' '))}"></label></div>
    <label class="field"><span>Giới thiệu, luật thi (hỗ trợ **đậm**, \`code\`, - gạch đầu dòng)</span><textarea name="description" rows="5">${esc(a ? a.description : '')}</textarea></label>
    <label class="row"><input type="checkbox" name="published" ${!a || a.status === 'published' ? 'checked' : ''}> Công bố (học sinh thấy trên trang Lôi Đài)</label>
    <p class="row"><button class="btn">${a ? 'Lưu' : 'Tạo'}</button>${a ? '<button type="button" class="btn danger js-del">Xóa Lôi Đài</button>' : ''}</p></form>`);
  const f = m.el.querySelector('.js-f');
  f.onsubmit = async e => {
    e.preventDefault();
    const body = { title: f.title.value, description: f.description.value, starts_at: new Date(f.starts_at.value).toISOString(), ends_at: new Date(f.ends_at.value).toISOString(), status: f.published.checked ? 'published' : 'draft' };
    try {
      if (a) { await api('/admin/arenas/' + a.id, { method: 'PATCH', body }); m.close(); arenaEditor(a.id); }
      else { const r = await api('/admin/arenas', { method: 'POST', body }); m.close(); toast('Đã tạo Lôi Đài. Thêm bài thi ở bước tiếp theo.', 'ok'); arenaEditor(r.id); }
    } catch (ex) { toast(ex.message, 'err'); }
  };
  const del = m.el.querySelector('.js-del');
  if (del) del.onclick = async () => { if (!confirm('Xóa Lôi Đài này cùng toàn bộ bài thi và bài nộp? Không khôi phục được.')) return; await api('/admin/arenas/' + a.id, { method: 'DELETE' }); m.close(); tabArena(); };
}
async function arenaEditor(id) {
  const d = await api('/admin/arenas/' + id);
  const a = d.arena;
  tabEl.innerHTML = `<p><a href="#" class="js-back">← Các Lôi Đài</a></p>
    <div class="card"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">${esc(a.title)}</h2>
      <span class="muted small">${fmtDTa(a.starts_at)} – ${fmtDTa(a.ends_at)} · <span class="pill ${A_STATE[a.state][1]}">${A_STATE[a.state][0]}</span> ${a.status === 'published' ? '<span class="pill green">Đã công bố</span>' : '<span class="pill yellow">Bản nháp – học sinh chưa thấy</span>'}</span></div>
      <div class="row"><a class="btn ghost" href="/loi-dai/${esc(a.slug)}" target="_blank">Xem trang</a><button class="btn ghost js-edit">Sửa thông tin</button></div></div></div>
    <div class="row" style="justify-content:space-between;margin:18px 0 8px"><h3 style="margin:0">Bài thi (${d.problems.length})</h3><button class="btn js-addp">➕ Thêm bài</button></div>
    ${d.problems.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Tên bài</th><th>Điểm</th><th>Giới hạn</th><th>Ngôn ngữ</th><th>Độ khó</th><th>Nhóm</th><th>Ví dụ / Test ẩn</th><th>Bài nộp</th><th></th></tr></thead><tbody>
      ${d.problems.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.title)}</b></td><td>${p.points}</td><td>${p.time_limit_ms / 1000} giây</td><td>${p.langs.split(',').map(l => (l === 'cpp' ? 'C++' : 'Python')).join(', ')}</td>
        <td>${({ de: 'Dễ', vua: 'Vừa', kho: 'Khó' })[p.difficulty] || ''}</td><td>${p.groups.length || '–'}${p.editorial ? ' · 📖' : ''}</td><td>${p.samples.length} / ${p.tests.length}${!p.samples.length && !p.tests.length ? ' <span class="pill red">chưa có test</span>' : ''}</td><td>${p.submissions}</td>
        <td class="row"><button class="btn tiny ghost" data-ep="${p.id}">Sửa</button><button class="btn tiny ghost" data-rj="${p.id}" title="Chấm lại mọi bài nộp sau khi sửa test">Chấm lại</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Chưa có bài. Bấm “Thêm bài”.</div>'}
    <h3 style="margin-top:22px">Bảng xếp hạng</h3><div class="js-board"></div>
    <h3 style="margin-top:22px">Bài nộp gần đây</h3><div class="js-subs">Đang tải…</div>`;
  tabEl.querySelector('.js-back').onclick = e => { e.preventDefault(); tabArena(); };
  tabEl.querySelector('.js-edit').onclick = () => arenaForm(a);
  tabEl.querySelector('.js-addp').onclick = () => problemForm(a, null);
  tabEl.querySelectorAll('[data-ep]').forEach(b => b.onclick = () => problemForm(a, d.problems.find(p => p.id === +b.dataset.ep)));
  tabEl.querySelectorAll('[data-rj]').forEach(b => b.onclick = async () => { if (!confirm('Chấm lại toàn bộ bài nộp của bài này?')) return; const r = await api(`/admin/problems/${b.dataset.rj}/rejudge`, { method: 'POST' }); toast(`Đang chấm lại ${r.count} bài nộp.`, 'ok'); });
  tabEl.querySelector('.js-board').innerHTML = d.board.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Hạng</th><th>Học sinh</th>${d.problems.map((p, i) => `<th>Bài ${i + 1}</th>`).join('')}<th>Tổng</th><th>Phút</th><th>Lần nộp</th></tr></thead><tbody>${d.board.map(u => `<tr><td>${u.rank}</td><td>${esc(u.name)} <span class="muted small">${esc(u.grade)}</span></td>${d.problems.map(p => `<td>${u.scores[p.id] == null ? '' : Math.round(u.scores[p.id])}</td>`).join('')}<td><b>${u.total}</b></td><td>${u.penalty}</td><td>${u.tries}</td></tr>`).join('')}</tbody></table></div>
    <p><button class="btn small ghost js-bcsv">⬇ Tải bảng xếp hạng (CSV)</button></p>` : '<p class="muted">Chưa có bài nộp tính điểm.</p>';
  const bc = tabEl.querySelector('.js-bcsv');
  if (bc) bc.onclick = () => downloadCsv(`xep-hang-${a.slug}.csv`, [['Hạng', 'Học sinh', 'Lớp', ...d.problems.map((p, i) => `Bài ${i + 1}`), 'Tổng', 'Phút'], ...d.board.map(u => [u.rank, u.name, u.grade, ...d.problems.map(p => u.scores[p.id] ?? ''), u.total, u.penalty])]);
  const { submissions } = await api(`/admin/arenas/${id}/submissions`);
  tabEl.querySelector('.js-subs').innerHTML = submissions.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Lúc</th><th>Học sinh</th><th>Bài</th><th>Ngôn ngữ</th><th>Kết quả</th><th>Điểm</th><th></th></tr></thead><tbody>${submissions.slice(0, 200).map(s => `<tr><td class="small">${fmtDTa(s.created_at)}</td><td>${esc(s.full_name || s.username)} <span class="muted small">@${esc(s.username)}</span></td><td>${esc(s.problem_title)}</td><td>${s.lang === 'cpp' ? 'C++' : 'Python'}</td>
    <td>${s.status === 'done' ? `${V_VI[s.verdict] || s.verdict} (${s.passed}/${s.total})` : 'Đang chấm'}${s.practice ? ' <span class="pill">luyện tập</span>' : ''}</td><td>${s.score}</td><td><button class="btn tiny ghost" data-code="${s.id}">Xem code</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Chưa có bài nộp.</p>';
  tabEl.querySelectorAll('[data-code]').forEach(b => b.onclick = async () => {
    const { submission: s } = await api('/arena/submissions/' + b.dataset.code);
    modal(`<h3>Bài nộp #${s.id} · ${s.lang === 'cpp' ? 'C++' : 'Python'} · ${V_VI[s.verdict] || s.status}</h3>${s.message ? `<pre class="err">${esc(s.message)}</pre>` : ''}<pre class="md-code" style="max-height:60vh;overflow:auto">${esc(s.code)}</pre>`, { wide: true });
  });
}
// ----- Soạn bài Lôi Đài: nhóm test (bậc), độ khó, lời giải, test lớn -----
const BIG = 4000; // test dài hơn: không đưa vào ô soạn, giữ trong bộ nhớ, hiện tóm tắt
const ioBox = (cls, v, ph) => v.length > BIG
  ? `<div class="${cls} big" data-big="1"><span class="small">📦 Dữ liệu lớn: ${v.length.toLocaleString('vi-VN')} ký tự</span><span class="muted small">${esc(v.slice(0, 80))}…</span><textarea hidden>${esc(v)}</textarea></div>`
  : `<textarea class="${cls}" rows="2" placeholder="${ph}" spellcheck="false">${esc(v)}</textarea>`;
const ioVal = el => (el.tagName === 'TEXTAREA' ? el.value : el.querySelector('textarea').value);
function testRows(list, kind, groups = []) {
  return list.map((t, i) => `<div class="trow" data-kind="${kind}"><span class="tn">${i + 1}</span>
    ${ioBox('ti', t.input, 'Dữ liệu vào')}${ioBox('to', t.output, 'Kết quả đúng')}
    <div class="tside">${kind === 't' && groups.length ? `<select class="tg" title="Nhóm (bậc) của test">${groups.map((g, gi) => `<option value="${gi}" ${(t.g ?? 0) === gi ? 'selected' : ''}>${esc(g.name || 'Nhóm ' + (gi + 1))}</option>`).join('')}</select>` : ''}
      <label class="btn tiny ghost" title="Nạp dữ liệu vào từ tệp .txt">📂 Vào<input type="file" accept=".txt,.in,text/plain" class="js-fin" hidden></label>
      <label class="btn tiny ghost" title="Nạp kết quả đúng từ tệp">📂 Ra<input type="file" accept=".txt,.out,.ans,text/plain" class="js-fout" hidden></label>
      <button type="button" class="btn tiny ghost js-rm" title="Xóa test">✕</button></div></div>`).join('');
}
function problemForm(a, p) {
  let groups = p && p.groups ? p.groups.map(g => ({ ...g })) : [];
  const m = modal(`<h2>${p ? 'Sửa bài' : 'Thêm bài'} – ${esc(a.title)}</h2><form class="js-f">
    <div class="grid4"><label class="field" style="grid-column:span 2"><span>Tên bài *</span><input name="title" required value="${esc(p ? p.title : '')}"></label>
      <label class="field"><span>Độ khó</span><select name="difficulty">${[['de', 'Dễ'], ['vua', 'Vừa'], ['kho', 'Khó']].map(([v, l]) => `<option value="${v}" ${(p ? p.difficulty : 'vua') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Giới hạn thời gian (giây)</span><input name="tl" type="number" step="0.1" min="0.2" max="10" value="${p ? p.time_limit_ms / 1000 : 1}"></label></div>
    <div class="row"><span class="small"><b>Ngôn ngữ được nộp:</b></span><label class="row chk"><input type="checkbox" name="py" ${!p || p.langs.includes('python') ? 'checked' : ''}> Python</label><label class="row chk"><input type="checkbox" name="cpp" ${!p || p.langs.includes('cpp') ? 'checked' : ''}> C++</label>
      <label class="field" style="width:110px"><span>Điểm</span><input name="points" type="number" min="1" value="${p ? p.points : 100}"></label>
      <label class="field" style="margin-left:auto;width:90px"><span>Thứ tự</span><input name="sort" type="number" value="${p ? p.sort : ''}"></label></div>
    <label class="field"><span>Đề bài (hỗ trợ **đậm**, \`code\`, - gạch đầu dòng)</span><textarea name="statement" rows="5">${esc(p ? p.statement : '')}</textarea></label>
    <div class="grid2"><label class="field"><span>Mô tả dữ liệu vào</span><textarea name="input_desc" rows="2">${esc(p ? p.input_desc : '')}</textarea></label>
      <label class="field"><span>Mô tả kết quả</span><textarea name="output_desc" rows="2">${esc(p ? p.output_desc : '')}</textarea></label></div>
    <div class="card grp-ed"><div class="row" style="justify-content:space-between"><h4 style="margin:0">Nhóm test (bậc thang điểm)</h4><button type="button" class="btn tiny ghost js-addg">+ Thêm nhóm</button></div>
      <p class="muted small" style="margin:4px 0 8px">Mỗi nhóm được điểm khi đúng <b>hết</b> test trong nhóm. Gợi ý cho đề “nhiều cách giải”: Nhóm 1 dữ liệu nhỏ (cách đơn giản qua), Nhóm 2–3 dữ liệu lớn dần (cần cách nhanh), nhóm “Đặc biệt” cho trường hợp biên. Không có nhóm: điểm chia đều theo số test đúng.</p>
      <div class="js-groups"></div></div>
    <h4>Ví dụ <span class="muted small">(học sinh thấy; khi có nhóm thì ví dụ không tính điểm)</span></h4><div class="tests-ed js-samples">${testRows(p ? p.samples : [{ input: '', output: '' }], 's')}</div><button type="button" class="btn tiny ghost js-adds">+ Thêm ví dụ</button>
    <h4>Test ẩn <span class="muted small">(chỉ dùng để chấm; test dài hơn ${BIG.toLocaleString('vi-VN')} ký tự được thu gọn, nạp bằng tệp)</span></h4><div class="tests-ed js-tests"></div><button type="button" class="btn tiny ghost js-addt">+ Thêm test</button>
    <details class="card" style="margin-top:12px"><summary><b>⚙ Sinh dữ liệu và kết quả</b> <span class="muted small">– bằng chương trình sinh test và lời giải mẫu</span></summary>
      <p class="small"><b>1. Chương trình sinh dữ liệu vào</b> (Python, tùy chọn): in ra dữ liệu vào của <b>một</b> test. Biến <code>seed</code> (số thứ tự test) có sẵn để sinh khác nhau.</p>
      <textarea class="js-genin" rows="5" spellcheck="false" style="font-family:monospace;width:100%" placeholder="import random&#10;random.seed(seed)&#10;n = 200000&#10;print(n)&#10;print(*[random.randint(-10**4, 10**4) for _ in range(n)])"></textarea>
      <div class="row" style="margin:6px 0 12px"><label class="small">Số test sinh thêm <input type="number" class="js-gencount" value="2" min="1" max="20" style="width:70px"></label><label class="small js-gengrp-wrap">vào nhóm <select class="js-gengrp"></select></label><button type="button" class="btn small ghost js-genrun">Sinh dữ liệu vào</button></div>
      <p class="small"><b>2. Lời giải mẫu</b>: chạy trên mọi test, kết quả điền vào ô “Kết quả đúng”.</p>
      <div class="row" style="margin:0 0 6px"><select class="js-reflang"><option value="python">Python</option><option value="cpp">C++</option></select></div>
      <textarea class="js-ref" rows="6" spellcheck="false" style="font-family:monospace;width:100%" placeholder="n = int(input())&#10;print(n * 2)"></textarea>
      <button type="button" class="btn small js-gen">Chạy lời giải mẫu và điền kết quả</button> <span class="small js-genmsg"></span></details>
    <div class="grid2" style="margin-top:12px"><label class="field"><span>Lời giải / các cách làm (học sinh thấy khi đạt trọn điểm hoặc hết giờ)</span><textarea name="editorial" rows="7" placeholder="**Cách 1 – …, O(n²).** …&#10;&#10;**Cách 2 – …, O(n).** …&#10;&#10;**Bẫy:** …">${esc(p ? p.editorial || '' : '')}</textarea></label>
      <label class="field"><span>Thẻ kiến thức (cách nhau dấu phẩy; hiện cùng lời giải)</span><input name="tags" value="${esc(p ? p.tags || '' : '')}" placeholder="mảng, tổng tiền tố, hai con trỏ"></label></div>
    <p class="row" style="margin-top:14px"><button class="btn">💾 Lưu bài</button>${p ? '<button type="button" class="btn danger js-del">Xóa bài</button>' : ''}<span class="muted small js-size"></span></p></form>`, { wide: true });
  const f = m.el.querySelector('.js-f');
  m.el.querySelector('.js-tests').innerHTML = testRows(p ? p.tests : [{ input: '', output: '' }], 't', groups);
  const renum = () => ['.js-samples', '.js-tests'].forEach(s => m.el.querySelectorAll(s + ' .tn').forEach((x, i) => { x.textContent = i + 1; }));
  const readFile = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).replace(/\r/g, '')); r.onerror = rej; r.readAsText(file); });
  const setIo = (row, cls, v) => { const old = row.querySelector('.' + cls); const tmp = document.createElement('div'); tmp.innerHTML = ioBox(cls, v, cls === 'ti' ? 'Dữ liệu vào' : 'Kết quả đúng'); old.replaceWith(tmp.firstElementChild); };
  const bindRows = () => m.el.querySelectorAll('.trow').forEach(r => {
    r.querySelector('.js-rm').onclick = () => { r.remove(); renum(); };
    r.querySelector('.js-fin').onchange = async e => { if (e.target.files[0]) setIo(r, 'ti', await readFile(e.target.files[0])); };
    r.querySelector('.js-fout').onchange = async e => { if (e.target.files[0]) setIo(r, 'to', await readFile(e.target.files[0])); };
  });
  const collect = sel => [...m.el.querySelectorAll(sel + ' .trow')].map(r => { const t = { input: ioVal(r.querySelector('.ti')), output: ioVal(r.querySelector('.to')) }; const g = r.querySelector('.tg'); if (g) t.g = +g.value; return t; }).filter(t => t.input.trim() || t.output.trim());
  // --- nhóm ---
  const renderGroups = () => {
    const box = m.el.querySelector('.js-groups');
    box.innerHTML = groups.length ? groups.map((g, i) => `<div class="grow" data-i="${i}"><span class="tn">${i + 1}</span><input class="gn" value="${esc(g.name)}" placeholder="Tên nhóm"><input class="gd" value="${esc(g.desc || '')}" placeholder="Mô tả: giới hạn, cách giải dự kiến"><input class="gp" type="number" min="1" value="${g.points}" title="Điểm"><button type="button" class="btn tiny ghost js-rmg" title="Xóa nhóm">✕</button></div>`).join('')
      : '<p class="muted small" style="margin:0">Chưa có nhóm.</p>';
    box.querySelectorAll('.grow').forEach(row => {
      const i = +row.dataset.i;
      row.querySelector('.gn').oninput = e => { groups[i].name = e.target.value; refreshSelects(); };
      row.querySelector('.gd').oninput = e => { groups[i].desc = e.target.value; };
      row.querySelector('.gp').oninput = e => { groups[i].points = parseInt(e.target.value, 10) || 0; syncPoints(); };
      row.querySelector('.js-rmg').onclick = () => { const cur = collect('.js-tests').map(t => ({ ...t, g: t.g > i ? t.g - 1 : t.g === i ? 0 : t.g })); groups.splice(i, 1); redrawTests(cur); renderGroups(); };
    });
    syncPoints();
    m.el.querySelector('.js-gengrp-wrap').hidden = !groups.length;
    m.el.querySelector('.js-gengrp').innerHTML = groups.map((g, i) => `<option value="${i}">${esc(g.name || 'Nhóm ' + (i + 1))}</option>`).join('');
  };
  const syncPoints = () => { const pt = f.points; if (groups.length) { pt.value = groups.reduce((t, g) => t + (g.points || 0), 0); pt.readOnly = true; pt.title = 'Tổng điểm các nhóm'; } else { pt.readOnly = false; pt.title = ''; } };
  const refreshSelects = () => m.el.querySelectorAll('.js-tests .tg').forEach(s => { const v = s.value; s.innerHTML = groups.map((g, i) => `<option value="${i}" ${String(i) === v ? 'selected' : ''}>${esc(g.name || 'Nhóm ' + (i + 1))}</option>`).join(''); });
  const redrawTests = list => { m.el.querySelector('.js-tests').innerHTML = testRows(list.length ? list : [{ input: '', output: '' }], 't', groups); renum(); bindRows(); };
  m.el.querySelector('.js-addg').onclick = () => { const had = groups.length; const cur = collect('.js-tests'); groups.push({ name: groups.length ? 'Nhóm ' + (groups.length + 1) : 'Nhóm 1', desc: '', points: had ? 20 : 100 }); renderGroups(); if (!had) redrawTests(cur.map(t => ({ ...t, g: 0 }))); else refreshSelects(); };
  renderGroups();
  const add = (sel, kind) => { m.el.querySelector(sel).insertAdjacentHTML('beforeend', testRows([{ input: '', output: '', g: groups.length - 1 }], kind, kind === 't' ? groups : [])); renum(); bindRows(); };
  m.el.querySelector('.js-adds').onclick = () => add('.js-samples', 's');
  m.el.querySelector('.js-addt').onclick = () => add('.js-tests', 't');
  bindRows();
  const msg = m.el.querySelector('.js-genmsg');
  // --- sinh dữ liệu vào ---
  m.el.querySelector('.js-genrun').onclick = async () => {
    const gen = m.el.querySelector('.js-genin').value; if (!gen.trim()) return toast('Hãy viết chương trình sinh dữ liệu.', 'err');
    const n = Math.max(1, Math.min(20, parseInt(m.el.querySelector('.js-gencount').value, 10) || 1)), g = groups.length ? +m.el.querySelector('.js-gengrp').value : undefined;
    const cur = collect('.js-tests');
    for (let k = 0; k < n; k++) {
      msg.textContent = `Đang sinh test ${k + 1}/${n}…`;
      try {
        const res = await api('/arena/run', { method: 'POST', body: { lang: 'python', code: `seed = ${cur.length + k + 1}\n` + gen, input: '', timeLimitMs: 20000 } });
        if (res.compile || res.err || !res.ok) { msg.textContent = `Lỗi: ${res.message || res.err || 'quá thời gian'}`; return; }
        cur.push({ input: res.out.replace(/\s+$/, ''), output: '', ...(g != null ? { g } : {}) });
      } catch (ex) { msg.textContent = ex.message; return; }
    }
    redrawTests(cur); msg.textContent = `✔ Đã sinh ${n} test. Bước tiếp: chạy lời giải mẫu để điền kết quả.`;
  };
  // --- lời giải mẫu điền kết quả ---
  m.el.querySelector('.js-gen').onclick = async () => {
    const code = m.el.querySelector('.js-ref').value, lang = m.el.querySelector('.js-reflang').value;
    if (!code.trim()) return toast('Hãy dán lời giải mẫu.', 'err');
    const rows = [...m.el.querySelectorAll('.trow')];
    let ok = 0;
    for (const [i, r] of rows.entries()) {
      msg.textContent = `Đang chạy test ${i + 1}/${rows.length}…`;
      try {
        const res = await api('/arena/run', { method: 'POST', body: { lang, code, input: ioVal(r.querySelector('.ti')), timeLimitMs: 20000 } });
        if (res.compile || res.err) { msg.textContent = `Test ${i + 1}: ${res.message || res.err}`; return; }
        if (!res.ok) { msg.textContent = `Test ${i + 1}: lời giải mẫu chạy quá 20 giây.`; return; }
        setIo(r, 'to', res.out.replace(/\s+$/, '')); ok++;
      } catch (ex) { msg.textContent = ex.message; return; }
    }
    bindRows();
    msg.textContent = `✔ Đã điền kết quả cho ${ok} test. Kiểm tra lại rồi bấm Lưu bài.`;
  };
  f.onsubmit = async e => {
    e.preventDefault();
    const gs = groups.map(g => ({ name: g.name.trim() || 'Nhóm', desc: g.desc || '', points: g.points }));
    if (gs.some(g => !(g.points > 0))) return toast('Mỗi nhóm cần ít nhất 1 điểm.', 'err');
    const body = { title: f.title.value, points: f.points.value, time_limit_ms: Math.round(parseFloat(f.tl.value || '1') * 1000), langs: [f.py.checked && 'python', f.cpp.checked && 'cpp'].filter(Boolean),
      statement: f.statement.value, input_desc: f.input_desc.value, output_desc: f.output_desc.value, samples: collect('.js-samples'), tests: collect('.js-tests'),
      groups: gs, difficulty: f.difficulty.value, tags: f.tags.value, editorial: f.editorial.value };
    if (f.sort.value !== '') body.sort = f.sort.value;
    if (!body.langs.length) return toast('Chọn ít nhất một ngôn ngữ.', 'err');
    if (!body.samples.length && !body.tests.length) return toast('Bài cần ít nhất một test.', 'err');
    const emptyG = gs.map((g, i) => body.tests.some(t => t.g === i) ? null : g.name).filter(Boolean);
    if (emptyG.length) return toast('Nhóm chưa có test: ' + emptyG.join(', '), 'err');
    const empty = [...body.samples, ...body.tests].some(t => !t.output.trim());
    if (empty && !confirm('Có test chưa có kết quả đúng. Vẫn lưu?')) return;
    try {
      if (p) await api('/admin/problems/' + p.id, { method: 'PATCH', body });
      else await api(`/admin/arenas/${a.id}/problems`, { method: 'POST', body });
      m.close(); toast('Đã lưu bài.', 'ok'); arenaEditor(a.id);
    } catch (ex) { toast(ex.message, 'err'); }
  };
  const del = m.el.querySelector('.js-del');
  if (del) del.onclick = async () => { if (!confirm('Xóa bài này cùng các bài nộp?')) return; await api('/admin/problems/' + p.id, { method: 'DELETE' }); m.close(); arenaEditor(a.id); };
}

// ================= AI MENTOR =================
async function tabAI(flagged = false) {
  const d = await api('/admin/ai/messages' + (flagged ? '?flagged=1' : ''));
  const provider = { mock: 'Chế độ thử (chưa nối AI – đặt khóa API trong .env)', anthropic: 'Anthropic Claude', openai: 'Dịch vụ tương thích OpenAI' }[d.provider] || d.provider;
  tabEl.innerHTML = `<div class="stats">
      <div class="card"><b>${d.today.n || 0}</b><span class="muted">lượt hỏi hôm nay</span></div>
      <div class="card"><b>${d.today.blocked || 0}</b><span class="muted">lượt bị chặn (đưa lời giải)</span></div>
      <div class="card"><b>${d.today.flagged || 0}</b><span class="muted">bị học sinh báo không phù hợp</span></div>
      <div class="card"><b>${((d.today.tin || 0) + (d.today.tout || 0)).toLocaleString('vi-VN')}</b><span class="muted">token hôm nay</span></div></div>
    <p class="muted small">Nhà cung cấp: <b>${esc(provider)}</b>${d.provider !== 'mock' ? ` · mô hình ${esc(d.model)}` : ''} · giới hạn ${d.daily_limit} lượt/học sinh/ngày · hội thoại tự xóa sau thời hạn lưu (mặc định 90 ngày). Bật/tắt Mentor theo từng khóa trong tab Khóa học.</p>
    <p class="row"><button class="btn small ${flagged ? 'ghost' : ''} js-all">Tất cả</button><button class="btn small ${flagged ? '' : 'ghost'} js-flag">Bị báo không phù hợp</button></p>
    ${d.messages.length ? `<table class="tbl"><tr><th>Thời gian</th><th>Học sinh</th><th>Bài</th><th>Loại</th><th>Câu trả lời của Mentor</th><th>Trạng thái</th></tr>${d.messages.map(m => `
      <tr><td class="small">${esc(m.created_at)}</td><td>${esc(m.username)}</td><td class="small">${esc(m.step_title || 'Sân chơi')}</td>
      <td class="small">${esc({ hint: 'Gợi ý bậc ' + m.level, explain_error: 'Giải thích lỗi', explain_code: 'Giải thích code', ask: 'Hỏi: ' + (m.question || '') }[m.mode] || m.mode)}</td>
      <td class="small" style="max-width:420px;white-space:pre-wrap">${esc((m.answer || '').slice(0, 400))}</td>
      <td>${m.flagged ? '<span class="pill red">Bị báo</span> ' : ''}${{ ok: '', blocked: '<span class="pill yellow">Đã chặn</span>', error: '<span class="pill red">Lỗi</span>' }[m.status] || ''}</td></tr>`).join('')}</table>` : '<p class="empty">Chưa có lượt hỏi nào.</p>'}`;
  tabEl.querySelector('.js-all').onclick = () => tabAI(false);
  tabEl.querySelector('.js-flag').onclick = () => tabAI(true);
}

// ================= NHẬT KÝ =================
async function tabAudit() {
  const { logs } = await api('/admin/audit');
  tabEl.innerHTML = `<table class="tbl"><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng</th><th>Chi tiết</th></tr>${logs.map(l => `
    <tr><td class="small">${esc(l.created_at)} UTC</td><td>${esc(l.username || '—')}</td><td>${esc(l.action)}</td><td>${esc(l.target || '')}</td><td class="small muted">${esc((l.detail || '').slice(0, 160))}</td></tr>`).join('')}</table>`;
}

// ================= KHÓA HỌC =================
async function tabCourses() {
  await loadCourses();
  tabEl.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="st-spacer"></span><button class="btn js-new">+ Khóa học mới</button></div>
    <table class="tbl"><tr><th></th><th>Khóa học</th><th>Trạng thái</th><th>Số bài</th><th>Học sinh</th><th>Miễn phí</th></tr>${courses.map(c => `
      <tr class="click" data-id="${c.id}"><td style="font-size:22px">${esc(c.cover_emoji)}</td><td><b>${esc(c.title)}</b><br><span class="small muted">/khoa-hoc/${esc(c.slug)}</span></td>
      <td>${{ draft: '<span class="pill">Nháp</span>', published: '<span class="pill green">Đang mở</span>', hidden: '<span class="pill yellow">Ẩn</span>' }[c.status]}</td><td>${c.lesson_count}</td><td>${c.enrolled}</td><td>${c.is_free ? 'Có' : '—'}</td></tr>`).join('')}</table>`;
  tabEl.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => courseEditor(+tr.dataset.id));
  tabEl.querySelector('.js-new').onclick = async () => {
    const title = prompt('Tên khóa học mới:');
    if (!title) return;
    const slug = title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    try { const r = await api('/admin/courses', { method: 'POST', body: { title, slug, status: 'draft' } }); await loadCourses(); courseEditor(r.id); }
    catch (ex) { toast(ex.message, 'err'); }
  };
}

let selLesson = null;
async function courseEditor(id) {
  const d = await api('/admin/courses/' + id);
  const c = d.course;
  if (selLesson && !d.lessons.some(l => l.id === selLesson)) selLesson = null;
  tabEl.innerHTML = `<p><a href="#" class="js-back">← Danh sách khóa học</a></p>
    <div class="grid2" style="grid-template-columns: 1fr 1.3fr; align-items:start">
      <div>
        <form class="card js-cf"><h3>Thông tin khóa</h3>
          <label class="field"><span>Tên khóa</span><input name="title" value="${esc(c.title)}" required></label>
          <div class="grid2"><label class="field"><span>Đường dẫn (slug)</span><input name="slug" value="${esc(c.slug)}" required></label>
          <label class="field"><span>Biểu tượng</span><input name="cover_emoji" value="${esc(c.cover_emoji)}"></label></div>
          <label class="field"><span>Tóm tắt</span><input name="summary" value="${esc(c.summary)}"></label>
          <label class="field"><span>Mô tả (dòng bắt đầu bằng “- ” là gạch đầu dòng)</span><textarea name="description" rows="4">${esc(c.description)}</textarea></label>
          <label class="field"><span>Link video giới thiệu YouTube</span><input name="intro_video_id" value="${c.intro_video_id ? 'https://youtu.be/' + esc(c.intro_video_id) : ''}"></label>
          <div class="grid2">
            <label class="field"><span>Tuổi từ</span><input name="age_min" type="number" value="${c.age_min ?? ''}"></label><label class="field"><span>đến</span><input name="age_max" type="number" value="${c.age_max ?? ''}"></label>
            <label class="field"><span>Ngôn ngữ</span><input name="language" value="${esc(c.language)}"></label><label class="field"><span>Cấp độ</span><input name="level" value="${esc(c.level)}"></label>
            <label class="field"><span>Thời hạn học (ngày)</span><input name="access_days" type="number" value="${c.access_days}"></label>
            <label class="field"><span>Trạng thái</span><select name="status"><option value="draft">Nháp</option><option value="published">Đang mở</option><option value="hidden">Ẩn (chỉ ghi danh qua mã/trung tâm)</option></select></label>
          </div>
          <label class="field"><span>Mặt “Code” của bài học</span><select name="code_mode"><option value="text">Viết code (tóm tắt, ví dụ, bài tập vào/ra) – không có khối lệnh</option><option value="blocks">Kéo khối lệnh (cho học sinh mới bắt đầu)</option></select></label>
          <label class="row"><input type="checkbox" name="is_free" ${c.is_free ? 'checked' : ''}> Miễn phí (học sinh tự đăng ký được)</label>
          <label class="row"><input type="checkbox" name="sequential" ${c.sequential ? 'checked' : ''}> Học tuần tự (xong bài trước mới mở bài sau)</label>
          <label class="row"><input type="checkbox" name="ai_enabled" ${c.ai_enabled ? 'checked' : ''}> Bật AI Mentor cho khóa này (tắt khi làm bài kiểm tra)</label>
          <p class="row"><button class="btn">Lưu khóa</button><a class="btn ghost" href="/khoa-hoc/${esc(c.slug)}" target="_blank">Xem trang khóa</a><button type="button" class="btn danger js-delc">Xóa</button></p>
        </form>
        <div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Đề cương</h3><button class="btn small js-addm">+ Chương</button></div>
          <div class="tree">${d.modules.map(m => `
            <div class="mod-row">${esc(m.title)} <span class="st-spacer"></span><button class="btn small ghost" data-rm="${m.id}">Đổi tên</button><button class="btn small ghost" data-dm="${m.id}">🗑</button><button class="btn small" data-al="${m.id}">+ Bài</button></div>
            ${d.lessons.filter(l => l.module_id === m.id).map(l => lessonRow(l)).join('')}`).join('')}
            ${d.lessons.filter(l => !d.modules.some(m => m.id === l.module_id)).map(l => lessonRow(l)).join('')}
          </div></div>
      </div>
      <div class="js-le">${selLesson ? '' : '<div class="card empty">Chọn một bài trong đề cương để soạn nội dung.</div>'}</div>
    </div>`;
  function lessonRow(l) { return `<div class="les-row ${l.id === selLesson ? 'sel' : ''}" data-l="${l.id}"><span>${esc(l.title)}</span><span class="st-spacer"></span><span class="small muted">${l.steps.length} bước · bậc ${l.level}</span></div>`; }
  const f = tabEl.querySelector('.js-cf');
  f.status.value = c.status; f.code_mode.value = c.code_mode || 'text';
  tabEl.querySelector('.js-back').onclick = e => { e.preventDefault(); selLesson = null; tabCourses(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(f)); body.is_free = f.is_free.checked; body.sequential = f.sequential.checked; body.ai_enabled = f.ai_enabled.checked;
    try { await api('/admin/courses/' + id, { method: 'PUT', body }); toast('Đã lưu khóa học.', 'ok'); await loadCourses(); courseEditor(id); } catch (ex) { toast(ex.message, 'err'); }
  };
  tabEl.querySelector('.js-delc').onclick = async () => { if (!confirm('Xóa khóa học và toàn bộ bài học?')) return; try { await api('/admin/courses/' + id, { method: 'DELETE' }); selLesson = null; tabCourses(); } catch (ex) { toast(ex.message, 'err'); } };
  tabEl.querySelector('.js-addm').onclick = async () => { const t = prompt('Tên chương:'); if (t) { await api(`/admin/courses/${id}/modules`, { method: 'POST', body: { title: t } }); courseEditor(id); } };
  tabEl.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const t = prompt('Tên chương mới:'); if (t) { await api('/admin/modules/' + b.dataset.rm, { method: 'PUT', body: { title: t } }); courseEditor(id); } });
  tabEl.querySelectorAll('[data-dm]').forEach(b => b.onclick = async () => { if (confirm('Xóa chương? (Các bài trong chương được giữ lại, chuyển ra ngoài chương)')) { await api('/admin/modules/' + b.dataset.dm, { method: 'DELETE' }); courseEditor(id); } });
  tabEl.querySelectorAll('[data-al]').forEach(b => b.onclick = async () => { const t = prompt('Tên bài học:'); if (t) { const r = await api(`/admin/courses/${id}/lessons`, { method: 'POST', body: { title: t, module_id: +b.dataset.al } }); selLesson = r.id; courseEditor(id); } });
  tabEl.querySelectorAll('[data-l]').forEach(r => r.onclick = () => { selLesson = +r.dataset.l; courseEditor(id); });
  if (selLesson) lessonEditor(d, d.lessons.find(l => l.id === selLesson), () => courseEditor(id));
}

// --- định dạng dòng cho mốc video và tiêu chí kiểm tra ---
const parseTime = s => { const p = String(s).trim().split(':').map(Number); return p.length === 2 ? p[0] * 60 + p[1] : +p[0] || 0; };
const cpToText = cps => cps.map(c => `${fmtTime(c.t)} | ${c.task}`).join('\n');
const textToCp = (t, old) => t.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [tm, ...rest] = l.split(/\s+\|\s+/); const tt = parseTime(tm); const prev = old.find(o => o.t === tt); return { t: tt, task: rest.join(' | ').trim(), ...(prev && prev.starter ? { starter: prev.starter } : {}) }; });
const checksToText = cs => cs.map(c => c.kind === 'block' ? `khối | ${c.type} | ${c.msg || ''} | ${c.hint || ''}${c.t != null ? ' | ' + fmtTime(c.t) : ''}`
  : c.kind === 'output' ? `kết quả | ${(c.expected || '').replace(/\n/g, '\\n')} | ${c.msg || ''} | ${c.hint || ''}`
  : `code | ${c.pattern} | ${c.msg || ''} | ${c.hint || ''}${c.t != null ? ' | ' + fmtTime(c.t) : ''}`).join('\n');
function textToChecks(t) {
  return t.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [kind, val, msg, hint, tm] = l.split(/\s+\|\s+/).map(x => (x || '').trim());
    const base = { msg, hint, ...(tm ? { t: parseTime(tm) } : {}) };
    if (/^kh/i.test(kind)) return { kind: 'block', type: val, ...base };
    if (/^k[eế]t/i.test(kind) || /^out/i.test(kind)) return { kind: 'output', expected: val.replace(/\\n/g, '\n'), ...base };
    return { kind: 'code', pattern: val, ...base };
  });
}

function lessonEditor(d, l, back) {
  const box = tabEl.querySelector('.js-le');
  box.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Bài: ${esc(l.title)}</h3>
      <a class="btn small ghost" href="/hoc/${esc(d.course.slug)}/${l.id}" target="_blank">👁 Xem trước</a></div>
    <form class="js-lf" style="margin-top:10px"><div class="grid2">
      <label class="field"><span>Tên bài</span><input name="title" value="${esc(l.title)}"></label>
      <label class="field"><span>Chương</span><select name="module_id"><option value="">(không thuộc chương)</option>${d.modules.map(m => `<option value="${m.id}" ${m.id === l.module_id ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select></label>
      <label class="field"><span>Thời lượng (phút)</span><input name="minutes" type="number" value="${l.minutes}"></label>
      <label class="field"><span>Bậc mặc định</span><select name="level">${[1, 2, 3, 4].map(n => `<option value="${n}" ${n === l.level ? 'selected' : ''}>${'①②③④'[n - 1]}</option>`).join('')}</select></label>
      <label class="field"><span>Thứ tự</span><input name="sort" type="number" value="${l.sort}"></label>
      <label class="row"><input type="checkbox" name="is_required" ${l.is_required ? 'checked' : ''}> Bài bắt buộc</label></div>
      <label class="field"><span>Dự án khởi đầu (JSON) – <a href="#" class="js-from-play">lấy dự án đang mở ở Sân chơi trên trình duyệt này</a></span>
        <textarea name="starter" rows="4" style="font-family:monospace;font-size:12px">${l.starter ? esc(JSON.stringify(l.starter)) : ''}</textarea></label>
      <p class="row"><button class="btn">Lưu bài</button><button type="button" class="btn danger js-dell">Xóa bài</button></p></form></div>
    <div class="card ex-ed js-xed" style="margin-top:14px"></div>
    <h3 style="margin-top:16px">Các bước của bài</h3>
    ${l.steps.map((s, i) => stepBox(s, i, l.steps.length)).join('') || '<p class="muted">Chưa có bước nào.</p>'}
    <p class="row"><button class="btn ghost" data-add="video">+ Video</button><button class="btn ghost" data-add="reading">+ Đọc</button><button class="btn ghost" data-add="code_task">+ Thử code</button></p>`;
  const f = box.querySelector('.js-lf');
  f.onsubmit = async e => {
    e.preventDefault();
    let starter = null;
    if (f.starter.value.trim()) { try { starter = JSON.parse(f.starter.value); } catch (_) { return toast('Dự án khởi đầu không phải JSON hợp lệ.', 'err'); } }
    await api('/admin/lessons/' + l.id, { method: 'PUT', body: { title: f.title.value, module_id: f.module_id.value, minutes: f.minutes.value, level: f.level.value, sort: f.sort.value, is_required: f.is_required.checked, starter } });
    toast('Đã lưu bài.', 'ok'); back();
  };
  box.querySelector('.js-from-play').onclick = e => {
    e.preventDefault();
    try { const p = JSON.parse(localStorage.getItem('jc_play_current') || 'null'); if (!p) throw 0; f.starter.value = JSON.stringify(p.project); toast(`Đã lấy dự án “${p.title}”. Bấm Lưu bài.`, 'ok'); }
    catch (_) { toast('Chưa có dự án nào ở Sân chơi trên trình duyệt này.', 'err'); }
  };
  extrasEditor(box.querySelector('.js-xed'), l, back);
  box.querySelector('.js-dell').onclick = async () => { if (confirm('Xóa bài học này?')) { await api('/admin/lessons/' + l.id, { method: 'DELETE' }); selLesson = null; back(); } };
  box.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => { await api(`/admin/lessons/${l.id}/steps`, { method: 'POST', body: { type: b.dataset.add } }); back(); });
  box.querySelectorAll('.js-sf').forEach(sf => {
    const s = l.steps.find(x => x.id === +sf.dataset.id);
    sf.onsubmit = async e => {
      e.preventDefault();
      const body = { title: sf.title.value, body: sf.body.value, is_required: sf.is_required.checked };
      if (s.type === 'video') { body.video_id = sf.video.value; body.checkpoints = textToCp(sf.cps.value, s.checkpoints); }
      if (s.type === 'code_task') {
        body.checks = textToChecks(sf.checks.value);
        for (const c of body.checks) if (c.kind === 'code') { try { new RegExp(c.pattern); } catch (_) { return toast('Mẫu code không hợp lệ: ' + c.pattern, 'err'); } }
      }
      const r = await api('/admin/steps/' + s.id, { method: 'PUT', body });
      if (s.type === 'video' && sf.video.value && !r.video_id) toast('Không nhận ra link YouTube.', 'err'); else toast('Đã lưu bước.', 'ok');
      back();
    };
    sf.querySelector('.js-del').onclick = async () => { if (confirm('Xóa bước này?')) { await api('/admin/steps/' + s.id, { method: 'DELETE' }); back(); } };
    sf.querySelectorAll('[data-mv]').forEach(b => b.onclick = async () => {
      const i = l.steps.indexOf(s), j = i + +b.dataset.mv;
      if (j < 0 || j >= l.steps.length) return;
      const other = l.steps[j];
      await api('/admin/steps/' + s.id, { method: 'PUT', body: { sort: j + 1 } });
      await api('/admin/steps/' + other.id, { method: 'PUT', body: { sort: i + 1 } });
      back();
    });
  });
}

// ----- Mặt Code của bài: tóm tắt, ghi chú, ví dụ, bài tập có dữ liệu vào/ra -----
function extrasEditor(box, l, back) {
  const x = JSON.parse(JSON.stringify(l.extras || {}));
  x.examples = x.examples || []; x.exercises = x.exercises || [];
  const exBox = (e, i) => `<div class="xe" data-i="${i}"><div class="row"><b>Ví dụ ${i + 1}</b><span class="st-spacer"></span><button type="button" class="btn tiny ghost" data-rmx="${i}">✕</button></div>
    <div class="grid2" style="grid-template-columns:1fr 120px"><input class="xt" value="${esc(e.title)}" placeholder="Tiêu đề ví dụ"><select class="xl"><option value="python" ${e.lang !== 'cpp' ? 'selected' : ''}>Python</option><option value="cpp" ${e.lang === 'cpp' ? 'selected' : ''}>C++</option></select></div>
    <textarea class="xc mono" rows="4" placeholder="Code ví dụ">${esc(e.code)}</textarea><input class="xx" value="${esc(e.explain || '')}" placeholder="Giải thích ngắn (tùy chọn)"></div>`;
  const bt = (e, i) => `<details class="xb" data-i="${i}" ${e._open ? 'open' : ''}><summary><b>Bài tập ${i + 1}: ${esc(e.title || '(chưa đặt tên)')}</b> <span class="muted small">${(e.samples || []).length} ví dụ · ${(e.tests || []).length} test ẩn</span></summary>
    <div class="grid4"><label class="field" style="grid-column:span 2"><span>Tên</span><input class="bt-title" value="${esc(e.title || '')}"></label><label class="field"><span>Mã (không dấu)</span><input class="bt-id" value="${esc(e.id || '')}"></label>
      <label class="field"><span>Giới hạn (giây)</span><input class="bt-tl" type="number" step="0.1" min="0.2" max="10" value="${(e.time_limit_ms || 2000) / 1000}"></label></div>
    <label class="field"><span>Đề bài</span><textarea class="bt-st" rows="3">${esc(e.statement || '')}</textarea></label>
    <div class="grid2"><label class="field"><span>Dữ liệu vào</span><textarea class="bt-in" rows="2">${esc(e.input_desc || '')}</textarea></label><label class="field"><span>Kết quả</span><textarea class="bt-out" rows="2">${esc(e.output_desc || '')}</textarea></label></div>
    <label class="field"><span>Gợi ý (hiện khi học sinh bấm “Gợi ý”)</span><input class="bt-hint" value="${esc(e.hint || '')}"></label>
    <div class="row"><span class="small"><b>Ngôn ngữ:</b></span><label class="row chk"><input type="checkbox" class="bt-py" ${(e.langs || ['python', 'cpp']).includes('python') ? 'checked' : ''}> Python</label><label class="row chk"><input type="checkbox" class="bt-cpp" ${(e.langs || ['python', 'cpp']).includes('cpp') ? 'checked' : ''}> C++</label></div>
    <div class="grid2"><label class="field"><span>Code khởi đầu Python</span><textarea class="bt-spy mono" rows="4">${esc((e.starter || {}).python || '')}</textarea></label><label class="field"><span>Code khởi đầu C++</span><textarea class="bt-scpp mono" rows="4">${esc((e.starter || {}).cpp || '')}</textarea></label></div>
    <h4>Ví dụ (học sinh thấy)</h4><div class="tests-ed bt-samples">${testRows(e.samples && e.samples.length ? e.samples : [{ input: '', output: '' }], 's')}</div><button type="button" class="btn tiny ghost bt-adds">+ Ví dụ</button>
    <h4>Test ẩn (chỉ dùng để chấm)</h4><div class="tests-ed bt-tests">${testRows(e.tests && e.tests.length ? e.tests : [{ input: '', output: '' }], 't')}</div><button type="button" class="btn tiny ghost bt-addt">+ Test</button>
    <div class="row" style="margin-top:8px"><select class="bt-reflang"><option value="python">Python</option><option value="cpp">C++</option></select><textarea class="bt-ref mono" rows="3" placeholder="Lời giải mẫu: chạy để điền kết quả đúng cho mọi test" style="flex:1"></textarea><button type="button" class="btn small ghost bt-gen">Điền kết quả</button></div>
    <p class="row"><span class="st-spacer"></span><button type="button" class="btn tiny danger" data-rmb="${i}">Xóa bài tập này</button></p></details>`;
  const draw = () => {
    box.innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">Mặt “Code”: tóm tắt, ví dụ, bài tập</h3><button type="button" class="btn small js-xsave">💾 Lưu mặt Code</button></div>
      <p class="muted small">Học sinh lật sang mặt Code sẽ thấy các thẻ này bên trái trình soạn code. Bài tập được chấm bằng test vào/ra như Lôi Đài.</p>
      <label class="field"><span>Tóm tắt bài học (hỗ trợ **đậm**, \`code\`, khối \`\`\`code\`\`\`, “- ” gạch đầu dòng)</span><textarea class="js-xsum" rows="6">${esc(x.summary || '')}</textarea></label>
      <label class="field"><span>Ghi chú / lỗi hay gặp</span><textarea class="js-xnotes" rows="4">${esc(x.notes || '')}</textarea></label>
      <h4>Ví dụ code</h4><div class="js-xex">${x.examples.map(exBox).join('') || '<p class="muted small">Chưa có ví dụ.</p>'}</div><button type="button" class="btn tiny ghost js-xaddex">+ Ví dụ</button>
      <h4 style="margin-top:14px">Bài tập</h4><div class="js-xbt">${x.exercises.map(bt).join('') || '<p class="muted small">Chưa có bài tập.</p>'}</div><button type="button" class="btn tiny ghost js-xaddbt">+ Bài tập</button>`;
    box.querySelectorAll('.trow').forEach(r => { r.querySelector('.js-rm').onclick = () => r.remove(); r.querySelectorAll('input[type=file]').forEach(inp => { inp.closest('label').hidden = true; }); });
    box.querySelector('.js-xaddex').onclick = () => { read(); x.examples.push({ title: '', lang: 'python', code: '', explain: '' }); draw(); };
    box.querySelector('.js-xaddbt').onclick = () => { read(); x.exercises.push({ id: 'bt' + (x.exercises.length + 1), title: '', langs: ['python', 'cpp'], samples: [{ input: '', output: '' }], tests: [{ input: '', output: '' }], _open: true }); draw(); };
    box.querySelectorAll('[data-rmx]').forEach(b => b.onclick = () => { read(); x.examples.splice(+b.dataset.rmx, 1); draw(); });
    box.querySelectorAll('[data-rmb]').forEach(b => b.onclick = () => { if (!confirm('Xóa bài tập này?')) return; read(); x.exercises.splice(+b.dataset.rmb, 1); draw(); });
    box.querySelectorAll('.xb').forEach(d => {
      const addRow = (sel, kind) => { const c = d.querySelector(sel); c.insertAdjacentHTML('beforeend', testRows([{ input: '', output: '' }], kind)); const r = c.lastElementChild; r.querySelector('.js-rm').onclick = () => r.remove(); r.querySelectorAll('input[type=file]').forEach(inp => { inp.closest('label').hidden = true; }); };
      d.querySelector('.bt-adds').onclick = () => addRow('.bt-samples', 's');
      d.querySelector('.bt-addt').onclick = () => addRow('.bt-tests', 't');
      d.querySelector('.bt-gen').onclick = async () => {
        const code = d.querySelector('.bt-ref').value, lang = d.querySelector('.bt-reflang').value;
        if (!code.trim()) return toast('Hãy viết lời giải mẫu.', 'err');
        for (const r of d.querySelectorAll('.trow')) {
          const res = await api('/arena/run', { method: 'POST', body: { lang, code, input: ioVal(r.querySelector('.ti')) } }).catch(ex => ({ err: ex.message }));
          if (res.compile || res.err || !res.ok) return toast(res.message || res.err || 'Lời giải mẫu chạy quá giờ.', 'err', 6000);
          const to = r.querySelector('.to'), v = res.out.replace(/\s+$/, '');
          if (to.tagName === 'TEXTAREA') to.value = v; else { const tmp = document.createElement('div'); tmp.innerHTML = ioBox('to', v, 'Kết quả đúng'); to.replaceWith(tmp.firstElementChild); }
        }
        toast('Đã điền kết quả đúng.', 'ok');
      };
    });
    box.querySelector('.js-xsave').onclick = save;
  };
  const rows = c => [...c.querySelectorAll('.trow')].map(r => ({ input: ioVal(r.querySelector('.ti')), output: ioVal(r.querySelector('.to')) })).filter(t => t.input.trim() || t.output.trim());
  const read = () => {
    x.summary = box.querySelector('.js-xsum').value; x.notes = box.querySelector('.js-xnotes').value;
    x.examples = [...box.querySelectorAll('.xe')].map(e => ({ title: e.querySelector('.xt').value, lang: e.querySelector('.xl').value, code: e.querySelector('.xc').value, explain: e.querySelector('.xx').value }));
    x.exercises = [...box.querySelectorAll('.xb')].map(d => ({ id: d.querySelector('.bt-id').value, title: d.querySelector('.bt-title').value, statement: d.querySelector('.bt-st').value,
      input_desc: d.querySelector('.bt-in').value, output_desc: d.querySelector('.bt-out').value, hint: d.querySelector('.bt-hint').value, time_limit_ms: Math.round(parseFloat(d.querySelector('.bt-tl').value || '2') * 1000),
      langs: [d.querySelector('.bt-py').checked && 'python', d.querySelector('.bt-cpp').checked && 'cpp'].filter(Boolean), starter: { python: d.querySelector('.bt-spy').value, cpp: d.querySelector('.bt-scpp').value },
      samples: rows(d.querySelector('.bt-samples')), tests: rows(d.querySelector('.bt-tests')), _open: d.open }));
  };
  async function save() {
    read();
    const body = { ...x, exercises: x.exercises.map(({ _open, ...e }) => e) };
    try { await api('/admin/lessons/' + l.id, { method: 'PUT', body: { extras: body } }); toast('Đã lưu mặt Code của bài.', 'ok'); back(); } catch (ex) { toast(ex.message, 'err', 6000); }
  }
  draw();
}

function stepBox(s, i, n) {
  const icon = { video: '▶ Video', reading: '📄 Đọc', code_task: '💻 Thử code' }[s.type];
  return `<form class="step-box js-sf" data-id="${s.id}"><h4><span class="pill blue">${icon}</span> Bước ${i + 1}<span class="st-spacer"></span>
      <button type="button" class="btn small ghost" data-mv="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn small ghost" data-mv="1" ${i === n - 1 ? 'disabled' : ''}>↓</button>
      <button type="button" class="btn small ghost js-del">🗑</button></h4>
    <div class="grid2"><label class="field"><span>Tiêu đề</span><input name="title" value="${esc(s.title)}"></label>
      <label class="row"><input type="checkbox" name="is_required" ${s.is_required ? 'checked' : ''}> Bắt buộc</label></div>
    ${s.type === 'video' ? `<label class="field"><span>Link YouTube (nên đặt video ở chế độ Không công khai)</span><input name="video" value="${s.video_id ? 'https://youtu.be/' + esc(s.video_id) : ''}" placeholder="https://www.youtube.com/watch?v=..."></label>
      <label class="field"><span>Mốc thực hành – mỗi dòng: <code>phút:giây | nhiệm vụ</code></span><textarea name="cps" rows="3" placeholder="1:25 | Thêm khối khi nhấn phím phải">${esc(cpToText(s.checkpoints))}</textarea></label>` : ''}
    <label class="field"><span>${s.type === 'code_task' ? 'Nhiệm vụ' : 'Nội dung'} (hỗ trợ **đậm**, \`code\`, khối \`\`\`code\`\`\`, dòng “- ” gạch đầu dòng)</span><textarea name="body" rows="${s.type === 'reading' ? 6 : 3}">${esc(s.body)}</textarea></label>
    ${s.type === 'code_task' ? `<label class="field"><span>Tiêu chí kiểm tra – mỗi dòng (cách nhau bằng “ | ” có dấu cách hai bên): <code>code | mẫu regex | thông báo | gợi ý | mm:ss</code>, <code>khối | jc_on_collide | thông báo | gợi ý</code> hoặc <code>kết quả | dòng 1\\ndòng 2 | thông báo | gợi ý</code></span>
      <textarea name="checks" rows="4" style="font-family:monospace;font-size:12px">${esc(checksToText(s.checks))}</textarea></label>` : ''}
    <button class="btn small">Lưu bước</button></form>`;
}

tabStats();
