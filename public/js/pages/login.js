import { api, mountHeader } from '../common.js';
await mountHeader();
const f = document.getElementById('f');
f.onsubmit = async e => {
  e.preventDefault();
  const err = document.getElementById('err');
  err.textContent = '';
  try {
    const r = await api('/auth/login', { method: 'POST', body: { username: f.username.value, password: f.password.value } });
    const next = new URLSearchParams(location.search).get('next');
    location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : (r.user.role === 'admin' ? '/quan-tri' : '/cua-toi');
  } catch (ex) { err.textContent = ex.message; }
};
