import { api, mountHeader, esc, toast, miniMarkdown } from '../common.js';
import { STATE, VERDICT, countdown, dbDate, difPill, ladder, fmtMs, stPill } from './arena-common.js';
const user = await mountHeader('arena');
const app = document.getElementById('app');
const [, , slug, pid] = location.pathname.split('/').map(decodeURIComponent);

const STARTER = {
  python: '# Đọc dữ liệu bằng input(), in kết quả bằng print()\n# Khi nộp bài: KHÔNG in lời nhắc kiểu "Nhập n:"\nn = int(input())\nprint(n)\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // Đọc bằng cin, in bằng cout. Không in lời nhắc khi nộp bài.\n    long long n;\n    cin >> n;\n    cout << n << "\\n";\n    return 0;\n}\n',
};
const draftKey = l => `jc_arena_${pid}_${l}`;
const ls = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* bỏ qua */ } } };
const tokens = s => String(s).trim().split(/\s+/).join(' ');
const fetchProblem = () => api(`/arena/${encodeURIComponent(slug)}/problems/${encodeURIComponent(pid)}`);

let d;
try { d = await fetchProblem(); }
catch (e) { app.innerHTML = `<div class="page"><div class="empty">${esc(e.message)}<p><a class="btn" href="/loi-dai/${esc(slug)}">Về Lôi Đài</a></p></div></div>`; throw e; }
let p = d.problem;
const a = d.arena;
document.title = p.title + ' – ' + a.title + ' – JOYCODER';
let lang = (d.last && p.langs.includes(d.last.lang)) ? d.last.lang : (p.langs.includes(ls.get('jc_arena_lang')) ? ls.get('jc_arena_lang') : p.langs[0]);
const idx = d.problems.findIndex(x => x.id === p.id);
let tab = 'de', dock = 'run';

