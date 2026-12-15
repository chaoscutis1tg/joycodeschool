// Tiện ích dùng chung cho các trang Lôi Đài (v3)
import { esc } from '../common.js';
export const dbDate = s => new Date(String(s).replace(' ', 'T') + 'Z');
export const STATE = { live: ['Đang diễn ra', 'live'], upcoming: ['Sắp diễn ra', 'soon'], ended: ['Đã kết thúc', 'ended'] };
export const VERDICT = { AC: ['Đúng hết', 'ac'], PART: ['Đúng một phần', 'part'], WA: ['Sai kết quả', 'wa'], TLE: ['Quá thời gian', 'tle'], RE: ['Lỗi khi chạy', 're'], CE: ['Lỗi biên dịch', 'ce'], SKIP: ['Bỏ qua', 'skip'] };
export const DIFF = { de: 'Dễ', vua: 'Vừa', kho: 'Khó' };
export const difPill = d => `<span class="dif ${esc(d || 'vua')}">${DIFF[d] || 'Vừa'}</span>`;
export const stPill = s => `<span class="st ${STATE[s][1]}">${STATE[s][0]}</span>`;
export function fmtDT(s) { return dbDate(s).toLocaleString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
export const fmtMs = ms => (ms >= 1000 ? (ms / 1000).toFixed(2).replace('.', ',') + ' s' : Math.round(ms) + ' ms');
export const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

// Đồng hồ đếm ngược: lệch giờ máy em và máy chủ được bù bằng "now" máy chủ gửi về
export function countdown(el, target, serverNow, onDone) {
  const skew = dbDate(serverNow).getTime() - Date.now();
  const tick = () => {
    if (!document.body.contains(el)) return clearInterval(t);
    let ms = dbDate(target).getTime() - (Date.now() + skew);
    if (ms <= 0) { clearInterval(t); el.innerHTML = '<span><b>00</b><i>giây</i></span>'; onDone && onDone(); return; }
    const d = Math.floor(ms / 86400e3); ms -= d * 86400e3;
    const h = Math.floor(ms / 3600e3); ms -= h * 3600e3;
    const m = Math.floor(ms / 60e3); const s = Math.floor((ms - m * 60e3) / 1000);
    el.innerHTML = `${d ? `<span><b>${d}</b><i>ngày</i></span>` : ''}<span><b>${String(h).padStart(2, '0')}</b><i>giờ</i></span><span><b>${String(m).padStart(2, '0')}</b><i>phút</i></span>${d ? '' : `<span><b>${String(s).padStart(2, '0')}</b><i>giây</i></span>`}`;
  };
  const t = setInterval(tick, 1000); tick();
}

// Bục vinh quang cho 3 bạn đầu
export function podium(board) {
  const top = board.slice(0, 3);
  if (!top.length) return '';
  const cell = (u, r) => u ? `<div class="pod r${r} ${u.me ? 'me' : ''}"><div class="av" aria-hidden="true">${esc(initials(u.name))}</div>
      <div class="nm" title="${esc(u.name)}">${esc(u.name)}</div><div class="pt">${u.total} điểm</div><div class="step">${u.rank}</div></div>` : '<div></div>';
  return `<div class="podium" aria-label="Ba bạn dẫn đầu">${cell(top[1], 2)}${cell(top[0], 1)}${cell(top[2], 3)}</div>`;
}

// Bảng xếp hạng: điểm → phút → tổng thời gian chạy
export function boardTable(board, { problems = null, limit = 100 } = {}) {
  if (!board.length) return '<div class="empty">Chưa có ai nộp bài. Hãy là người đầu tiên bước lên Lôi Đài!</div>';
  return `<div class="board-wrap"><table class="nb"><thead><tr><th>#</th><th>Võ sĩ</th>${problems ? problems.map((p, i) => `<th class="sc" title="${esc(p.title)}">${i + 1}</th>`).join('') : ''}
      <th class="n">Điểm</th><th class="n" title="Tổng số phút từ lúc mở Lôi Đài tới lúc đạt điểm cao nhất mỗi bài">Phút</th><th class="n" title="Tổng thời gian chạy của các bài nộp tốt nhất">Tốc độ</th></tr></thead><tbody>
    ${board.slice(0, limit).map(u => `<tr class="${u.me ? 'me' : ''}"><td class="rk">${u.rank}</td>
      <td class="who"><b>${esc(u.name)}</b>${u.grade ? `<small>${esc(u.grade)}</small>` : ''}${u.me ? '<span class="you">Em</span>' : ''}</td>
      ${problems ? problems.map(p => { const v = u.scores ? u.scores[p.id] : undefined; return `<td class="sc ${v == null ? 'none' : v >= p.points ? 'full' : v > 0 ? 'part' : 'zero'}">${v == null ? '·' : Math.round(v)}</td>`; }).join('') : ''}
      <td class="tot">${u.total}</td><td class="n">${u.penalty}</td><td class="n">${u.runtime != null ? fmtMs(u.runtime) : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

// Bậc thang tư duy: mỗi nhóm test là một bậc (dùng cho đề bài và kết quả chấm)
export function ladder(groups, result = null) {
  const n = groups.length;
  return `<div class="ladder">${groups.map((g, i) => {
    const r = result ? result[i] : null;
    const cls = !r ? '' : r.ok ? 'ok' : r.first_bad === 'TLE' ? 'tle' : 'bad';
    const h = Math.round(30 + 70 * (i + 1) / n);
    const why = r && !r.ok ? `<div class="why">${r.first_bad === 'TLE' ? '<b>Quá thời gian</b> – cần cách nhanh hơn' : r.first_bad === 'SKIP' ? 'Chưa chạy' : `<b>${(VERDICT[r.first_bad] || ['Sai'])[0]}</b>`} · đúng ${r.passed}/${r.tests} test</div>`
      : r && r.ok ? `<div class="why">Qua cả ${r.tests} test · chậm nhất ${fmtMs(r.max_ms)}</div>` : '';
    return `<div class="rung ${cls}"><div class="lv"><i style="height:${h}%"></i></div>
      <div><b>${esc(g.name)}</b><small>${esc(g.desc || '')}${!r && g.tests != null ? ` · ${g.tests} test` : ''}</small>${why}</div>
      <div class="pts">${r ? `${r.earned}<small>/${g.points}</small>` : `${g.points}<small> điểm</small>`}</div></div>`;
  }).join('')}</div>`;
}
