// Tiện ích dùng chung cho mọi trang
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = null;
  try { data = await res.json(); } catch (_) { data = {}; }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Lỗi ${res.status}`);
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

let meCache;
export async function me() {
  if (meCache === undefined) {
    try { meCache = (await api('/me')).user; } catch (_) { meCache = null; }
  }
  return meCache;
}

export function toast(msg, kind = 'info', ms = 3500) {
  let box = document.querySelector('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
}

export function fmtDate(s) {
  if (!s) return '—';
  const d = new Date(String(s).replace(' ', 'T') + (/[zZ]$/.test(s) ? '' : 'Z'));
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
export const STATE_VI = { none: 'Chưa ghi danh', active: 'Đang học', completed: 'Hoàn thành', paused: 'Tạm dừng', cancelled: 'Đã hủy', expired: 'Hết hạn' };

// Thanh điều hướng trên cùng
export async function mountHeader(active) {
  const user = await me();
  const h = document.createElement('header');
  h.className = 'site-header';
  h.innerHTML = `
    <a class="brand" href="/"><span class="logo">JOY</span>CODER <small>GAME STUDIO</small></a>
    <nav>
      <a href="/#khoa-hoc" class="${active === 'courses' ? 'active' : ''}">Khóa học</a>
      <a href="/thu-code" class="${active === 'play' ? 'active' : ''}">Thử code miễn phí</a>
      <a href="/loi-dai" class="nav-arena ${active === 'arena' ? 'active' : ''}">🏆 Lôi Đài</a>
      ${user ? `<a href="/cua-toi" class="${active === 'my' ? 'active' : ''}">Khóa học của tôi</a>` : ''}
      ${user && user.role === 'admin' ? `<a href="/quan-tri" class="${active === 'admin' ? 'active' : ''}">Quản trị</a>` : ''}
    </nav>
    <div class="who">${user
      ? `<span class="hello">👋 ${esc(user.display_name)}</span><button class="btn small ghost js-logout">Đăng xuất</button>`
      : `<a class="btn small ghost-light" href="/dang-nhap?next=${encodeURIComponent(location.pathname)}">Đăng nhập</a><a class="btn small signup" href="/dang-ky${['/', '/dang-nhap', '/dang-ky'].includes(location.pathname) ? '' : '?next=' + encodeURIComponent(location.pathname)}">Đăng ký</a>`}</div>`;
  document.body.prepend(h);
  const lo = h.querySelector('.js-logout');
  if (lo) lo.onclick = async () => { await api('/auth/logout', { method: 'POST' }); location.href = '/'; };
  return user;
}

// Hộp thoại đơn giản
export function modal(html, { wide } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><button class="modal-x" aria-label="Đóng">✕</button>${html}</div>`;
  document.body.appendChild(back);
  const close = () => back.remove();
  back.querySelector('.modal-x').onclick = close;
  back.addEventListener('mousedown', e => { if (e.target === back) close(); });
  return { el: back.querySelector('.modal'), close };
}

// Markdown rút gọn cho nội dung bài: **đậm**, `code`, ```khối code```, - gạch đầu dòng, # tiêu đề
export function miniMarkdown(src) {
  const parts = String(src || '').split(/```/);
  return parts.map((part, i) => {
    if (i % 2 === 1) return `<pre class="md-code">${esc(part.replace(/^\w*\n/, ''))}</pre>`;
    return part.split(/\n{2,}/).map(block => {
      const lines = block.split('\n');
      if (lines.every(l => /^\s*[-*] /.test(l) || !l.trim())) {
        return '<ul>' + lines.filter(l => l.trim()).map(l => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('') + '</ul>';
      }
      const h = block.match(/^(#{1,3}) (.*)$/);
      if (h && lines.length === 1) return `<h${h[1].length + 2}>${inline(h[2])}</h${h[1].length + 2}>`;
      return block.trim() ? `<p>${lines.map(inline).join('<br>')}</p>` : '';
    }).join('');
  }).join('');
  function inline(s) {
    return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  }
}
