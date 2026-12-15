'use strict';
// AI Mentor (mục 4.3, 12.3 đề án): gợi ý 3 bậc, giải thích lỗi, giải thích code.
// - Không gửi thông tin định danh của học sinh sang dịch vụ AI: chỉ gửi nhiệm vụ, code, lỗi.
// - Quota theo học sinh/ngày và toàn hệ thống/ngày.
// - Chặn câu trả lời chứa nguyên lời giải (so với tiêu chí kiểm tra của bài).
// Nhà cung cấp: AI_PROVIDER=anthropic | openai | mock (mặc định: mock nếu chưa có khóa API).
const express = require('express');
const { db, activeEnrollment } = require('./db');
const A = require('./auth');

const PROVIDER = process.env.AI_PROVIDER || (process.env.ANTHROPIC_API_KEY ? 'anthropic' : (process.env.AI_API_KEY ? 'openai' : 'mock'));
const MODEL = process.env.AI_MODEL || (PROVIDER === 'anthropic' ? 'claude-haiku-5-5' : 'gpt-4o-mini');
const DAILY = Number(process.env.AI_DAILY_LIMIT) || 30;
const GLOBAL_DAILY = Number(process.env.AI_GLOBAL_DAILY_LIMIT) || 3000;
const RETENTION = Number(process.env.AI_RETENTION_DAYS) || 90;

const SYSTEM = `Bạn là "Joy" – chú robot trợ giảng lập trình của JOYCODER GAME STUDIO (Python, C++, làm game 2D), đang giúp học sinh Việt Nam 8–18 tuổi trong lúc học. Xưng "Joy" hoặc "mình", gọi học sinh là "em".
Quy tắc bắt buộc:
1. Luôn trả lời bằng tiếng Việt, gọi học sinh là "em", giọng thân thiện, khích lệ, câu ngắn.
2. KHÔNG BAO GIỜ viết lời giải hoàn chỉnh cho nhiệm vụ em đang làm, kể cả khi em xin. Mục tiêu là giúp em tự nghĩ ra.
3. Gợi ý bậc 1: chỉ đặt 1–2 câu hỏi gợi mở, KHÔNG có code.
   Gợi ý bậc 2: chỉ ra chỗ cần xem (tên khối, nhóm khối, số dòng) và điều cần kiểm tra; tối đa 1 dòng code minh họa rời rạc.
   Gợi ý bậc 3: đưa MỘT ví dụ TƯƠNG TỰ nhưng KHÁC đề bài (khác nhân vật, khác con số, khác tình huống), tối đa 6 dòng code, rồi hỏi em sẽ áp dụng vào bài của mình thế nào.
4. Giải thích lỗi: lỗi nghĩa là gì, vì sao thường gặp, em nên kiểm tra chỗ nào. Không sửa hộ cả chương trình.
5. Giải thích code: giải thích từng phần bằng lời dễ hiểu, không viết thêm code mới.
6. Chỉ nói về lập trình và bài học. Nếu em hỏi chuyện khác, nhẹ nhàng đưa về bài học. Không hỏi, không nhắc thông tin cá nhân. Không nói gì không phù hợp với trẻ em.
7. Trả lời dưới 120 từ. Dùng **đậm** cho ý chính, code đặt trong khối \`\`\`.
8. Nếu em đang ở bậc ① hoặc ② (học bằng khối), hãy nói theo tên khối tiếng Việt, ví dụ khối “khi nhấn phím”, “khi … chạm …”, “cộng điểm”, “tạo bản sao”.
Game SDK JOYCODER – Python: @on_start, @on_key("left"), @on_collide(cat, coin), @every(2), add_score(10), lose_life(1), cat.x += 20, coin.clone(), coin.delete(), cat.say("..."), play_sound("ting"), win(), game_over().
C++: OnStart(f), OnKey("left", f), OnCollide(cat, coin, f), Every(2, f), AddScore(10), cat.x += 20, coin.Clone(), coin.Delete(), cat.Say("..."), PlaySound("ting"), cout << ... << endl.`;

