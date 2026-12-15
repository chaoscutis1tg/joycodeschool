// Joy – chú robot trợ giảng nổi trên trang học và Sân chơi.
// Bấm vào Joy để hỏi; Joy tự nhắc khi em gặp lỗi hoặc chấm bài chưa đạt (chỉ nhắc, không tự gọi AI).
import { api, esc, miniMarkdown } from './common.js';

const OFFLINE = [
  [/nhap|input|cin|ban phim/, 'Để **nhập dữ liệu**: Python `n = int(input())`, C++ `cin >> n;`. Bấm Chạy, khung Kết quả sẽ hiện ô để em gõ.'],
  [/in ra|print|cout/, 'Để **in kết quả**: Python `print(a, b)`, C++ `cout << a << " " << b << endl;`.'],
  [/vong lap|for|while/, '**Vòng lặp**: Python `for i in range(1, 11):` chạy i = 1…10. C++ `for (int i = 1; i <= 10; i++) { }`.'],
  [/if|dieu kien|neu/, '**Điều kiện**: Python `if n % 2 == 0:` … `else:`. So sánh bằng dùng `==`.'],
  [/loi|sai|error|khong chay/, 'Khi có lỗi: nhìn **dòng tô đỏ**, đọc giải thích tiếng Việt ở khung Kết quả, kiểm tra dấu `:` `;` `()` và tên biến.'],
];
const plain = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

