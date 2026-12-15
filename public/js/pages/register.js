import { api, mountHeader } from '../common.js';
const user = await mountHeader('register');
if (user) location.href = '/cua-toi';
const f = document.getElementById('f');
const err = document.getElementById('err');
const hint = document.querySelector('.js-uhint');
let userTouched = false;
// Gợi ý tên đăng nhập từ họ tên: "Nguyễn Văn An" → "annv"
const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z\s]/g, '').trim();
function suggest() {
  const w = plain(f.full_name.value).split(/\s+/).filter(Boolean);
  if (!w.length) return '';
  return (w[w.length - 1] + w.slice(0, -1).map(x => x[0]).join('')).slice(0, 20);
}
let checkT;
async function check() {
  const u = f.username.value.trim().toLowerCase();
  if (!u) { hint.textContent = ''; return; }
  if (!/^[a-z0-9._]{3,30}$/.test(u)) { hint.textContent = '3–30 ký tự: chữ không dấu, số, . hoặc _'; hint.className = 'js-uhint bad'; return; }
  try {
    const r = await api('/auth/username-check?u=' + encodeURIComponent(u));
    hint.textContent = r.ok ? '✔ Dùng được' : '✘ Đã có người dùng, hãy thêm số (ví dụ ' + u + '2)';
    hint.className = 'js-uhint ' + (r.ok ? 'good' : 'bad');
  } catch (_) { hint.textContent = ''; }
}
f.full_name.addEventListener('input', () => { if (!userTouched) { f.username.value = suggest(); clearTimeout(checkT); checkT = setTimeout(check, 400); } });
f.username.addEventListener('input', () => { userTouched = true; f.username.value = f.username.value.toLowerCase().replace(/\s/g, ''); clearTimeout(checkT); checkT = setTimeout(check, 400); });
f.onsubmit = async e => {
  e.preventDefault();
  err.textContent = '';
  f.querySelectorAll('.field.bad').forEach(x => x.classList.remove('bad'));
  const body = Object.fromEntries(new FormData(f));
  body.consent = f.consent.checked;
  const btn = f.querySelector('button'); btn.disabled = true;
  try {
    await api('/auth/register', { method: 'POST', body });
    const next = new URLSearchParams(location.search).get('next');
    location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/cua-toi?moi=1';
  } catch (ex) {
    err.textContent = ex.message;
    const fields = (ex.data && ex.data.fields) || {};
    for (const k of Object.keys(fields)) { const inp = f.elements[k]; if (inp) (inp.closest('.field') || inp.closest('label')).classList.add('bad'); }
    const first = Object.keys(fields)[0]; if (first && f.elements[first]) f.elements[first].focus();
  } finally { btn.disabled = false; }
};
