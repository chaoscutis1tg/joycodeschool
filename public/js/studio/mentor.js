// Khung AI Mentor: gợi ý 3 bậc, giải thích lỗi, giải thích đoạn code, hỏi tự do.
// Máy chủ thêm ngữ cảnh bài học, giới hạn lượt dùng và chặn câu trả lời chứa nguyên lời giải.
import { api, esc, miniMarkdown, toast } from '../common.js';

export function createMentor(panel, { getContext, loggedIn }) {
  let hintLevelUsed = 0;   // bậc gợi ý đã dùng cho nhiệm vụ hiện tại
  let lastStep = null;
  let busy = false;
  panel.innerHTML = `
    <div class="mt-head"><b>🤖 Mentor JOYCODER</b><span class="small muted mt-quota"></span><button class="btn small ghost mt-close">✕</button></div>
    ${loggedIn ? `
    <div class="mt-actions">
      <div class="mt-hints"><span class="small muted">Gợi ý:</span>
        <button class="btn small" data-hint="1" title="Câu hỏi gợi mở">💡 Bậc 1</button>
        <button class="btn small" data-hint="2" title="Chỉ ra chỗ cần xem">🔎 Bậc 2</button>
        <button class="btn small" data-hint="3" title="Ví dụ tương tự">🧩 Bậc 3</button></div>
      <div class="row"><button class="btn small ghost mt-err">🩺 Giải thích lỗi</button><button class="btn small ghost mt-code">📖 Giải thích code đang chọn</button></div>
    </div>
    <div class="mt-log"><div class="mt-msg bot">Chào em! Mentor sẽ gợi ý từng bước để em tự tìm ra cách làm, không làm bài hộ em nhé. Hãy thử gợi ý bậc 1 trước.</div></div>
    <form class="mt-form"><textarea rows="2" placeholder="Hỏi Mentor về bài lập trình… (Enter để gửi)"></textarea><button class="btn small purple">Gửi</button></form>`
    : '<div class="mt-log"><div class="mt-msg bot">Mentor dành cho học sinh đã có tài khoản. <a href="/dang-nhap">Đăng nhập</a> để được gợi ý khi làm bài.</div></div>'}`;
  const log = panel.querySelector('.mt-log');
  panel.querySelector('.mt-close').onclick = () => panel.dispatchEvent(new CustomEvent('mentor-close'));
  if (!loggedIn) return { open() {}, refresh() {} };

  function add(cls, html) { const d = document.createElement('div'); d.className = 'mt-msg ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function refreshHints() {
    const ctx = getContext();
    if (ctx.stepId !== lastStep) { lastStep = ctx.stepId; hintLevelUsed = 0; }
    panel.querySelectorAll('[data-hint]').forEach(b => {
      const lv = +b.dataset.hint;
      b.hidden = !ctx.stepId;
      b.disabled = busy || lv > hintLevelUsed + 1;
      b.title = lv > hintLevelUsed + 1 ? `Dùng gợi ý bậc ${lv - 1} trước` : b.title;
    });
    panel.querySelector('.mt-hints').hidden = !ctx.stepId;
    panel.querySelector('.mt-err').disabled = busy || !ctx.error;
  }

  async function ask(mode, extra = {}) {
    if (busy) return;
    const ctx = getContext();
    const labels = { hint: `Cho em gợi ý bậc ${extra.level}`, explain_error: 'Giải thích lỗi giúp em', explain_code: 'Giải thích đoạn code này giúp em', ask: extra.question };
    add('me', esc(labels[mode] || ''));
    const wait = add('bot', '<span class="muted">Mentor đang suy nghĩ…</span>');
    busy = true; refreshHints();
    try {
      const r = await api('/ai/mentor', { method: 'POST', body: { mode, ...extra, code: ctx.code, language: ctx.lang, ladder: ctx.level, error: ctx.error, selection: ctx.selection, stepId: ctx.stepId, failing: ctx.failing } });
      wait.innerHTML = miniMarkdown(r.answer) + `<div class="mt-foot">${r.mock ? '<span class="pill yellow">chế độ thử</span> ' : ''}<a href="#" class="mt-flag" data-id="${r.id}">⚑ Câu trả lời không phù hợp</a></div>`;
      wait.querySelector('.mt-flag').onclick = async e => {
        e.preventDefault();
        await api(`/ai/messages/${r.id}/flag`, { method: 'POST' }).catch(() => {});
        e.target.replaceWith(document.createTextNode('Đã báo cho giáo viên. Cảm ơn em!'));
      };
      if (mode === 'hint') hintLevelUsed = Math.max(hintLevelUsed, extra.level);
      setQuota(r.remaining);
    } catch (e) {
      wait.innerHTML = `<span style="color:#b91c1c">${esc(e.message)}</span>`;
      if (e.data && e.data.remaining !== undefined) setQuota(e.data.remaining);
    }
    busy = false; refreshHints();
  }
  function setQuota(n) { if (n !== undefined && n !== null) panel.querySelector('.mt-quota').textContent = `còn ${n} lượt hôm nay`; }

  panel.querySelectorAll('[data-hint]').forEach(b => b.onclick = () => ask('hint', { level: +b.dataset.hint }));
  panel.querySelector('.mt-err').onclick = () => ask('explain_error');
  panel.querySelector('.mt-code').onclick = () => {
    const ctx = getContext();
    if (!ctx.selection) return toast('Hãy bôi đen vài dòng code hoặc bấm chọn một khối trước.', 'info');
    ask('explain_code');
  };
  const form = panel.querySelector('.mt-form');
  const ta = form.querySelector('textarea');
  form.onsubmit = e => { e.preventDefault(); const q = ta.value.trim(); if (!q) return; ta.value = ''; ask('ask', { question: q }); };
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  api('/ai/quota').then(r => setQuota(r.remaining)).catch(() => {});

  return {
    open(mode, level) { refreshHints(); if (mode === 'hint') ask('hint', { level: Math.min(level || hintLevelUsed + 1, 3) }); else if (mode) ask(mode); },
    refresh: refreshHints,
  };
}
