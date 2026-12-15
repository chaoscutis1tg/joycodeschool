'use strict';
require('./env');
// Tạo dữ liệu ban đầu: tài khoản quản trị, khóa học mẫu, một học sinh demo và một lô mã kích hoạt.
// Chạy:  npm run seed      (chạy lại an toàn: không tạo trùng)
// Đặt mật khẩu quản trị:  ADMIN_PASSWORD=matkhau npm run seed
const crypto = require('crypto');
const { db, toDbDate } = require('./db');
const A = require('./auth');
const T = require('../public/js/studio/templates.js');

function log(...a) { console.log(...a); }

// ---------- Quản trị viên ----------
let admin = db.prepare("SELECT * FROM users WHERE username='admin'").get();
if (!admin) {
  const pw = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
  const id = db.prepare("INSERT INTO users (username, password_hash, role, display_name) VALUES ('admin', ?, 'admin', 'Quản trị')").run(A.hashPassword(pw)).lastInsertRowid;
  admin = { id };
  log('✔ Tạo tài khoản quản trị: admin /', pw, ' ← hãy ghi lại và đổi sau khi đăng nhập');
} else log('• Tài khoản admin đã có, giữ nguyên.');

// ---------- Khóa học mẫu ----------
const SLUG = 'lap-trinh-game-python-khoi-dong';
let course = db.prepare('SELECT * FROM courses WHERE slug=?').get(SLUG);
if (!course) {
  const cid = db.prepare(`INSERT INTO courses (slug, title, summary, description, cover_emoji, intro_video_id, age_min, age_max, language, level, is_free, access_days, sequential, status, sort)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    SLUG, 'Lập trình game với Python – Khởi động',
    'Kéo khối tiếng Việt, đọc code Python và tự làm game Nhặt xu trong 4 bài.',
    'Khóa khởi động dành cho học sinh 9–13 tuổi. Mỗi bài có video ngắn, mốc thực hành và nhiệm vụ tự kiểm tra. Em sẽ làm game Nhặt xu bằng khối lệnh, nhìn thấy code Python tương ứng, rồi viết chương trình Python thuần đầu tiên.\n\n- Sự kiện bàn phím, di chuyển nhân vật\n- Va chạm, tính điểm, âm thanh\n- Hẹn giờ và bản sao\n- Vòng lặp for và lệnh print trong Python',
    '🐱', 'jNQXAC9IVRw', 9, 13, 'Khối + Python + C++', 'Cơ bản', 0, 180, 1, 'published', 1).lastInsertRowid;
  course = { id: cid };
  const m1 = db.prepare('INSERT INTO course_modules (course_id, title, sort) VALUES (?,?,1)').run(cid, 'Chương 1: Làm quen Joy Studio').lastInsertRowid;
  const m2 = db.prepare('INSERT INTO course_modules (course_id, title, sort) VALUES (?,?,2)').run(cid, 'Chương 2: Game Nhặt xu').lastInsertRowid;
  const m3 = db.prepare('INSERT INTO course_modules (course_id, title, sort) VALUES (?,?,3)').run(cid, 'Chương 3: Bước sang Python thuần').lastInsertRowid;
  const addLesson = (mod, title, minutes, level, starter, sort) => db.prepare('INSERT INTO lessons (course_id, module_id, title, minutes, level, starter_json, sort) VALUES (?,?,?,?,?,?,?)')
    .run(cid, mod, title, minutes, level, JSON.stringify(starter), sort).lastInsertRowid;
  const addStep = (lesson, type, title, body, extra = {}, sort) => db.prepare('INSERT INTO lesson_steps (lesson_id, type, title, body, video_id, checkpoints_json, checks_json, is_required, sort) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(lesson, type, title, body, extra.video_id || '', JSON.stringify(extra.checkpoints || []), JSON.stringify(extra.checks || []), extra.required === false ? 0 : 1, sort);

  // VIDEO MẪU: dùng một video YouTube công khai để thử tính năng mốc. Hãy thay bằng video bài giảng của trung tâm trong trang Quản trị.
  const VID = 'jNQXAC9IVRw';

  const l1 = addLesson(m1, 'Cho Mèo chạy bằng phím mũi tên', 15, 2, T.COURSE_STARTERS.l1, 1);
  addStep(l1, 'video', 'Xem: sự kiện bàn phím', 'Video mẫu – quản trị viên thay bằng video bài giảng của trung tâm.', {
    video_id: VID, checkpoints: [{ t: 6, task: 'Mở mặt Code: thêm khối “khi nhấn phím → phải” để Mèo dịch x thêm 20.' }, { t: 14, task: 'Thêm phím ↑ và ↓ để Mèo đi lên, đi xuống (dịch y).' }],
  }, 1);
  addStep(l1, 'reading', 'Ghi nhớ: tọa độ x, y', 'Sân khấu rộng **480** điểm ảnh và cao **360** điểm ảnh.\n\n- `x` tăng thì nhân vật sang **phải**, giảm thì sang **trái**.\n- `y` tăng thì nhân vật đi **xuống**, giảm thì đi **lên**.\n\nTrong Python, khối “Mèo dịch x thêm 20” trở thành:\n```\ncat.x += 20\n```', {}, 2);
  addStep(l1, 'code_task', 'Thử: Mèo chạy 4 hướng', 'Dùng 4 khối **khi nhấn phím** (trái, phải, lên, xuống) để Mèo chạy được 4 hướng. Bấm **Chạy**, rồi bấm vào sân khấu và thử các phím mũi tên.', {
    checks: [
      { kind: 'code', pattern: '@on_key\\("right"\\)', msg: 'Có sự kiện phím → phải', hint: 'Kéo thêm khối “khi nhấn phím”, chọn “→ phải”.', t: 6 },
      { kind: 'code', pattern: '@on_key\\("up"\\)', msg: 'Có sự kiện phím ↑ lên', hint: 'Thêm khối “khi nhấn phím ↑ lên”.', t: 14 },
      { kind: 'code', pattern: '@on_key\\("down"\\)', msg: 'Có sự kiện phím ↓ xuống', hint: 'Thêm khối “khi nhấn phím ↓ xuống”.', t: 14 },
      { kind: 'code', pattern: 'cat\\.y \\+= \\d+', msg: 'Mèo đi xuống được (y tăng)', hint: 'Đi xuống là y tăng: dùng “Mèo dịch y thêm 20”.' },
      { kind: 'code', pattern: 'cat\\.y -= \\d+', msg: 'Mèo đi lên được (y giảm)', hint: 'Đi lên là y giảm: dùng “Mèo dịch y thêm -20”.' },
    ],
  }, 3);

  const l2 = addLesson(m2, 'Nhặt xu: va chạm và tính điểm', 20, 2, T.COURSE_STARTERS.l2, 1);
  addStep(l2, 'video', 'Xem: khi Mèo chạm Xu', 'Video mẫu – thay bằng video bài giảng.', {
    video_id: VID, checkpoints: [{ t: 8, task: 'Trong khối “khi Mèo chạm Xu”, thêm “cộng điểm 10”, “xóa Xu” và “phát âm thanh ting”.' }],
  }, 1);
  addStep(l2, 'code_task', 'Thử: cộng điểm khi chạm Xu', 'Khi **Mèo chạm Xu**: cộng **10** điểm, **xóa Xu** và **phát âm thanh “ting”**.', {
    checks: [
      { kind: 'block', type: 'jc_on_collide', msg: 'Có khối “khi Mèo chạm Xu”', pattern: '@on_collide' },
      { kind: 'code', pattern: 'add_score\\(10\\)', msg: 'Cộng 10 điểm', hint: 'Tìm khối “cộng điểm” trong nhóm Trò chơi.', t: 8 },
      { kind: 'code', pattern: 'coin\\.(delete|hide)\\(\\)', msg: 'Xu biến mất sau khi nhặt', hint: 'Dùng khối “xóa Xu” hoặc “ẩn Xu”.', t: 8 },
      { kind: 'code', pattern: 'play_sound\\("ting"\\)', msg: 'Phát âm thanh “ting”', hint: 'Nhóm Âm thanh → “phát âm thanh ting”.' },
    ],
  }, 2);

  const l3 = addLesson(m2, 'Xu xuất hiện liên tục: hẹn giờ và bản sao', 20, 2, T.COURSE_STARTERS.l3, 2);
  addStep(l3, 'reading', 'Đọc: bản sao là gì?', '**Bản sao** là một nhân vật mới giống hệt nhân vật gốc. Mỗi lần khối “tạo bản sao Xu” chạy, sân khấu có thêm một đồng xu.\n\nKết hợp với khối **mỗi 2 giây**, xu sẽ xuất hiện đều đặn:\n```\n@every(2)\ndef moi_2_giay():\n    coin.clone()\n```', {}, 1);
  addStep(l3, 'code_task', 'Thử: cứ 2 giây có một đồng xu mới', 'Dùng khối **mỗi 2 giây** và **tạo bản sao Xu ở vị trí ngẫu nhiên**. Thử thách thêm: thắng khi đủ 100 điểm.', {
    checks: [
      { kind: 'block', type: 'jc_every', msg: 'Có khối hẹn giờ “mỗi … giây”', pattern: '@every' },
      { kind: 'code', pattern: 'coin\\.clone\\(', msg: 'Tạo bản sao Xu', hint: 'Nhóm Trò chơi → “tạo bản sao Xu ở vị trí ngẫu nhiên”.' },
    ],
  }, 2);

  const l4 = addLesson(m3, 'Python thuần: in bảng nhân 2', 20, 4, T.COURSE_STARTERS.l4, 1);
  addStep(l4, 'reading', 'Đọc: vòng lặp for và print', 'Lệnh `for i in range(1, 11):` lặp với `i` lần lượt bằng 1, 2, …, 10.\n\nĐể in một dòng có cả chữ và số, dùng dấu phẩy:\n```\nprint(2, "x", i, "=", 2 * i)\n```\nhoặc dùng f-string: `print(f"2 x {i} = {2 * i}")`', {}, 1);
  addStep(l4, 'code_task', 'Thử: in bảng nhân 2', 'Sửa chương trình để in 10 dòng từ `2 x 1 = 2` đến `2 x 10 = 20`. Bấm **Chạy** để xem kết quả ở khung Kết quả, rồi bấm **Kiểm tra**.', {
    checks: [
      { kind: 'code', pattern: 'for\\s+\\w+\\s+in\\s+range', msg: 'Dùng vòng lặp for', hint: 'Giữ dòng “for i in range(1, 11):”.' },
      { kind: 'output', expected: Array.from({ length: 10 }, (_, i) => `2 x ${i + 1} = ${2 * (i + 1)}`).join('\n'), msg: 'In đúng 10 dòng của bảng nhân 2', hint: 'Mỗi dòng có dạng “2 x 3 = 6”. Thử print(f"2 x {i} = {2 * i}").' },
    ],
  }, 2);
  const l5 = addLesson(m3, 'C++ thuần: in bảng nhân 3', 20, 4, T.COURSE_STARTERS.l5, 2);
  addStep(l5, 'reading', 'Đọc: cout trong C++', 'Trong C++, lệnh in là `cout`. Các phần nối với nhau bằng `<<`, xuống dòng bằng `endl`:\n```\ncout << 3 << " x " << i << " = " << 3 * i << endl;\n```\nChương trình C++ được **biên dịch trên máy chủ** rồi chạy ngay trên trình duyệt.', {}, 1);
  addStep(l5, 'code_task', 'Thử: in bảng nhân 3 bằng C++', 'Sửa chương trình để in 10 dòng từ `3 x 1 = 3` đến `3 x 10 = 30`. Bấm **Chạy**, rồi bấm **Kiểm tra**.', {
    checks: [
      { kind: 'code', pattern: 'cout', msg: 'Dùng cout để in', hint: 'Viết cout << ... << endl; bên trong vòng for.' },
      { kind: 'output', expected: Array.from({ length: 10 }, (_, i) => `3 x ${i + 1} = ${3 * (i + 1)}`).join('\n'), msg: 'In đúng 10 dòng của bảng nhân 3', hint: 'Mỗi dòng có dạng “3 x 4 = 12”. Nhớ có dấu cách quanh x và =.' },
    ],
  }, 2);
  log('✔ Tạo khóa học mẫu:', SLUG);

  // Khóa thứ hai (miễn phí) để thử tự đăng ký
  const c2 = db.prepare(`INSERT INTO courses (slug, title, summary, description, cover_emoji, age_min, age_max, language, level, is_free, access_days, sequential, status, sort)
    VALUES ('lam-quen-khoi-lenh','Làm quen khối lệnh (miễn phí)','Khóa ngắn miễn phí: kéo thả khối, cho nhân vật nói và di chuyển.','Khóa miễn phí giúp em làm quen Joy Studio trước khi học khóa chính.','🧩',8,11,'Khối lệnh','Nhập môn',1,365,0,'published',2)`).run().lastInsertRowid;
  const c2m = db.prepare('INSERT INTO course_modules (course_id, title, sort) VALUES (?,?,1)').run(c2, 'Bài nhập môn').lastInsertRowid;
  const c2l = db.prepare('INSERT INTO lessons (course_id, module_id, title, minutes, level, starter_json, sort) VALUES (?,?,?,?,?,?,1)')
    .run(c2, c2m, 'Mèo chào em', 10, 1, JSON.stringify(T.TEMPLATES[3].project)).lastInsertRowid;
  db.prepare("INSERT INTO lesson_steps (lesson_id, type, title, body, checks_json, sort) VALUES (?,?,?,?,?,1)").run(c2l, 'code_task', 'Thử: Mèo nói tên em',
    'Sửa khối **Mèo nói** để Mèo nói “Xin chào, tớ là …” kèm tên của em, rồi bấm **Chạy**.',
    JSON.stringify([{ kind: 'code', pattern: 'cat\\.say\\("(?!Xin chào!")', msg: 'Mèo nói một câu mới', hint: 'Bấm vào ô chữ trong khối “Mèo nói” và gõ câu mới.' }]));
  log('✔ Tạo khóa miễn phí: lam-quen-khoi-lenh');
}

// ---------- Học sinh demo ----------
if (!db.prepare("SELECT 1 FROM users WHERE username='hocsinh1'").get()) {
  const id = db.prepare("INSERT INTO users (username, password_hash, role, display_name) VALUES ('hocsinh1', ?, 'student', 'An')").run(A.hashPassword('joycoder')).lastInsertRowid;
  db.prepare("INSERT INTO student_profiles (user_id, full_name, birth_year, school_grade, guardian_name, guardian_contact, consent_account, consent_at) VALUES (?,?,?,?,?,?,1,?)")
    .run(id, 'Nguyễn Văn An', 2015, 'Lớp 5', 'Nguyễn Văn Bình', '09xx xxx xxx', toDbDate(new Date()));
  log('✔ Tạo học sinh demo: hocsinh1 / joycoder (chưa ghi danh khóa nào)');
}

// ---------- Mã kích hoạt demo ----------
if (!db.prepare("SELECT 1 FROM enrollment_codes WHERE batch_label='DEMO'").get()) {
  const codes = [];
  for (let i = 0; i < 3; i++) {
    const c = A.newActivationCode();
    db.prepare('INSERT INTO enrollment_codes (code_hash, code_hint, code_plain, course_ids, batch_label, max_uses, created_by) VALUES (?,?,?,?,?,?,?)')
      .run(A.hashCode(c), c.slice(-4), c, JSON.stringify([course.id]), 'DEMO', 1, admin.id);
    codes.push(c);
  }
  log('✔ 3 mã kích hoạt demo cho khóa mẫu (mỗi mã dùng 1 lần):', codes.join('  '));
}
// ---------- Lôi Đài mẫu (đang diễn ra 30 ngày) ----------
if (!db.prepare('SELECT 1 FROM arenas').get()) {
  const now = Date.now();
  const aid = db.prepare("INSERT INTO arenas (slug, title, description, starts_at, ends_at, status, created_by) VALUES (?,?,?,?,?,'published',?)")
    .run('khoi-dong', 'Lôi Đài Khởi Động', 'Lôi Đài đầu tiên cho mọi học sinh JOYCODER: 4 bài từ dễ đến khó. Nộp bằng Python hoặc C++. Máy chấm tự động, có điểm ngay.\n\nMẹo: khi nộp bài, KHÔNG in lời nhắc như "Nhập n:" – chỉ in đúng kết quả đề yêu cầu.',
      toDbDate(new Date(now - 3600e3)), toDbDate(new Date(now + 30 * 86400e3)), admin.id).lastInsertRowid;
  const ins = db.prepare('INSERT INTO arena_problems (arena_id, sort, title, statement, input_desc, output_desc, points, time_limit_ms, langs, samples_json, tests_json) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  const T = arr => JSON.stringify(arr.map(([input, output]) => ({ input, output })));
  const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  ins.run(aid, 1, 'Tổng hai số', 'Mèo có **a** con cá, Chó cho Mèo thêm **b** con cá. Hỏi Mèo có tất cả bao nhiêu con cá?', 'Một dòng gồm hai số nguyên a và b (0 ≤ a, b ≤ 10^9), cách nhau một dấu cách.', 'In ra a + b.', 100, 1000, 'python,cpp',
    T([['3 5', '8'], ['0 0', '0']]), T([['1 1', '2'], ['1000000000 1000000000', '2000000000'], ['123 877', '1000'], ['7 0', '7']]));
  ins.run(aid, 2, 'Chẵn hay lẻ', 'Cho số nguyên **n**. Hãy cho biết n là số chẵn hay số lẻ.', 'Một số nguyên n (−10^9 ≤ n ≤ 10^9).', 'In ra `CHAN` nếu n chẵn, `LE` nếu n lẻ.', 100, 1000, 'python,cpp',
    T([['4', 'CHAN'], ['7', 'LE']]), T([['0', 'CHAN'], ['-3', 'LE'], ['1000000000', 'CHAN'], ['999999999', 'LE'], ['-8', 'CHAN']]));
  ins.run(aid, 3, 'Bảng cửu chương', 'Cho số **n**. In bảng nhân n từ 1 đến 10, mỗi dòng có dạng `n x i = kết quả`.', 'Một số nguyên n (1 ≤ n ≤ 100).', 'Gồm 10 dòng, dòng thứ i là `n x i = n*i`.', 100, 1000, 'python,cpp',
    T([['2', ten.map(i => `2 x ${i} = ${2 * i}`).join('\n')]]), T([3, 9, 57, 100].map(n => [String(n), ten.map(i => `${n} x ${i} = ${n * i}`).join('\n')])));
  const primes = n => { const s = new Uint8Array(n + 1); let c = 0; for (let i = 2; i <= n; i++) if (!s[i]) { c++; for (let j = i * i; j <= n; j += i) s[j] = 1; } return c; };
  ins.run(aid, 4, 'Đếm số nguyên tố', 'Đếm xem có bao nhiêu số nguyên tố không vượt quá **n**.\n\nSố nguyên tố là số lớn hơn 1 chỉ chia hết cho 1 và chính nó (2, 3, 5, 7, 11…).\n\nGợi ý: với n lớn, cách thử chia từng số sẽ chậm. Hãy tìm hiểu **sàng Eratosthenes**.', 'Một số nguyên n (1 ≤ n ≤ 10^6).', 'In ra số lượng số nguyên tố ≤ n.', 200, 2000, 'python,cpp',
    T([['10', '4'], ['1', '0']]), T([2, 100, 1000, 100000, 1000000].map(n => [String(n), String(primes(n))])));
  log('✔ Tạo Lôi Đài mẫu: /loi-dai/khoi-dong (4 bài, mở 30 ngày)');
}
// ---------- Bản 3 ----------
const V3 = require('./seed-v3');
V3.upgradeLessons(log);
V3.seedArenaV3(log, admin.id);
log('Xong.');
