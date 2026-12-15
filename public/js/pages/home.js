import { api, mountHeader, esc, STATE_VI } from '../common.js';
import { STATE, fmtDT, countdown } from './arena-common.js';
const user = await mountHeader('courses');
if (user) document.querySelector('.js-cta').innerHTML = `<a class="btn big signup" href="/cua-toi">Vào học tiếp</a><a class="btn big ghost-light" href="/loi-dai">🏆 Vào Lôi Đài</a>`;

// ----- Khóa học -----
const COVERS = ['#17365d', '#0f766e', '#b45309', '#6d28d9', '#be123c', '#1d4ed8'];
const box = document.querySelector('.js-courses');
api('/public/courses').then(({ courses }) => {
  box.innerHTML = courses.length ? courses.map((c, i) => {
    const st = c.enrollment && c.enrollment !== 'none' ? `<span class="pill yellow">${STATE_VI[c.enrollment]}${c.percent != null ? ' · ' + c.percent + '%' : ''}</span>` : '';
    return `<a class="h-course" href="/khoa-hoc/${esc(c.slug)}">
      <div class="hc-cover" style="--c:${COVERS[i % COVERS.length]}"><span class="hc-emoji">${esc(c.cover_emoji)}</span><span class="hc-price ${c.is_free ? 'free' : ''}">${c.is_free ? 'Miễn phí' : 'Có phí'}</span></div>
      <div class="hc-body"><h3>${esc(c.title)}</h3><p>${esc(c.summary)}</p>
        <div class="hc-meta">${c.age_min ? `<span>${c.age_min}–${c.age_max} tuổi</span>` : ''}<span>${esc(c.language)}</span><span>${c.lesson_count} bài · ${Math.round(c.minutes / 60 * 10) / 10} giờ</span>${st}</div>
        <span class="hc-go">${c.enrollment === 'active' || c.enrollment === 'completed' ? 'Học tiếp' : c.is_free ? 'Học miễn phí' : 'Xem khóa học'}</span></div></a>`;
  }).join('') : '<div class="empty">Chưa có khóa học nào được mở. Trong lúc chờ, em hãy <a href="/thu-code">thử code miễn phí</a>.</div>';
}).catch(e => { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; });

// ----- Lôi Đài -----
const medal = r => ['🥇', '🥈', '🥉'][r - 1] || r;
api('/arena/home').then(h => {
  const el = document.querySelector('.js-arena');
  const f = h.feature;
  if (!f) {
    el.innerHTML = `<div class="ha-head"><span class="ha-state">Lôi Đài</span><h2>Sắp mở trận đầu tiên</h2></div><p>Đăng ký trước để được thi ngay khi Lôi Đài mở.</p><a class="btn arena-btn" href="/loi-dai">Xem Lôi Đài</a>`;
  } else {
    el.classList.add(STATE[f.state][1]);
    el.innerHTML = `<div class="ha-head"><span class="ha-state">${STATE[f.state][0]}</span><h2>${esc(f.title)}</h2>
        <p class="ha-sub">${f.problem_count} bài · ${f.players} võ sĩ đã lên đài</p></div>
      ${f.state !== 'ended' ? `<p class="ha-lbl">${f.state === 'live' ? 'Còn lại' : 'Bắt đầu sau'}</p><div class="cd big-cd js-cd"></div>` : `<p class="ha-lbl">Đã kết thúc ${fmtDT(f.ends_at)}</p>`}
      <div class="ha-podium">${f.top.length ? f.top.slice(0, 3).map(u => `<div class="pd r${u.rank}"><span class="pd-m">${medal(u.rank)}</span><b>${esc(u.name)}</b><span>${u.total} điểm</span></div>`).join('') : '<p class="ha-empty">Chưa ai ghi điểm. Lên đài sớm để đứng đầu bảng!</p>'}</div>
      <a class="btn big arena-btn" href="/loi-dai/${esc(f.slug)}">${f.state === 'live' ? '🥊 Vào thi ngay' : f.state === 'upcoming' ? 'Xem trước' : 'Xem kết quả'}</a>`;
    const cd = el.querySelector('.js-cd');
    if (cd) countdown(cd, f.state === 'live' ? f.ends_at : f.starts_at, h.now);
  }
  const list = [...h.live, ...h.upcoming];
  document.querySelector('.js-arenas').innerHTML = list.length ? `<div class="arena-grid">${list.map(a => `<a class="arena-card ${STATE[a.state][1]}" href="/loi-dai/${esc(a.slug)}">
      <span class="ac-state">${STATE[a.state][0]}</span><h3>${esc(a.title)}</h3>
      <p class="muted small">${a.problem_count} bài · tối đa ${a.max_points} điểm · ${a.players} võ sĩ</p>
      <p class="small">${a.state === 'live' ? 'Kết thúc ' + fmtDT(a.ends_at) : 'Bắt đầu ' + fmtDT(a.starts_at)}</p>
      <span class="btn ${a.state === 'live' ? 'arena-btn' : 'ghost'}">${a.state === 'live' ? 'Vào thi' : 'Xem trước'}</span></a>`).join('')}</div><p><a href="/loi-dai">Xem tất cả Lôi Đài và kết quả các trận trước</a></p>`
    : '<div class="empty">Hiện chưa có trận nào đang mở. <a href="/loi-dai">Xem kết quả các trận trước</a></div>';
  document.querySelector('.js-hall').innerHTML = `<h3>🏅 Bảng vàng</h3><p class="muted small">Những võ sĩ nhiều điểm nhất</p>${h.hall.length
    ? `<ol class="hall-list">${h.hall.map(x => `<li><span class="hr">${medal(x.rank)}</span><span class="hn"><b>${esc(x.name)}</b>${x.grade ? ` <span class="muted small">${esc(x.grade)}</span>` : ''}</span><span class="hp">${x.total}</span></li>`).join('')}</ol>`
    : '<p class="muted">Chưa có ai trên bảng vàng. Người đầu tiên có thể là em!</p>'}`;
}).catch(() => { document.querySelector('.js-arena').innerHTML = '<p>Không tải được Lôi Đài.</p>'; });