export function mountJoy({ getContext = () => ({}), loggedIn = false, greeting = '', where = 'learn' } = {}) {
  const root = document.createElement('div');
  root.className = 'joy';
  root.innerHTML = `
    <div class="joy-bubble" hidden role="status"><button class="joy-bx" aria-label="Ẩn lời nhắc">✕</button><span class="joy-bt"></span></div>
    <button class="joy-fab" aria-label="Hỏi Joy – trợ giảng" title="Hỏi Joy"><img src="/img/joy-head.png" alt="" width="64" height="64"></button>
    <section class="joy-panel" hidden aria-label="Trò chuyện với Joy">
      <header><img class="joy-fig" src="/img/joy.png" alt="Robot Joy" width="54" height="72"><div><b>Joy</b><span>Trợ giảng của em</span></div>
        <span class="joy-quota"></span><button class="joy-x" aria-label="Đóng">✕</button></header>
      <div class="joy-msgs" aria-live="polite"></div>
      <div class="joy-chips">
        <button data-act="hint">💡 Gợi ý cho em</button><button data-act="explain_error">🩺 Giải thích lỗi</button>
        <button data-act="explain_code">🔍 Code này làm gì?</button><button data-act="lesson">📌 Bài này học gì?</button>
      </div>
      <form class="joy-form"><textarea rows="1" placeholder="Hỏi Joy điều em chưa hiểu…" maxlength="600"></textarea><button class="btn small" aria-label="Gửi">Gửi</button></form>
    </section>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const panel = $('.joy-panel'), msgs = $('.joy-msgs'), bubble = $('.joy-bubble'), ta = $('.joy-form textarea');
  let hintLevel = 0, pendingAct = null, busy = false, opened = false;

  const add = (who, html) => {
    const d = document.createElement('div');
    d.className = 'joy-m ' + (who === 'joy' ? 'bot' : who);
    d.innerHTML = who === 'joy' ? `<img src="/img/joy-head.png" alt="" width="28" height="28"><div class="joy-t">${html}</div>` : `<div class="joy-t">${html}</div>`;
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
    return d;
  };
  function hello() {
    if (msgs.children.length) return;
    add('joy', miniMarkdown(greeting || `Chào em! Mình là **Joy** 🤖. Em chưa hiểu chỗ nào trong bài, code báo lỗi, hay cần gợi ý bài tập thì cứ hỏi mình nhé.${loggedIn ? '' : '\n\nEm **đăng nhập** để Joy xem được code của em và trả lời kỹ hơn.'}`));
  }
  function open(focus = true) {
    panel.hidden = false; opened = true; root.classList.add('open'); hideBubble(); hello();
    if (loggedIn) api('/ai/quota').then(q => { $('.joy-quota').textContent = `còn ${q.remaining} lượt hôm nay`; }).catch(() => {});
    if (focus) setTimeout(() => ta.focus(), 50);
  }
  function close() { panel.hidden = true; root.classList.remove('open'); }
  $('.joy-fab').onclick = () => (panel.hidden ? open() : close());
  $('.joy-x').onclick = close;
  root.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  // ---- lời nhắc nổi ----
  let bubbleT = null;
  function nudge(text, act) {
    if (!panel.hidden) return;
    $('.joy-bt').textContent = text;
    pendingAct = act || null;
    bubble.hidden = false; root.classList.add('nudge');
    clearTimeout(bubbleT); bubbleT = setTimeout(hideBubble, 14000);
  }
  function hideBubble() { bubble.hidden = true; root.classList.remove('nudge'); }
  $('.joy-bx').onclick = e => { e.stopPropagation(); hideBubble(); pendingAct = null; };
  $('.joy-bt').onclick = () => { const a = pendingAct; open(false); if (a) ask(a); };

  // ---- hỏi ----
  async function ask(act, question = '') {
    if (busy) return;
    const ctx = getContext() || {};
    if (act === 'lesson') {
      add('me', esc('Bài này học gì?'));
      if (ctx.summary) { add('joy', miniMarkdown(ctx.summary.length > 900 ? ctx.summary.slice(0, 900) + '…' : ctx.summary) + '<p class="small">Xem đầy đủ ở tab <b>Tóm tắt</b> bên trái.</p>'); return; }
      act = 'ask'; question = 'Bài học này dạy điều gì? Tóm tắt ngắn giúp em.';
    }
    const labels = { hint: 'Cho em gợi ý', explain_error: 'Giải thích lỗi giúp em', explain_code: 'Đoạn code này làm gì?' };
    if (act !== 'ask') add('me', esc(labels[act] || act)); else add('me', esc(question));
    if (act === 'explain_error' && !ctx.error) { add('joy', miniMarkdown('Hiện code của em **chưa báo lỗi** nào. Em bấm **Chạy** trước, nếu có lỗi Joy sẽ giải thích nhé!')); return; }
    if (act === 'hint' && !ctx.exId && !ctx.stepId) { add('joy', miniMarkdown('Em chọn một **bài tập** (tab Bài tập bên trái) hoặc nhiệm vụ trước, rồi xin gợi ý nhé. Gợi ý sẽ đi từ dễ đến chi tiết, nhưng Joy không giải hộ đâu 😉')); return; }
    if (!loggedIn) {
      const q = plain(question || act);
      const hit = OFFLINE.find(([re]) => re.test(q));
      add('joy', miniMarkdown(hit ? hit[1] : 'Em **đăng nhập** để Joy đọc được code và trả lời kỹ hơn nhé. Joy vẫn giải thích được: nhập dữ liệu, in kết quả, vòng lặp, điều kiện, cách sửa lỗi.'));
      return;
    }
    if (act === 'hint') hintLevel = Math.min(3, hintLevel + 1);
    busy = true;
    const wait = add('joy', '<span class="joy-dots"><i></i><i></i><i></i></span>');
    try {
      const r = await api('/ai/mentor', { method: 'POST', body: {
        mode: act, level: hintLevel || 1, question, code: ctx.code || '', language: ctx.lang || 'python', error: ctx.error || '', selection: ctx.selection || '',
        stepId: ctx.stepId || undefined, lessonId: ctx.lessonId || undefined, exId: ctx.exId || undefined, failing: ctx.failing || [], ladder: 4,
      } });
      wait.querySelector('.joy-t').innerHTML = miniMarkdown(r.answer) + (act === 'hint' && hintLevel < 3 ? '<p class="small joy-more">Vẫn chưa ra? Bấm <b>💡 Gợi ý</b> lần nữa để Joy nói rõ hơn.</p>' : '');
      $('.joy-quota').textContent = `còn ${r.remaining} lượt hôm nay`;
    } catch (e) { wait.querySelector('.joy-t').innerHTML = esc(e.message); }
    finally { busy = false; msgs.scrollTop = msgs.scrollHeight; }
  }
  root.querySelectorAll('.joy-chips button').forEach(b => b.onclick = () => ask(b.dataset.act));
  $('.joy-form').onsubmit = e => { e.preventDefault(); const q = ta.value.trim(); if (!q) return; ta.value = ''; ask('ask', q); };
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('.joy-form').requestSubmit(); } });

  // lời chào lần đầu trong phiên
  try {
    if (!sessionStorage.getItem('jc_joy_hi_' + where)) {
      setTimeout(() => { if (!opened) nudge('Chào em, mình là Joy! Chỗ nào chưa hiểu cứ bấm vào mình để hỏi nhé.'); }, 4000);
      sessionStorage.setItem('jc_joy_hi_' + where, '1');
    }
  } catch (_) { /* bỏ qua */ }

  return { open, close, nudge, ask, resetHints: () => { hintLevel = 0; } };
}
