import { api, mountHeader, esc } from '../common.js';
import { STATE, fmtDT, countdown, stPill } from './arena-common.js';
const user = await mountHeader('arena');
const app = document.getElementById('app');
try {
  const { arenas, hall, now } = await api('/arena');
  const live = arenas.filter(a => a.state === 'live'), soon = arenas.filter(a => a.state === 'upcoming'), ended = arenas.filter(a => a.state === 'ended');
  const feat = live[0] || soon[0] || null;
  const rest = arenas.filter(a => a !== feat);
  const when = a => (a.state === 'upcoming' ? 'Mở ' + fmtDT(a.starts_at) : a.state === 'live' ? 'Đóng ' + fmtDT(a.ends_at) : 'Đã đóng ' + fmtDT(a.ends_at));
  const row = a => `<a class="ar-row" href="/loi-dai/${esc(a.slug)}"><div>${stPill(a.state)}<h4>${esc(a.title)}</h4>
      <div class="meta">${a.problem_count} bài · ${a.max_points} điểm · ${a.players} võ sĩ · ${when(a)}</div></div>
      <span class="act">${a.state === 'live' ? 'Vào thi' : a.state === 'upcoming' ? 'Xem trước' : 'Xem kết quả, luyện tập'}</span></a>`;
  app.innerHTML = `
    <section class="al-hero">
      <div><h1>Lôi Đài<span>Một đề, nhiều cách giải. Cách nào nhanh hơn?</span></h1>
        <p>Mỗi bài có nhiều nhóm test: cách đơn giản qua được nhóm nhỏ, cách thông minh mới qua được nhóm lớn. Nộp bằng Python hoặc C++, máy chấm cho điểm ngay.</p>
        ${user ? '' : '<p class="row"><a class="btn fight big" href="/dang-ky?next=/loi-dai">Đăng ký để thi</a><a class="btn ghost big" href="/dang-nhap?next=/loi-dai">Đăng nhập</a></p>'}</div>
      <ul class="al-rules">
        <li><span class="ic">🪜</span><div><b>Leo từng bậc</b><small>Mỗi nhóm test là một bậc. Điểm của bậc chỉ được khi đúng hết các test trong bậc đó.</small></div></li>
        <li><span class="ic">⏱️</span><div><b>Nhanh mới thắng</b><small>Cùng điểm thì ai giải xong sớm hơn, rồi ai có chương trình chạy nhanh hơn đứng trên.</small></div></li>
        <li><span class="ic">🎯</span><div><b>Đừng bỏ sót trường hợp</b><small>Số 0, số âm, số rất lớn… nhóm “Đặc biệt” chờ sẵn những bạn quên chúng.</small></div></li>
      </ul>
    </section>
    ${feat ? `<a class="feature" href="/loi-dai/${esc(feat.slug)}"><div>${stPill(feat.state)}<h3>${esc(feat.title)}</h3>
        <div class="meta"><span>${feat.problem_count} bài</span><span>${feat.max_points} điểm</span><span>${feat.players} võ sĩ đã vào</span><span>${when(feat)}</span></div></div>
        <div class="go"><div class="cd" data-t="${feat.state === 'live' ? feat.ends_at : feat.starts_at}"></div><span class="btn fight">${feat.state === 'live' ? 'Vào thi ngay' : 'Xem trước'}</span></div></a>` : ''}
    <div class="al-cols">
      <div>${rest.length ? `<h2>${feat ? 'Các Lôi Đài khác' : 'Tất cả Lôi Đài'}</h2><div class="ar-list">${[...live, ...soon, ...ended].filter(a => a !== feat).map(row).join('')}</div>`
        : feat ? '' : '<div class="empty">Chưa có Lôi Đài nào. Thầy cô sẽ sớm mở trận đầu tiên.</div>'}</div>
      <aside class="hall"><h3>Bảng vàng</h3><p class="muted small">Tổng điểm cao nhất qua mọi Lôi Đài</p>
        ${hall.length ? `<ol>${hall.map(h => `<li><span class="rk">${h.rank}</span><span><b>${esc(h.name)}</b>${h.grade ? ` <span class="muted small">${esc(h.grade)}</span>` : ''}</span><span class="pt">${h.total}</span></li>`).join('')}</ol>`
          : '<p class="muted">Chưa có ai ghi điểm. Tên em có thể là tên đầu tiên ở đây.</p>'}</aside>
    </div>`;
  app.querySelectorAll('.cd').forEach(el => countdown(el, el.dataset.t, now));
} catch (e) { app.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
