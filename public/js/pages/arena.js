import { api, mountHeader, esc, miniMarkdown } from '../common.js';
import { STATE, fmtDT, countdown, boardTable, podium, difPill, stPill } from './arena-common.js';
const user = await mountHeader('arena');
const app = document.getElementById('app');
const slug = decodeURIComponent(location.pathname.split('/')[2] || '');
async function load() {
  try {
    const d = await api('/arena/' + encodeURIComponent(slug));
    const a = d.arena;
    document.title = a.title + ' – Lôi Đài – JOYCODER';
    const card = (p, i) => {
      const pct = p.my_score == null ? 0 : Math.min(100, Math.round(100 * p.my_score / p.points));
      const cls = p.my_score == null ? '' : p.my_score >= p.points ? 'full' : p.my_score > 0 ? 'part' : 'zero';
      return `<a class="pcard ${cls}" href="/loi-dai/${esc(a.slug)}/${p.id}">
        <div class="top"><span class="no">Bài ${i + 1}</span>${difPill(p.difficulty)}</div>
        <div><h4>${esc(p.title)}</h4><div class="meta" style="margin-top:6px"><span>${p.points} điểm</span>${p.groups ? `<span>${p.groups} bậc test</span>` : ''}<span>${p.solved_by} bạn giải trọn</span></div></div>
        <div><div class="bar"><i style="width:${pct}%"></i></div><div class="mine" style="margin-top:6px">${p.my_score == null ? (user ? 'Chưa nộp' : '') : `Em: ${Math.round(p.my_score)}/${p.points}`}</div></div></a>`;
    };
    app.innerHTML = `
      <section class="ab">
        <div><a class="ab-back" href="/loi-dai">← Tất cả Lôi Đài</a>
          <h1>${esc(a.title)}</h1>
          <p class="when">${stPill(a.state)} &nbsp; ${fmtDT(a.starts_at)} – ${fmtDT(a.ends_at)} · ${a.players} võ sĩ</p>
          <div class="desc">${miniMarkdown(a.description)}</div></div>
        <div class="ab-clock">${a.state !== 'ended' ? `<p>${a.state === 'live' ? 'Còn lại' : 'Bắt đầu sau'}</p><div class="cd"></div>` : '<p>Lôi Đài đã đóng. Em vẫn nộp bài để luyện tập được, nhưng không tính điểm. Lời giải các bài đã mở.</p>'}
          ${d.me ? `<div class="ab-stat"><div><b>${d.me.rank}</b><small>hạng</small></div><div><b>${d.me.total}</b><small>điểm</small></div><div><b>${d.me.solved}</b><small>bài trọn</small></div></div>`
            : user ? '<p class="muted small" style="font-weight:400">Mở một bài và nộp code để có tên trên bảng xếp hạng.</p>' : `<a class="btn fight" href="/dang-ky?next=${encodeURIComponent(location.pathname)}">Đăng ký để thi</a>`}</div>
      </section>
      <div class="ab-cols">
        <div><h2>Đề bài</h2>
          ${d.problems.length ? `<div class="pgrid">${d.problems.map(card).join('')}</div>`
            : `<div class="empty">${a.state === 'upcoming' ? 'Đề bài sẽ hiện khi Lôi Đài bắt đầu.' : 'Lôi Đài này chưa có bài.'}</div>`}</div>
        <aside><h2>Bảng xếp hạng</h2>${podium(d.board)}${boardTable(d.board, { problems: d.problems.length <= 8 ? d.problems : null })}
          <p class="board-note">Xếp theo điểm. Bằng điểm thì ai ít phút hơn đứng trên, rồi tới ai chạy nhanh hơn.</p></aside>
      </div>`;
    const cd = app.querySelector('.cd');
    if (cd) countdown(cd, a.state === 'live' ? a.ends_at : a.starts_at, d.now, () => setTimeout(load, 1500));
  } catch (e) { app.innerHTML = `<div class="empty">${esc(e.message)} <p><a class="btn" href="/loi-dai">Về trang Lôi Đài</a></p></div>`; }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