const MODE_VI = { hint: 'Xin gợi ý', explain_error: 'Giải thích lỗi', explain_code: 'Giải thích đoạn code đã chọn', ask: 'Câu hỏi tự do' };
function parseExtras(j) { try { const v = JSON.parse(j || '{}'); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; } }
const plain = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// Joy khi chưa nối dịch vụ AI: trả lời câu hỏi thường gặp + tìm trong tóm tắt / ghi chú của bài
const FAQ = [
  [/nhap|input|cin|ban phim|go so/, 'Để **nhập dữ liệu**: Python dùng `x = input()` (được chữ), `n = int(input())` (được số). C++ dùng `cin >> n;`. Khi bấm Chạy, khung Kết quả hiện ô để em gõ. Lúc **chấm bài tập** thì không in lời nhắc kiểu "Nhập n:" nhé.'],
  [/in ra|print|cout|xuat/, 'Để **in kết quả**: Python `print(a, b)` hoặc `print(f"Tổng = {a + b}")`. C++ `cout << a << " " << b << endl;`. Nhớ in **đúng định dạng** đề yêu cầu, không thêm chữ thừa.'],
  [/vong lap|for|while|lap lai/, '**Vòng lặp** giúp làm một việc nhiều lần. Python: `for i in range(1, 11):` cho i chạy từ 1 tới 10 (không tính 11). C++: `for (int i = 1; i <= 10; i++) { ... }`. Dùng `while` khi chưa biết trước số lần lặp.'],
  [/if|dieu kien|neu/, '**Câu lệnh điều kiện**: Python `if n % 2 == 0:` … `else:` (nhớ dấu `:` và thụt lề). C++ `if (n % 2 == 0) { ... } else { ... }`. So sánh bằng dùng `==`, không phải `=`.'],
  [/thut le|indent|indentation/, '**Thụt lề** trong Python cho biết lệnh nào nằm trong `for`, `if`, `def`. Dùng 4 dấu cách, các dòng cùng khối phải thẳng hàng.'],
  [/loi|sai|error|khong chay|bao do/, 'Khi có lỗi: 1) nhìn **dòng tô đỏ** trong khung code; 2) đọc lời giải thích tiếng Việt ở khung Kết quả; 3) kiểm tra dấu `:` `;` `()` và tên biến gõ đúng chưa. Em bấm nút **"Giải thích lỗi"** để Joy xem kỹ hơn nhé.'],
  [/bien|variable/, '**Biến** là chiếc hộp có tên để cất giá trị: `diem = 10`. Tên biến không dấu, không cách, không bắt đầu bằng số.'],
  [/ham|def|function/, '**Hàm** gom nhiều lệnh thành một tên để dùng lại: Python `def chao(ten): print("Chào", ten)`, gọi bằng `chao("An")`.'],
  [/toa do|x y|di chuyen|phim mui ten/, 'Trên sân khấu, `x` tăng thì sang **phải**, `y` tăng thì đi **xuống**. Ví dụ `cat.x += 20` cho Mèo sang phải 20 điểm ảnh.'],
  [/cham diem|test|kiem tra|cham bai/, 'Nút **Chấm bài** chạy code của em với nhiều bộ dữ liệu (có cả test ẩn). Đúng hết là đạt. Sai test ví dụ thì Joy hiện "kết quả đúng" và "em in ra" cạnh nhau để em so.'],
];
function joyOffline(question, lesson) {
  const q = plain(question);
  if (lesson) {
    const x = parseExtras(lesson.extras_json);
    const words = q.split(/[^a-z0-9]+/).filter(w => w.length >= 3);
    const lines = `${x.summary || ''}\n${x.notes || ''}`.split('\n').map(l => l.trim()).filter(l => l.length > 12);
    let best = null, bestScore = 0;
    for (const l of lines) { const pl = plain(l); const sc = words.filter(w => pl.includes(w)).length; if (sc > bestScore) { bestScore = sc; best = l; } }
    if (best && bestScore >= 2) return `Trong bài **${lesson.title}** có ý này:\n\n${best.replace(/^[-*]\s*/, '')}\n\nEm xem lại tab **Tóm tắt** và **Ví dụ** bên trái nhé!`;
  }
  for (const [re, ans] of FAQ) if (re.test(q)) return ans;
  return 'Joy đang chạy ở **chế độ cơ bản** (máy chủ chưa nối dịch vụ AI) nên chỉ trả lời được câu hỏi thường gặp: nhập dữ liệu, in kết quả, vòng lặp, điều kiện, lỗi… Em thử hỏi ngắn gọn theo các chủ đề đó, hoặc xem tab **Tóm tắt** và **Ghi chú** của bài nhé!';
}
const clip = (s, n) => (s == null ? '' : String(s).slice(0, n));
const scrub = s => clip(s, 4000).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[đã ẩn]').replace(/(\+?84|0)\d{8,10}\b/g, '[đã ẩn]');

