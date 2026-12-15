import { api, mountHeader, esc, toast, STATE_VI, fmtDate } from '../common.js';
const user = await mountHeader('my');
const app = document.getElementById('app');
if (!user) location.href = '/dang-nhap?next=/cua-toi';

async function load() {
  const { enrollments } = await api('/me/enrollments');
  app.innerHTML = `
    <h1>Khóa học của tôi</h1>
    ${new URLSearchParams(location.search).get('moi') ? `<div class="card welcome">🎉 <b>Chào mừng ${esc(user.display_name)} đến với JOYCODER!</b> Tài khoản đã sẵn sàng. Em có thể <a href="/#khoa-hoc">chọn một khóa học miễn phí</a>, <a href="/thu-code">thử code ngay</a> hoặc <a href="/loi-dai">vào Lôi Đài thi đấu</a>. Có mã kích hoạt thì nhập ở ô bên dưới.</div>` : ''}
    ${user.must_change_password ? '<div class="card" style="background:#fef3c7;margin-bottom:14px">🔑 Em đang dùng mật khẩu tạm do trung tâm cấp. <a href="#" class="js-pw">Đổi mật khẩu ngay</a></div>' : ''}
    <div class="course-grid">${enrollments.map(e => {
      const ok = e.state === 'active' || e.state === 'completed';
      return `<div class="course-card"><div class="cover">${esc(e.cover_emoji)}</div><div class="body">
        <h3>${esc(e.title)}</h3>
        <div class="row small"><span class="pill ${ok ? 'green' : 'red'}">${STATE_VI[e.state]}</span>${e.expires_at ? `<span class="muted">hạn ${fmtDate(e.expires_at)}</span>` : ''}</div>
        <div class="progress"><i style="width:${e.percent}%"></i></div>
        <span class="small muted">Đã xong ${e.completed}/${e.required} bài${e.next && ok ? ' · Tiếp theo: ' + esc(e.next.title) : ''}</span>
        <div class="row" style="margin-top:auto">${ok && e.next ? `<a class="btn run" href="/hoc/${esc(e.slug)}/${e.next.id}">${e.percent ? '▶ Học tiếp' : '▶ Vào học'}</a>` : ''}<a class="btn ghost" href="/khoa-hoc/${esc(e.slug)}">Đề cương</a></div>
      </div></div>`;
    }).join('') || '<div class="empty">Em chưa ghi danh khóa nào. <a href="/#khoa-hoc">Xem các khóa học</a></div>'}</div>
    <div class="grid2" style="margin-top:24px">
      <div class="card"><h3>Nhập mã kích hoạt</h3><form class="js-code row"><input name="code" placeholder="JOY-XXXX-XXXX" style="flex:1;text-transform:uppercase" required><button class="btn">Kích hoạt</button></form></div>
      <div class="card"><h3>Sân chơi code</h3><p class="muted small">Viết code tự do, lưu dự án vào tài khoản.</p><a class="btn ghost" href="/thu-code">🎮 Mở sân chơi</a> <a class="btn ghost js-pw" href="#">🔑 Đổi mật khẩu</a></div>
    </div>`;
  app.querySelector('.js-code').onsubmit = async ev => {
    ev.preventDefault();
    try { const r = await api('/enroll/redeem', { method: 'POST', body: { code: ev.target.code.value } }); toast('Đã mở khóa: ' + r.courses.join(', '), 'ok'); load(); }
    catch (ex) { toast(ex.message, 'err'); }
  };
  app.querySelectorAll('.js-pw').forEach(a => a.onclick = async e => {
    e.preventDefault();
    const current = prompt('Mật khẩu hiện tại:'); if (current == null) return;
    const next = prompt('Mật khẩu mới (ít nhất 6 ký tự):'); if (next == null) return;
    try { await api('/me/password', { method: 'POST', body: { current, next } }); toast('Đã đổi mật khẩu.', 'ok'); user.must_change_password = false; load(); }
    catch (ex) { toast(ex.message, 'err'); }
  });
}
if (user) load();