app.innerHTML = `
  <div class="ap">
    <section class="ap-left">
      <div class="ap-head">
        <div class="ap-crumb"><a href="/loi-dai/${esc(a.slug)}">← ${esc(a.title)}</a>${stPill(a.state)}${a.state === 'live' ? '<span class="muted">còn <span class="cd inline-cd"></span></span>' : ''}
          <span class="ap-pn">${d.problems.map((x, i) => `<a href="/loi-dai/${esc(a.slug)}/${x.id}" class="${x.id === p.id ? 'on' : ''} ${x.my_score != null && x.my_score >= x.points ? 'full' : ''}" title="${esc(x.title)}">${i + 1}</a>`).join('')}</span></div>
        <h1>${esc(p.title)}</h1>
        <div class="ap-meta">${difPill(p.difficulty)}<span><b>${p.points}</b> điểm</span><span>Giới hạn <b>${p.time_limit_ms / 1000} giây</b>${p.langs.includes('python') ? ` (Python ${d.py_factor * p.time_limit_ms / 1000} giây)` : ''}</span><span><b>${p.test_count}</b> test</span>
          <span class="js-best"></span></div>
        <nav class="ap-tabs js-tabs" role="tablist"></nav>
      </div>
      <div class="ap-body js-body"></div>
    </section>
    <section class="ap-right">
      <div class="ap-bar"><div class="seg ap-lang">${p.langs.map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l === 'cpp' ? 'C++' : 'Python'}</button>`).join('')}</div>
        <button class="btn small ghost js-reset" title="Thay code đang viết bằng code mẫu">Code mẫu</button><span class="sp"></span><span class="saved js-saved"></span></div>
      <div class="ap-editor"></div>
      <div class="ap-dock">
        <div class="ap-dtabs"><button class="t on" data-d="run">Chạy thử</button><button class="t" data-d="subs">Bài đã nộp <span class="js-nsubs"></span></button>
          <div class="acts">${user ? '<button class="btn small ghost js-run" title="Ctrl + Enter">▶ Chạy thử</button><button class="btn small fight js-submit">Nộp bài</button>'
            : `<a class="btn small fight" href="/dang-ky?next=${encodeURIComponent(location.pathname)}">Đăng ký để nộp bài</a><a class="btn small ghost" href="/dang-nhap?next=${encodeURIComponent(location.pathname)}">Đăng nhập</a>`}</div></div>
        <div class="ap-dbody js-dock"></div>
      </div>
    </section>
  </div>`;
const cdEl = app.querySelector('.inline-cd');
if (cdEl) countdown(cdEl, a.ends_at, d.now);

// ---------- cột trái: các thẻ ----------
const TABS = () => [['de', 'Đề bài'], ['bac', p.groups.length ? 'Bậc thang điểm' : 'Cách chấm'], ['toc', 'Bảng tốc độ'], ['giai', 'Lời giải', !p.editorial]];
function renderTabs() {
  app.querySelector('.js-tabs').innerHTML = TABS().filter(t => t[0] !== 'giai' || p.has_editorial)
    .map(([k, l, lock]) => `<button role="tab" data-t="${k}" class="${tab === k ? 'on' : ''}" aria-selected="${tab === k}">${l}${lock ? '<span class="lock" aria-label="chưa mở">🔒</span>' : ''}</button>`).join('');
  app.querySelectorAll('.js-tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; renderTabs(); renderBody(); });
  app.querySelector('.js-best').innerHTML = user && p.my_best ? `Điểm cao nhất của em: <b style="color:var(--${p.my_best >= p.points ? 'jade' : 'gold'})">${Math.round(p.my_best)}</b>` : '';
}
function renderBody() {
  const body = app.querySelector('.js-body');
  if (tab === 'de') {
    body.innerHTML = `${a.state === 'ended' ? '<p class="note">Lôi Đài đã đóng: bài nộp bây giờ để luyện tập, không tính điểm.</p>' : ''}
      <div class="md">${miniMarkdown(p.statement)}</div>
      ${p.input_desc ? `<h3>Dữ liệu vào</h3><div class="md">${miniMarkdown(p.input_desc)}</div>` : ''}
      ${p.output_desc ? `<h3>Kết quả</h3><div class="md">${miniMarkdown(p.output_desc)}</div>` : ''}
      ${p.samples.map((s, i) => `<div class="smp"><div class="smp-h">Ví dụ ${i + 1}<button data-use="${i}">Dùng để chạy thử</button></div>
        <div class="smp-io"><div><span>Dữ liệu vào</span><pre>${esc(s.input)}</pre></div><div><span>Kết quả đúng</span><pre>${esc(s.output)}</pre></div></div></div>`).join('')}
      ${p.groups.length ? `<h3>Điểm theo bậc</h3><p class="muted small" style="margin:0 0 8px">Mỗi bậc là một nhóm test, bậc sau dữ liệu lớn hơn. Xem thẻ “Bậc thang điểm”.</p>${ladder(p.groups)}` : ''}`;
    body.querySelectorAll('[data-use]').forEach(b => b.onclick = () => { setDock('run'); app.querySelector('.js-input').value = p.samples[+b.dataset.use].input; toast('Đã đưa ví dụ vào ô chạy thử.', 'ok', 1500); });
  } else if (tab === 'bac') {
    body.innerHTML = p.groups.length ? `<p class="ladder-intro">Bài này có nhiều cách giải. Cách đơn giản thường qua được bậc thấp; muốn lên bậc cao, chương trình phải <b>nhanh hơn</b> (ít phép tính hơn) và <b>không bỏ sót trường hợp nào</b>. Mỗi bậc chỉ được điểm khi đúng <b>hết</b> các test của bậc đó. Test ví dụ không tính điểm.</p>
      ${ladder(p.groups)}
      <h3>Mẹo leo bậc</h3><div class="md"><ul><li>Viết cách đơn giản nhất trước, nộp để lấy điểm bậc thấp.</li><li>Ước lượng: máy làm được khoảng <b>10^8</b> phép tính mỗi giây với C++, Python chậm hơn nhiều lần.</li>
      <li>Nhìn giới hạn của n ở từng bậc để đoán cần cách nào: n ≤ 1 000 thì hai vòng lặp lồng nhau vẫn kịp; n ≤ 200 000 thì cần cách gần như một vòng.</li><li>Số lớn trong C++: dùng <code>long long</code>.</li></ul></div>`
      : `<p class="ladder-intro">Bài này chia đều điểm cho các test: đúng bao nhiêu test thì được bấy nhiêu phần điểm. Có tất cả ${p.test_count} test, kể cả ${p.samples.length} test ví dụ.</p>`;
  } else if (tab === 'toc') {
    const max = Math.max(1, ...d.speed.map(s => s.ms));
    body.innerHTML = `<p class="ladder-intro">Những bạn đạt trọn điểm, xếp theo thời gian chạy của test chậm nhất. Cùng một bài, cách giải khác nhau có thể nhanh chậm khác nhau hàng trăm lần.</p>
      ${d.speed.length ? `<ol class="speed">${d.speed.map((s, i) => `<li class="${s.me ? 'me' : ''}"><span class="rk">${i + 1}</span><span><b>${esc(s.name)}</b>${s.me ? '<span class="you">Em</span>' : ''}</span>
          <span class="lg">${s.lang === 'cpp' ? 'C++' : 'Python'}</span><span class="ms"><i style="width:${Math.max(6, Math.round(60 * s.ms / max))}px"></i>${fmtMs(s.ms)}</span></li>`).join('')}</ol>`
        : '<div class="editorial-lock"><div class="big">⏱️</div><p>Chưa ai đạt trọn điểm bài này. Em có thể là người đầu tiên lên bảng.</p></div>'}`;
  } else if (tab === 'giai') {
    body.innerHTML = p.editorial ? `<div class="editorial">${p.tags ? `<div class="tags">${p.tags.split(',').map(t => `<span>${esc(t.trim())}</span>`).join('')}</div>` : ''}<div class="md">${miniMarkdown(p.editorial)}</div></div>`
      : `<div class="editorial-lock"><div class="big">🔒</div><p><b>Lời giải mở khi em đạt trọn ${p.points} điểm</b> hoặc khi Lôi Đài kết thúc.</p><p class="small">Hãy tự nghĩ trước: so sánh cách của em với các cách khác sau khi giải xong sẽ nhớ lâu hơn nhiều.</p></div>`;
  }
}
renderTabs(); renderBody();

// ---------- trình soạn code ----------
const cm = CodeMirror(app.querySelector('.ap-editor'), { lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, styleActiveLine: true, theme: 'night',
  extraKeys: { Tab: c => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    '), 'Ctrl-Enter': () => run(), 'Cmd-Enter': () => run() } });
function setLang(l) {
  lang = l; ls.set('jc_arena_lang', l);
  cm.setOption('mode', l === 'cpp' ? 'text/x-c++src' : 'python');
  const saved = ls.get(draftKey(l));
  cm.setValue(saved != null ? saved : (d.last && d.last.lang === l ? d.last.code : STARTER[l]));
  app.querySelectorAll('.ap-lang button').forEach(b => b.classList.toggle('on', b.dataset.l === l));
}
setLang(lang);
let saveT;
cm.on('change', () => { clearTimeout(saveT); saveT = setTimeout(() => { ls.set(draftKey(lang), cm.getValue()); app.querySelector('.js-saved').textContent = 'Đã lưu nháp trên máy'; }, 600); });
app.querySelectorAll('.ap-lang button').forEach(b => b.onclick = () => setLang(b.dataset.l));
app.querySelector('.js-reset').onclick = () => { if (confirm('Thay code đang viết bằng code mẫu?')) cm.setValue(STARTER[lang]); };

// ---------- khay dưới: chạy thử / bài đã nộp ----------
let subs = d.submissions;
let runHtml = '';
const dockEl = app.querySelector('.js-dock');
function setDock(k) {
  if (dock === 'run' && app.querySelector('.js-input')) runInput = app.querySelector('.js-input').value;
  dock = k;
  app.querySelectorAll('.ap-dtabs .t').forEach(b => b.classList.toggle('on', b.dataset.d === k));
  renderDock();
}
let runInput = p.samples[0] ? p.samples[0].input : '';
function renderDock() {
  app.querySelector('.js-nsubs').textContent = subs.length ? `(${subs.length})` : '';
  if (dock === 'run') {
    dockEl.innerHTML = `<label for="ap-in">Dữ liệu chạy thử (em sửa tùy ý)</label><textarea id="ap-in" class="js-input" rows="3" spellcheck="false">${esc(runInput)}</textarea><div class="runres js-runres">${runHtml}</div>`;
    dockEl.querySelector('.js-input').oninput = e => { runInput = e.target.value; };
  } else dockEl.innerHTML = subs.length ? subs.map(subCard).join('') : `<p class="muted">${user ? 'Em chưa nộp lần nào. Nộp sớm để giữ chỗ trên bảng xếp hạng, sau đó cải tiến dần.' : 'Đăng nhập để nộp bài.'}</p>`;
}
app.querySelectorAll('.ap-dtabs .t').forEach(b => b.onclick = () => setDock(b.dataset.d));
renderDock();

let busy = false;
async function run() {
  if (!user || busy) return;
  setDock('run');
  busy = true; const btn = app.querySelector('.js-run'); btn.disabled = true;
  runHtml = '<div class="hd"><span class="spinner"></span> Đang chạy trên máy chủ…</div>'; app.querySelector('.js-runres').innerHTML = runHtml;
  try {
    const input = runInput;
    const r = await api('/arena/run', { method: 'POST', body: { lang, code: cm.getValue(), input, problemId: p.id } });
    const sample = p.samples.find(s => s.input.trim() === input.trim());
    const match = r.ok && sample ? tokens(r.out) === tokens(sample.output) : null;
    runHtml = r.compile ? `<div class="hd"><span class="vd ce">Lỗi biên dịch</span></div><pre class="err">${esc(r.message)}</pre>`
      : `<div class="hd"><b>Kết quả</b>${match === true ? '<span class="vd ac">Khớp ví dụ</span>' : match === false ? '<span class="vd wa">Chưa khớp ví dụ</span>' : ''}<span class="muted small">${fmtMs(r.ms)}</span></div>
         <pre>${esc(r.out) || '<span class="muted">(không in gì)</span>'}</pre>${r.err ? `<pre class="err">${esc(r.err)}</pre>` : ''}
         ${match === false ? `<p class="small muted" style="margin:8px 0 0">Kết quả đúng của ví dụ:</p><pre>${esc(sample.output)}</pre>` : ''}`;
  } catch (e) { runHtml = `<pre class="err">${esc(e.message)}</pre>`; }
  finally { busy = false; btn.disabled = false; if (dock === 'run') app.querySelector('.js-runres').innerHTML = runHtml; }
}

function subCard(s) {
  const V = VERDICT[s.verdict] || ['Đang chấm…', 'pending'];
  const pending = s.status !== 'done';
  const det = s.detail || { tests: [], groups: [] };
  const tests = Array.isArray(det) ? det : det.tests || [];
  const groups = Array.isArray(det) ? [] : det.groups || [];
  const bad = tests.filter(t => t.expected != null || t.err).slice(0, 2);
  return `<div class="sub" data-id="${s.id}">
    <div class="sub-h">${pending ? '<span class="vd pending"><span class="spinner"></span> Đang chấm…</span>' : `<span class="vd ${V[1]}">${V[0]}</span><span class="sc">${Math.round(s.score * 100) / 100}<small class="muted">/${p.points}</small></span>
      <span class="mt">${s.passed}/${s.total} test · chậm nhất ${fmtMs(s.time_ms)}</span>`}
      <span class="mt">${s.lang === 'cpp' ? 'C++' : 'Python'} · ${dbDate(s.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}${s.practice ? ' · luyện tập' : ''}</span></div>
    ${s.message ? `<pre class="err">${esc(s.message)}</pre>` : ''}
    ${groups.length ? ladder(groups, groups) : ''}
    ${tests.length ? `<div class="tchips">${tests.map(t => `<span class="t ${VERDICT[t.v][1]}" title="Test ${t.i}${t.sample ? ' (ví dụ)' : ''}: ${VERDICT[t.v][0]}${t.ms != null ? ' · ' + t.ms + ' ms' : ''}">${t.sample ? 'v' : ''}${t.i}</span>`).join('')}</div>` : ''}
    ${bad.map(t => `<div class="diff"><p class="small" style="margin:0 0 4px"><b>Test ${t.i}${t.sample ? ' (ví dụ)' : ''}:</b> ${VERDICT[t.v][0]}</p>
      ${t.expected != null ? `<div class="smp-io"><div><span>Dữ liệu vào</span><pre>${esc(t.input)}</pre></div><div><span>Kết quả đúng</span><pre>${esc(t.expected)}</pre></div><div><span>Code của em in ra</span><pre>${esc(t.got) || '(không in gì)'}</pre></div></div>` : ''}
      ${t.err ? `<pre class="err">${esc(t.err)}</pre>` : ''}</div>`).join('')}
  </div>`;
}

async function submit() {
  if (busy) return;
  if (!cm.getValue().trim()) return toast('Em chưa viết code.', 'err');
  busy = true; const btn = app.querySelector('.js-submit'); btn.disabled = true;
  try {
    const r = await api(`/arena/${encodeURIComponent(slug)}/problems/${p.id}/submit`, { method: 'POST', body: { lang, code: cm.getValue() } });
    subs.unshift({ id: r.id, lang, status: 'pending', created_at: new Date().toISOString().slice(0, 19).replace('T', ' '), practice: r.practice });
    setDock('subs');
    for (let i = 0; i < 180; i++) {
      await new Promise(res => setTimeout(res, i < 5 ? 700 : 1500));
      const s = (await api('/arena/submissions/' + r.id)).submission;
      subs[subs.findIndex(x => x.id === r.id)] = s;
      if (dock === 'subs') renderDock(); else app.querySelector('.js-nsubs').textContent = `(${subs.length})`;
      if (s.status === 'done') {
        const before = p.my_best || 0;
        if (s.verdict === 'AC') toast(`Đúng hết! ${s.score} điểm`, 'ok', 5000);
        else if (s.score > before) toast(`Lên bậc: ${s.score}/${p.points} điểm`, 'ok', 4000);
        const card = dockEl.querySelector(`.sub[data-id="${s.id}"]`); if (card && s.verdict === 'AC') card.classList.add('solved-burst');
        // cập nhật điểm cao nhất, bảng tốc độ, lời giải (mở khi đạt trọn điểm)
        try { d = await fetchProblem(); const hadEd = !!p.editorial; p = d.problem; renderTabs(); if (!hadEd && p.editorial) toast('Lời giải đã mở – xem thẻ “Lời giải” để so sánh các cách.', 'ok', 6000); if (tab !== 'de') renderBody(); } catch (_) { /* bỏ qua */ }
        break;
      }
    }
  } catch (e) { toast(e.message, 'err', 5000); }
  finally { busy = false; btn.disabled = false; }
}
if (user) { app.querySelector('.js-run').onclick = run; app.querySelector('.js-submit').onclick = submit; }