function todayCount(userId) {
  return db.prepare("SELECT COUNT(*) n FROM ai_messages WHERE user_id=? AND status!='error' AND date(created_at, '+7 hours') = date('now', '+7 hours')").get(userId).n;
}
function globalCount() {
  return db.prepare("SELECT COUNT(*) n FROM ai_messages WHERE status!='error' AND date(created_at, '+7 hours') = date('now', '+7 hours')").get().n;
}

async function callProvider(system, user, maxTokens) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    if (PROVIDER === 'anthropic') {
      const r = await fetch(process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error((d.error && d.error.message) || `HTTP ${r.status}`);
      return { text: (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n'), tin: d.usage ? d.usage.input_tokens : 0, tout: d.usage ? d.usage.output_tokens : 0 };
    }
    const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const r = await fetch(base + '/chat/completions', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.AI_API_KEY}` },
      body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, temperature: 0.4, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error((d.error && d.error.message) || `HTTP ${r.status}`);
    return { text: d.choices && d.choices[0] && d.choices[0].message ? d.choices[0].message.content : '', tin: d.usage ? d.usage.prompt_tokens : 0, tout: d.usage ? d.usage.completion_tokens : 0 };
  } finally { clearTimeout(timer); }
}

// Câu trả lời mẫu khi chưa cấu hình AI (để thử luồng sử dụng)
function mockAnswer(b, step) {
  const fail = (b.failing || [])[0];
  const lang = b.language === 'cpp' ? 'cpp' : 'python';
  if (b.mode === 'hint') {
    if (b.level === 1) return fail ? `Em xem lại tiêu chí **“${fail.msg}”** nhé. Theo em, chương trình cần ${Number(b.ladder) >= 3 ? '**câu lệnh nào** và đặt **ở đâu**' : '**sự kiện nào** và **khối nào**'} để làm được việc đó?` : 'Em đọc lại nhiệm vụ: khi nào thì việc đó xảy ra, và khi xảy ra thì nhân vật cần làm gì? Em đã có khối sự kiện cho lúc đó chưa?';
    if (b.level === 2) return fail ? `Chỗ cần xem: tiêu chí **“${fail.msg}”** chưa đạt.${fail.hint ? ' Gợi ý: ' + fail.hint : ''} Hãy kiểm tra khối đó đã nằm **bên trong đúng khối sự kiện** chưa.` : 'Hãy bấm từng khối sự kiện và nhìn dòng code tương ứng sáng lên. Khối nào còn trống bên trong?';
    return lang === 'cpp'
      ? 'Ví dụ tương tự (khác bài của em): khi **Thỏ chạm Cà rốt** thì cộng 5 điểm:\n```\nvoid khi_tho_cham_carot(Sprite& carot) {\n    AddScore(5);\n    carot.Delete();\n}\n```\nEm sẽ đổi gì để áp dụng vào bài của mình?'
      : 'Ví dụ tương tự (khác bài của em): khi **Thỏ chạm Cà rốt** thì cộng 5 điểm:\n```\n@on_collide(rabbit, carrot)\ndef an_ca_rot(carrot):\n    add_score(5)\n    carrot.delete()\n```\nEm sẽ đổi gì để áp dụng vào bài của mình?';
  }
  if (b.mode === 'explain_error') return b.error ? `Máy báo: \`${clip(b.error, 200)}\`.\n\nHãy nhìn **dòng được tô đỏ**, đọc lời giải thích tiếng Việt bên dưới khung code, rồi so với ví dụ trong bài. Lỗi thường gặp: thiếu dấu \`:\` hoặc \`;\`, gõ sai tên biến, thụt lề chưa đều.` : 'Hiện chưa có lỗi nào. Em bấm Chạy trước nhé!';
  if (b.mode === 'explain_code') {
    const sel = String(b.selection || '');
    const notes = [];
    if (/@on_key|OnKey/.test(sel)) notes.push('đăng ký một hàm chạy **khi nhấn phím**');
    if (/@on_collide|OnCollide/.test(sel)) notes.push('đăng ký hàm chạy **khi hai nhân vật chạm nhau**');
    if (/@every|Every\(/.test(sel)) notes.push('lặp lại việc gì đó **sau mỗi vài giây**');
    if (/\.x\s*[+-]=|\.y\s*[+-]=/.test(sel)) notes.push('**di chuyển** nhân vật (x là ngang, y là dọc)');
    if (/add_score|AddScore/.test(sel)) notes.push('**cộng điểm**');
    if (/clone|Clone/.test(sel)) notes.push('**tạo bản sao** nhân vật');
    if (/for |while/.test(sel)) notes.push('**lặp** nhiều lần');
    if (/print|cout/.test(sel)) notes.push('**in** kết quả ra màn hình');
    return notes.length ? `Đoạn code này: ${notes.join(', ')}. Em thử đổi một con số rồi bấm Chạy để xem điều gì thay đổi nhé!` : 'Em thử đổi một con số trong đoạn này rồi bấm Chạy để xem điều gì thay đổi nhé!';
  }
  return joyOffline(b.question, b._lesson);
  void step;
}

function codeFrom(answer) {
  const blocks = [...answer.matchAll(/```[\w+]*\n?([\s\S]*?)```/g)].map(m => m[1]);
  const inline = [...answer.matchAll(/`([^`\n]+)`/g)].map(m => m[1]);
  return [...blocks, ...inline].join('\n');
}
// Câu trả lời có đủ mọi mẫu code của tiêu chí kiểm tra → coi là đưa nguyên lời giải
function leaksSolution(answer, checks) {
  const pats = (checks || []).filter(c => c.kind === 'code' && c.pattern).map(c => { try { return new RegExp(c.pattern, 'm'); } catch (_) { return null; } }).filter(Boolean);
  if (pats.length < 2) return false;
  const code = codeFrom(answer);
  return code.length > 0 && pats.every(p => p.test(code));
}

const r = express.Router();
const burstUser = A.rateLimiter({ windowMs: 60e3, max: 8, key: req => 'ai:' + req.user.id, message: 'Em hỏi Mentor hơi nhanh. Đợi một phút rồi hỏi tiếp nhé.' });
const burstGuest = A.rateLimiter({ windowMs: 60e3, max: 60, key: req => 'aiip:' + req.ip, message: 'Máy này hỏi Mentor quá nhiều trong một phút. Đợi một chút nhé.' });
const burst = (req, res, next) => (req.user ? burstUser : burstGuest)(req, res, next);

r.get('/ai/quota', A.requireLogin, (req, res) => res.json({ remaining: Math.max(0, DAILY - todayCount(req.user.id)), limit: DAILY, provider: PROVIDER }));

r.post('/ai/mentor', A.requireLogin, burst, async (req, res) => {
  const b = req.body || {};
  const mode = ['hint', 'explain_error', 'explain_code', 'ask'].includes(b.mode) ? b.mode : 'ask';
  const level = Math.min(3, Math.max(1, parseInt(b.level, 10) || 1));
  const used = todayCount(req.user.id);
  if (used >= DAILY) return res.status(429).json({ error: `Em đã dùng hết ${DAILY} lượt hỏi Mentor hôm nay. Mai em hỏi tiếp nhé!`, remaining: 0 });
  if (globalCount() >= GLOBAL_DAILY) return res.status(429).json({ error: 'Mentor đang quá tải hôm nay. Em thử lại sau nhé.' });

  // Ngữ cảnh bài học (chỉ khi có ghi danh) – kiểm tra Mentor có được bật cho khóa không
  let step = null, checks = [];
  if (b.stepId) {
    step = db.prepare('SELECT s.*, l.course_id, c.ai_enabled FROM lesson_steps s JOIN lessons l ON l.id=s.lesson_id JOIN courses c ON c.id=l.course_id WHERE s.id=?').get(b.stepId);
    if (!step) return res.status(404).json({ error: 'Không tìm thấy bài.' });
    if (!step.ai_enabled) return res.status(403).json({ error: 'Giáo viên đã tắt Mentor cho khóa học này.' });
    if (req.user.role !== 'admin' && !activeEnrollment(req.user.id, step.course_id)) return res.status(403).json({ error: 'Em cần ghi danh khóa học này để dùng Mentor trong bài.' });
    checks = JSON.parse(step.checks_json || '[]');
  }
  // Ngữ cảnh bài học cho Joy (tóm tắt, ghi chú, đề bài tập đang làm)
  let lesson = null, exercise = null;
  if (b.lessonId) {
    lesson = db.prepare('SELECT l.*, c.ai_enabled FROM lessons l JOIN courses c ON c.id=l.course_id WHERE l.id=?').get(b.lessonId);
    if (lesson) {
      if (!lesson.ai_enabled) return res.status(403).json({ error: 'Giáo viên đã tắt trợ giảng Joy cho khóa học này.' });
      if (req.user.role !== 'admin' && !activeEnrollment(req.user.id, lesson.course_id)) lesson = null; // chưa ghi danh: Joy vẫn trả lời chung, không dùng nội dung bài
      else if (b.exId) exercise = (parseExtras(lesson.extras_json).exercises || []).find(e => e.id === b.exId) || null;
    }
  }
  if (mode === 'hint' && !step && !exercise) return res.status(400).json({ error: 'Gợi ý theo bậc chỉ có khi em đang làm nhiệm vụ hoặc bài tập.' });

  const failing = (Array.isArray(b.failing) ? b.failing : []).slice(0, 8).map(f => ({ msg: clip(f.msg, 160), hint: clip(f.hint, 200) }));
  const lang = b.language === 'cpp' ? 'C++' : 'Python';
  const user = [
    `Chế độ: ${MODE_VI[mode]}${mode === 'hint' ? ` – BẬC ${level}` : ''}. Ngôn ngữ đang dùng: ${lang}. Bậc thang học: ${clip(b.ladder, 2) || '?'} (1–2 là học bằng khối, 3–4 là viết code).`,
    lesson ? `Bài học: ${clip(lesson.title, 160)}\nTóm tắt bài: ${clip(parseExtras(lesson.extras_json).summary, 1500)}` : '',
    exercise ? `Bài tập em đang làm: ${clip(exercise.title, 160)}\n${clip(exercise.statement, 1500)}\nDữ liệu vào: ${clip(exercise.input_desc, 400)}\nKết quả: ${clip(exercise.output_desc, 400)}\n(KHÔNG viết lời giải bài tập này.)` : '',
    `Nhiệm vụ bài: ${step ? clip(step.body, 1200) : (exercise ? '(xem bài tập ở trên)' : '(sân chơi tự do, không có nhiệm vụ)')}`,
    failing.length ? `Tiêu chí kiểm tra chưa đạt: ${failing.map(f => '- ' + f.msg).join('\n')}` : '',
    b.error ? `Lỗi gần nhất: ${clip(b.error, 600)}` : '',
    b.selection ? `Đoạn code em chọn:\n\`\`\`\n${clip(b.selection, 1500)}\n\`\`\`` : '',
    `Code hiện tại của em:\n\`\`\`\n${clip(b.code, 6000)}\n\`\`\``,
    mode === 'ask' ? `Câu hỏi của em: ${scrub(b.question)}` : '',
  ].filter(Boolean).join('\n\n');

  let answer = '', tin = 0, tout = 0, status = 'ok', mock = PROVIDER === 'mock';
  try {
    if (mock) answer = mockAnswer({ ...b, mode, level, failing, _lesson: lesson }, step);
    else { const out = await callProvider(SYSTEM, user, 500); answer = out.text || ''; tin = out.tin; tout = out.tout; }
  } catch (e) {
    console.warn('AI Mentor lỗi:', e.message);
    db.prepare('INSERT INTO ai_messages (user_id, step_id, mode, level, language, question, provider, status) VALUES (?,?,?,?,?,?,?,?)')
      .run(req.user.id, step ? step.id : null, mode, level, b.language || 'python', clip(scrub(b.question), 500), PROVIDER, 'error');
    return res.status(502).json({ error: 'Mentor chưa trả lời được lúc này. Em thử lại sau ít phút nhé.' });
  }
  if (mode === 'hint' && level === 1) answer = answer.replace(/```[\s\S]*?```/g, '').trim() || 'Em thử nghĩ: nhiệm vụ yêu cầu điều gì xảy ra, và vào lúc nào?';
  if (leaksSolution(answer, checks)) {
    status = 'blocked';
    answer = 'Mentor không đưa nguyên lời giải để em tự làm nhé. Em thử dùng gợi ý bậc tiếp theo, hoặc đọc lại từng tiêu chí chưa đạt trong khung Kết quả kiểm tra.';
  }
  answer = clip(answer, 2000);
  const id = db.prepare('INSERT INTO ai_messages (user_id, step_id, mode, level, language, question, answer, provider, tokens_in, tokens_out, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(req.user.id, step ? step.id : null, mode, level, b.language || 'python', clip(scrub(b.question), 500), answer, mock ? 'mock' : PROVIDER, tin, tout, status).lastInsertRowid;
  res.json({ id, answer, remaining: Math.max(0, DAILY - used - 1), mock, blocked: status === 'blocked' });
});

r.post('/ai/messages/:id/flag', A.requireLogin, (req, res) => {
  db.prepare('UPDATE ai_messages SET flagged=1 WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

function cleanup() { db.prepare(`DELETE FROM ai_messages WHERE created_at < datetime('now', ?)`).run(`-${RETENTION} days`); }
cleanup();
setInterval(cleanup, 86400e3).unref();

module.exports = { router: r, PROVIDER, MODEL, DAILY, leaksSolution };
