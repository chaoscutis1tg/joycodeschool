'use strict';
// Nâng cấp dữ liệu mẫu lên bản 3 (chạy an toàn nhiều lần, không ghi đè nội dung thầy cô đã soạn):
//  - Thêm tóm tắt, ghi chú, ví dụ, bài tập vào/ra cho các bài của khóa mẫu (chỉ khi bài chưa có).
//  - Khóa "Làm quen khối lệnh" giữ khối lệnh; khóa Python học bằng code.
//  - Lôi Đài "Tư Duy – Mùa 1": 5 bài nhiều cách giải, test chia nhóm (nhỏ / lớn / trường hợp đặc biệt).
const { db, toDbDate, audit } = require('./db');

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const io = (input, output) => ({ input: String(input), output: String(output) });
const PY = s => s.replace(/^\n/, '');
const CPP = s => s.replace(/^\n/, '');

// ---------------- Nội dung bài học ----------------
const MOVE = (x, y, s, clamp) => { for (const c of s) { if (c === 'R') x += 20; else if (c === 'L') x -= 20; else if (c === 'U') y -= 20; else if (c === 'D') y += 20; if (clamp) { x = Math.max(0, Math.min(480, x)); y = Math.max(0, Math.min(360, y)); } } return `${x} ${y}`; };
const SCORE = s => { let p = 0; for (const c of s) { if (c === 'X') p += 10; else if (c === 'B') p = Math.max(0, p - 5); } return p; };
const TOUCH = (x1, y1, s1, x2, y2, s2) => (x1 <= x2 + s2 && x2 <= x1 + s1 && y1 <= y2 + s2 && y2 <= y1 + s1 ? 'CHAM' : 'KHONG');
const TABLE = n => Array.from({ length: 10 }, (_, i) => `${n} x ${i + 1} = ${n * (i + 1)}`).join('\n');
const SUMN = n => (BigInt(n) * (BigInt(n) + 1n) / 2n).toString();
const DIGITS = s => String(s).split('').reduce((a, c) => a + Number(c), 0);

const LESSONS = {
  'Cho Mèo chạy bằng phím mũi tên': {
    task: 'Viết code để Mèo chạy được **4 hướng** bằng phím mũi tên: thêm các hàm `@on_key("right")`, `@on_key("up")`, `@on_key("down")` giống hàm `@on_key("left")` có sẵn. Bấm **Chạy**, bấm vào sân khấu rồi thử các phím.',
    extras: {
      summary: '**Sân khấu** rộng **480** và cao **360** điểm ảnh. Điểm (0, 0) ở **góc trên bên trái**.\n\n- `x` tăng → nhân vật sang **phải**; `x` giảm → sang **trái**.\n- `y` tăng → đi **xuống**; `y` giảm → đi **lên** (ngược với trục y trong toán!).\n\n**Sự kiện bàn phím**: mỗi lần em nhấn phím, hàm gắn với phím đó chạy một lần.\n```\n@on_key("right")\ndef sang_phai():\n    cat.x += 20\n```\n- Tên phím: `"left"`, `"right"`, `"up"`, `"down"`, `"space"`, hoặc một chữ cái như `"a"`.\n- `cat.x += 20` nghĩa là **x mới = x cũ + 20**.',
      notes: '- Sau `def ten_ham():` phải có dấu **hai chấm**, dòng bên dưới **thụt lề 4 dấu cách**.\n- Mỗi hàm cần một **tên khác nhau** (`sang_phai`, `sang_trai`…).\n- Đi **lên** là `cat.y -= 20`, không phải `+=`.\n- Muốn thử phím, nhớ **bấm vào sân khấu** trước để sân khấu nhận bàn phím.',
      examples: [
        { title: 'Mèo sang phải', lang: 'python', code: '@on_key("right")\ndef sang_phai():\n    cat.x += 20', explain: 'Mỗi lần nhấn →, Mèo dịch sang phải 20 điểm ảnh.' },
        { title: 'Tính tọa độ bằng biến', lang: 'python', code: 'x = 100\nx += 20   # sang phải\nx += 20   # sang phải\nx -= 20   # sang trái\nprint("x bây giờ là", x)', explain: 'Chương trình thường (không có sân khấu): thử đoán kết quả trước khi bấm Chạy.' },
      ],
      exercises: [
        { id: 'meo-di-dau', title: 'Mèo đi đâu?', statement: 'Mèo đứng ở điểm (x, y). Em nhận một dãy phím: **R** (phải), **L** (trái), **U** (lên), **D** (xuống). Mỗi phím Mèo đi **20** điểm ảnh. Hỏi cuối cùng Mèo ở đâu?',
          input_desc: 'Dòng 1: hai số nguyên x y.\nDòng 2: dãy phím (chỉ gồm R, L, U, D), dài ít nhất 1.', output_desc: 'Hai số: tọa độ x y cuối cùng, cách nhau dấu cách.',
          hint: 'Đi qua từng chữ trong dãy bằng `for c in day:` rồi dùng `if c == "R": x += 20` …',
          starter: { python: PY('\nx, y = map(int, input().split())\nday = input()\n# Viết tiếp ở đây\n\nprint(x, y)\n'), cpp: CPP('\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    int x, y;\n    string day;\n    cin >> x >> y >> day;\n    // Viết tiếp ở đây\n\n    cout << x << " " << y << endl;\n    return 0;\n}\n') },
          samples: [io('100 100\nRRU', MOVE(100, 100, 'RRU')), io('0 0\nLLD', MOVE(0, 0, 'LLD'))],
          tests: [['240 180', 'UUUURRRR'], ['10 10', 'DDDDDDDDDDLLLLL'], ['480 360', 'RDRDRD'], ['50 300', 'ULDRULDR']].map(([a, b]) => io(`${a}\n${b}`, MOVE(...a.split(' ').map(Number), b))) },
        { id: 'giu-meo', title: 'Giữ Mèo trong sân khấu', statement: 'Giống bài trước, nhưng Mèo **không được ra ngoài sân khấu**: x luôn trong [0, 480], y luôn trong [0, 360]. Nếu một bước làm Mèo ra ngoài thì Mèo dừng ở mép.',
          input_desc: 'Như bài “Mèo đi đâu?”.', output_desc: 'Tọa độ x y cuối cùng.',
          hint: 'Sau mỗi bước, kiểm tra: `if x < 0: x = 0` và `if x > 480: x = 480`. Hoặc dùng `x = max(0, min(480, x))`.',
          starter: { python: PY('\nx, y = map(int, input().split())\nday = input()\n\nprint(x, y)\n'), cpp: '' },
          samples: [io('460 10\nRRUU', MOVE(460, 10, 'RRUU', true))],
          tests: [['0 0', 'LLLUUU'], ['470 350', 'RRRDDD'], ['20 20', 'LLLRRR'], ['240 180', 'UUUUUUUUUUDD'], ['100 100', 'RRRRRRRRRRRRRRRRRRRRRRRRRRRRRL']].map(([a, b]) => io(`${a}\n${b}`, MOVE(...a.split(' ').map(Number), b, true))) },
      ],
    },
  },
  'Nhặt xu: va chạm và tính điểm': {
    task: 'Viết hàm `@on_collide(cat, coin)` để khi **Mèo chạm Xu**: cộng **10** điểm (`add_score(10)`), **xóa Xu** (`coin.delete()`) và **phát âm thanh “ting”** (`play_sound("ting")`).',
    extras: {
      summary: '**Va chạm**: hai nhân vật chạm nhau khi hình của chúng **chồng lên nhau**.\n```\n@on_collide(cat, coin)\ndef nhat_xu(coin):\n    add_score(10)\n    coin.delete()\n    play_sound("ting")\n```\n- `add_score(10)`: cộng 10 điểm (điểm hiện ở góc sân khấu).\n- `coin.delete()`: xóa đồng xu vừa chạm.\n- `play_sound("ting")`: phát âm thanh.\n\nTrong toán, hai hình vuông chạm nhau khi chúng **chồng lên nhau theo cả chiều ngang và chiều dọc**.',
      notes: '- Hàm va chạm nhận **tham số** là nhân vật bị chạm (`coin`), nhờ vậy xóa đúng đồng xu đó.\n- Nếu quên `coin.delete()`, Mèo đứng yên trên xu sẽ được cộng điểm liên tục.\n- Điểm không nên âm: khi trừ điểm, kiểm tra trước.',
      examples: [
        { title: 'Nhặt xu', lang: 'python', code: '@on_collide(cat, coin)\ndef nhat_xu(coin):\n    add_score(10)\n    coin.delete()', explain: 'Chạy thử rồi điều khiển Mèo chạm đồng xu.' },
        { title: 'Đếm điểm bằng vòng lặp', lang: 'python', code: 'diem = 0\nfor c in "XXBX":\n    if c == "X":\n        diem += 10\n    else:\n        diem -= 5\nprint(diem)', explain: 'X là nhặt xu (+10), B là chạm bom (−5).' },
      ],
      exercises: [
        { id: 'tinh-diem', title: 'Tính điểm', statement: 'Trong game, mỗi lần Mèo nhặt **xu (X)** được **+10** điểm, chạm **bom (B)** bị **−5** điểm. Điểm **không bao giờ âm**: nếu bị trừ xuống dưới 0 thì điểm là 0. Lúc đầu điểm là 0.',
          input_desc: 'Một dòng gồm các chữ X và B (dài 1 đến 1000).', output_desc: 'Điểm cuối cùng.',
          hint: 'Sau mỗi lần trừ, nếu `diem < 0` thì đặt lại `diem = 0`. Thử với dãy "BX".',
          starter: { python: PY('\nday = input()\ndiem = 0\n\nprint(diem)\n'), cpp: '' },
          samples: [io('XXBX', SCORE('XXBX')), io('BX', SCORE('BX'))],
          tests: ['BBBB', 'XBBX', 'XXXXXXXXXX', 'XBXBXBXB', 'BXBBBXXX', 'X'.repeat(500) + 'B'.repeat(500)].map(s => io(s, SCORE(s))) },
        { id: 'co-cham-khong', title: 'Có chạm nhau không?', statement: 'Mèo và Xu là hai **hình vuông**. Mèo ở góc trên trái (x1, y1), cạnh s1. Xu ở (x2, y2), cạnh s2. Hai hình **chạm nhau** nếu chúng chồng lên nhau **hoặc chỉ chạm mép**. In `CHAM` nếu chạm, ngược lại in `KHONG`.',
          input_desc: 'Dòng 1: x1 y1 s1. Dòng 2: x2 y2 s2 (số nguyên, 0 ≤ … ≤ 1000, cạnh ≥ 1).', output_desc: '`CHAM` hoặc `KHONG`.',
          hint: 'Hai hình chạm khi: x1 ≤ x2 + s2 **và** x2 ≤ x1 + s1 **và** y1 ≤ y2 + s2 **và** y2 ≤ y1 + s1.',
          starter: { python: PY('\nx1, y1, s1 = map(int, input().split())\nx2, y2, s2 = map(int, input().split())\n\n'), cpp: '' },
          samples: [io('0 0 10\n5 5 10', TOUCH(0, 0, 10, 5, 5, 10)), io('0 0 10\n20 0 10', TOUCH(0, 0, 10, 20, 0, 10))],
          tests: [[0, 0, 10, 10, 0, 5], [0, 0, 10, 10, 10, 5], [0, 0, 10, 11, 0, 5], [50, 50, 5, 0, 0, 100], [100, 100, 20, 80, 121, 20], [0, 0, 1, 1, 1, 1], [300, 200, 40, 200, 300, 40]]
            .map(t => io(`${t[0]} ${t[1]} ${t[2]}\n${t[3]} ${t[4]} ${t[5]}`, TOUCH(...t))) },
      ],
    },
  },
  'Xu xuất hiện liên tục: hẹn giờ và bản sao': {
    task: 'Dùng `@every(2)` và `coin.clone(...)` để **cứ 2 giây có một đồng xu mới** ở vị trí ngẫu nhiên. Thử thách thêm: gọi `win()` khi đủ 100 điểm.',
    extras: {
      summary: '**Hẹn giờ**: `@every(2)` làm hàm chạy **mỗi 2 giây**.\n\n**Bản sao**: `coin.clone(x, y)` tạo một đồng xu mới giống hệt xu gốc tại (x, y).\n```\n@every(2)\ndef moi_2_giay():\n    coin.clone(random_x(), random_y())\n```\nSau t giây, nếu cứ k giây tạo một xu thì có **t // k** đồng xu (phép chia lấy phần nguyên).',
      notes: '- `//` là **chia lấy phần nguyên**: `7 // 2 = 3`. `%` là **chia lấy dư**: `7 % 2 = 1`.\n- Tạo bản sao quá dày (mỗi 0.1 giây) làm game chậm.\n- C++: chia hai số nguyên `7 / 2` đã ra 3.',
      examples: [
        { title: 'Cứ 2 giây một đồng xu', lang: 'python', code: '@every(2)\ndef moi_2_giay():\n    coin.clone(random_x(), random_y())', explain: 'Chạy và đợi vài giây.' },
        { title: 'Chia nguyên và chia dư', lang: 'python', code: 't = 7\nk = 2\nprint(t // k, "đồng xu")\nprint("dư", t % k, "giây")', explain: '' },
      ],
      exercises: [
        { id: 'dem-xu', title: 'Đếm xu', statement: 'Cứ **k** giây có một đồng xu mới (ở giây k, 2k, 3k, …). Hỏi sau **t** giây đã có bao nhiêu đồng xu?', input_desc: 'Hai số nguyên t k (0 ≤ t ≤ 10^9, 1 ≤ k ≤ 10^9).', output_desc: 'Số đồng xu.',
          hint: 'Không cần vòng lặp! Thử với t = 7, k = 2: xu ra ở giây 2, 4, 6 → 3 xu.', starter: { python: PY('\nt, k = map(int, input().split())\n\n'), cpp: '' },
          samples: [io('7 2', 3), io('10 5', 2)], tests: [['1 2', 0], ['0 3', 0], ['1000000000 1', 1000000000], ['999999999 1000000000', 0], ['123456789 1000', 123456]].map(([a, b]) => io(a, b)) },
        { id: 'lich-xuat-hien', title: 'Lịch xuất hiện', statement: 'Vẫn cứ **k** giây có một xu. In ra **các thời điểm** xu xuất hiện trong **t** giây đầu, trên một dòng, cách nhau dấu cách. Nếu chưa có xu nào thì in `KHONG CO`.',
          input_desc: 'Hai số nguyên t k (0 ≤ t ≤ 10000, 1 ≤ k ≤ 10000).', output_desc: 'Các thời điểm, hoặc `KHONG CO`.',
          hint: 'Dùng `range(k, t + 1, k)` để lấy k, 2k, 3k… không vượt quá t.', starter: { python: PY('\nt, k = map(int, input().split())\n\n'), cpp: '' },
          samples: [io('7 2', '2 4 6'), io('1 3', 'KHONG CO')],
          tests: [[10, 5], [6, 2], [0, 1], [9, 10], [100, 7], [10000, 1000]].map(([t, k]) => { const a = []; for (let i = k; i <= t; i += k) a.push(i); return io(`${t} ${k}`, a.length ? a.join(' ') : 'KHONG CO'); }) },
      ],
    },
  },
  'Python thuần: in bảng nhân 2': {
    extras: {
      summary: '**Vòng lặp for**: `for i in range(1, 11):` cho `i` lần lượt bằng 1, 2, …, 10 (không có 11).\n\n**In** nhiều thứ trên một dòng:\n```\nprint(2, "x", i, "=", 2 * i)\nprint(f"2 x {i} = {2 * i}")\n```\n**Nhập** một số: `n = int(input())`. Nhập nhiều số trên một dòng: `a, b = map(int, input().split())`.\n\nCùng một bài có thể có **nhiều cách giải**: tính tổng 1 + 2 + … + n bằng vòng lặp, hoặc bằng công thức **n × (n + 1) / 2** – nhanh hơn rất nhiều khi n lớn.',
      notes: '- `range(1, 11)` dừng **trước** 11.\n- `input()` trả về **chữ**; muốn tính toán phải đổi sang số bằng `int(...)`.\n- Khi chấm bài, **không in lời nhắc** kiểu `input("Nhập n: ")` vẫn được (máy chấm bỏ qua lời nhắc của input), nhưng đừng `print` thêm chữ thừa.\n- Dùng `//` thay `/` để kết quả là số nguyên.',
      examples: [
        { title: 'Bảng nhân 2', lang: 'python', code: 'for i in range(1, 11):\n    print(f"2 x {i} = {2 * i}")', explain: '' },
        { title: 'Tổng 1..n: hai cách', lang: 'python', code: 'n = 10\n# Cách 1: vòng lặp\ns = 0\nfor i in range(1, n + 1):\n    s += i\nprint(s)\n# Cách 2: công thức (Gauss)\nprint(n * (n + 1) // 2)', explain: 'Hai cách cho cùng kết quả. Với n = 1 000 000 000, cách 1 chạy rất lâu còn cách 2 ra ngay.' },
      ],
      exercises: [
        { id: 'bang-nhan-n', title: 'Bảng nhân n', statement: 'In bảng nhân **n** từ 1 đến 10.', input_desc: 'Một số nguyên n (1 ≤ n ≤ 1000).', output_desc: '10 dòng, dòng thứ i có dạng `n x i = n*i`.',
          starter: { python: PY('\nn = int(input())\n\n'), cpp: '' }, samples: [io(2, TABLE(2))], tests: [3, 7, 9, 100, 1000].map(n => io(n, TABLE(n))) },
        { id: 'tong-1-n', title: 'Tổng từ 1 đến n', statement: 'Tính **1 + 2 + … + n**. Chú ý: n có thể rất lớn (tới 1 tỷ)! Cách cộng từng số có kịp trong 2 giây không?', input_desc: 'Một số nguyên n (0 ≤ n ≤ 10^9).', output_desc: 'Tổng.',
          hint: 'Nhà toán học Gauss cộng 1 + 100, 2 + 99, … mỗi cặp đều bằng 101. Có bao nhiêu cặp?', starter: { python: PY('\nn = int(input())\n\n'), cpp: '' },
          samples: [io(10, 55), io(0, 0)], tests: [1, 100, 99999, 1000000, 1000000000].map(n => io(n, SUMN(n))) },
        { id: 'dem-chan', title: 'Đếm số chẵn', statement: 'Cho **n** số nguyên. Có bao nhiêu số **chẵn**?', input_desc: 'Dòng 1: n (1 ≤ n ≤ 50 000). Dòng 2: n số nguyên (giá trị tuyệt đối ≤ 10^9).', output_desc: 'Số lượng số chẵn.',
          hint: 'Số chẵn chia 2 dư 0: `x % 2 == 0`. Số âm như −4 cũng là số chẵn.', starter: { python: PY('\nn = int(input())\nds = list(map(int, input().split()))\n\n'), cpp: '' },
          samples: [io('5\n1 2 3 4 5', 2)], tests: (() => { const r = rng(7), out = [io('3\n-4 -3 0', 2), io('1\n7', 0)]; for (const n of [10, 1000, 50000]) { const a = Array.from({ length: n }, () => Math.floor(r() * 2e9) - 1e9); out.push(io(`${n}\n${a.join(' ')}`, a.filter(x => x % 2 === 0).length)); } return out; })() },
      ],
    },
  },
  'C++ thuần: in bảng nhân 3': {
    extras: {
      summary: 'Chương trình C++ bắt đầu ở hàm **main**:\n```\n#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    int n;\n    cin >> n;              // nhập\n    for (int i = 1; i <= 10; i++)\n        cout << n << " x " << i << " = " << n * i << endl;   // in\n    return 0;\n}\n```\n- `cin >> n;` nhập, `cout << … << endl;` in và xuống dòng.\n- Mỗi câu lệnh kết thúc bằng **dấu chấm phẩy**.\n- `int` chứa số tới khoảng **2 tỷ**; số lớn hơn dùng **`long long`** (tới khoảng 9 × 10^18).',
      notes: '- Lỗi hay gặp nhất: **quên dấu `;`**.\n- Nhân hai số `int` lớn bị **tràn số** (ra số âm lạ). Dùng `long long`.\n- Tìm số lớn nhất: đừng khởi tạo `max = 0` – nếu mọi số đều âm thì sai! Hãy lấy **số đầu tiên** làm giá trị ban đầu.',
      examples: [
        { title: 'Bảng nhân 3', lang: 'cpp', code: '#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    for (int i = 1; i <= 10; i++)\n        cout << 3 << " x " << i << " = " << 3 * i << endl;\n    return 0;\n}', explain: '' },
        { title: 'Tràn số int', lang: 'cpp', code: '#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    int a = 100000;\n    cout << a * a << endl;          // sai: tràn số\n    long long b = 100000;\n    cout << b * b << endl;          // đúng: 10000000000\n    return 0;\n}', explain: 'Chạy để thấy sự khác nhau giữa int và long long.' },
      ],
      exercises: [
        { id: 'bang-nhan-n-cpp', title: 'Bảng nhân n', statement: 'In bảng nhân **n** từ 1 đến 10.', input_desc: 'Một số nguyên n (1 ≤ n ≤ 1000).', output_desc: '10 dòng dạng `n x i = n*i`.', langs: ['cpp', 'python'],
          starter: { cpp: CPP('\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;\n    \n    return 0;\n}\n'), python: '' }, samples: [io(3, TABLE(3))], tests: [1, 5, 12, 999].map(n => io(n, TABLE(n))) },
        { id: 'so-lon-nhat', title: 'Số lớn nhất', statement: 'Cho **n** số nguyên, in ra **số lớn nhất**.', input_desc: 'Dòng 1: n (1 ≤ n ≤ 50 000). Dòng 2: n số nguyên (giá trị tuyệt đối ≤ 10^9).', output_desc: 'Số lớn nhất.', langs: ['cpp', 'python'],
          hint: 'Cẩn thận khi mọi số đều âm!', starter: { cpp: CPP('\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;\n    \n    return 0;\n}\n'), python: '' },
          samples: [io('5\n3 9 2 7 1', 9)], tests: (() => { const r = rng(11), out = [io('3\n-5 -2 -9', -2), io('1\n-1000000000', -1000000000), io('4\n0 0 0 0', 0)]; for (const n of [1000, 50000]) { const a = Array.from({ length: n }, () => Math.floor(r() * 2e9) - 1e9); out.push(io(`${n}\n${a.join(' ')}`, Math.max(...a))); } return out; })() },
        { id: 'tong-chu-so', title: 'Tổng các chữ số', statement: 'Tính **tổng các chữ số** của số nguyên dương **n**. Ví dụ n = 2026 → 2 + 0 + 2 + 6 = 10.', input_desc: 'Một số nguyên n (1 ≤ n ≤ 10^18).', output_desc: 'Tổng các chữ số.', langs: ['cpp', 'python'],
          hint: 'Lặp: lấy chữ số cuối bằng `n % 10`, bỏ chữ số cuối bằng `n / 10`. n tới 10^18 nên dùng `long long`. Cách khác: đọc n như một **chuỗi**.',
          starter: { cpp: CPP('\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    long long n;\n    cin >> n;\n    \n    return 0;\n}\n'), python: '' },
          samples: [io(2026, 10)], tests: ['7', '10', '999999999999999999', '1000000000000000000', '123456789012345678'].map(s => io(s, DIGITS(s))) },
      ],
    },
  },
  'Mèo chào em': {
    extras: {
      summary: 'Khối **Mèo nói** làm Mèo hiện một bong bóng lời thoại. Trong Python, khối đó là:\n```\ncat.say("Xin chào!")\n```\nChữ đặt trong **dấu ngoặc kép**.',
      notes: '- Khóa này học bằng **khối lệnh**: kéo khối ở bên trái, code Python tương ứng hiện bên phải.',
      examples: [{ title: 'Mèo nói', lang: 'python', code: 'print("Xin chào, tớ là Mèo!")', explain: 'Trong chương trình thường, `print` in chữ ra khung Kết quả.' }],
      exercises: [{ id: 'xin-chao', title: 'Lời chào', statement: 'Nhập **tên** của em và in ra lời chào `Xin chào, <tên>!`', input_desc: 'Một dòng là tên (có thể có dấu cách).', output_desc: 'Lời chào.', langs: ['python', 'cpp'],
        starter: { python: PY('\nten = input()\n\n'), cpp: '' }, samples: [io('An', 'Xin chào, An!')], tests: ['Bình', 'Nguyễn Thảo Vy', 'Joy'].map(n => io(n, `Xin chào, ${n}!`)) }],
    },
  },
};

// Lời nhiệm vụ cũ (viết cho khối lệnh) → lời mới (viết cho code), chỉ đổi khi thầy cô chưa sửa
const OLD_TASK = {
  'Cho Mèo chạy bằng phím mũi tên': 'Dùng 4 khối **khi nhấn phím** (trái, phải, lên, xuống) để Mèo chạy được 4 hướng.',
  'Nhặt xu: va chạm và tính điểm': 'Khi **Mèo chạm Xu**: cộng **10** điểm, **xóa Xu** và **phát âm thanh “ting”**.',
  'Xu xuất hiện liên tục: hẹn giờ và bản sao': 'Dùng khối **mỗi 2 giây** và **tạo bản sao Xu ở vị trí ngẫu nhiên**.',
};

function upgradeLessons(log) {
  let n = 0;
  for (const [title, def] of Object.entries(LESSONS)) {
    for (const l of db.prepare('SELECT * FROM lessons WHERE title=?').all(title)) {
      let cur = {}; try { cur = JSON.parse(l.extras_json || '{}'); } catch (_) { cur = {}; }
      if (!cur.summary && !(cur.exercises || []).length) {
        const ex = JSON.parse(JSON.stringify(def.extras));
        for (const e of ex.exercises || []) { e.langs = e.langs || ['python', 'cpp']; e.time_limit_ms = e.time_limit_ms || 2000; e.tests = e.tests || []; e.starter = e.starter || {}; }
        db.prepare('UPDATE lessons SET extras_json=? WHERE id=?').run(JSON.stringify(ex), l.id); n++;
      }
      if (def.task && OLD_TASK[title]) {
        for (const s of db.prepare("SELECT * FROM lesson_steps WHERE lesson_id=? AND type='code_task'").all(l.id)) {
          if (s.body.startsWith(OLD_TASK[title])) db.prepare('UPDATE lesson_steps SET body=? WHERE id=?').run(def.task, s.id);
        }
      }
    }
  }
  // khóa nhập môn kéo khối: giữ khối lệnh ở mặt Code – chỉ làm một lần khi nâng cấp (sau đó thầy cô tự đổi được)
  if (!db.prepare("SELECT 1 FROM audit_logs WHERE action='seed.v3'").get()) {
    db.prepare("UPDATE courses SET code_mode='blocks' WHERE slug='lam-quen-khoi-lenh'").run();
    audit(null, 'seed.v3', 'courses');
  }
  if (n) log(`✔ Bản 3: thêm tóm tắt, ghi chú, ví dụ, bài tập cho ${n} bài học`);
}

// ---------------- Lôi Đài Tư Duy – Mùa 1 ----------------
const MOD = 1000000007n;
function fib(n) { // nhân đôi nhanh, O(log n)
  const go = k => { if (k === 0n) return [0n, 1n]; const [a, b] = go(k >> 1n); const c = (a * ((2n * b - a + MOD) % MOD)) % MOD; const d = (a * a + b * b) % MOD; return k & 1n ? [d, (c + d) % MOD] : [c, d]; };
  return go(BigInt(n))[0].toString();
}
function maxSub(a) { let best = -Infinity, cur = 0; for (const x of a) { cur = Math.max(x, cur + x); best = Math.max(best, cur); } return best; }
function pairs(a, k) { const m = new Map(); let c = 0n; for (const x of a) { c += BigInt(m.get(k - x) || 0); m.set(x, (m.get(x) || 0) + 1); } return c.toString(); }
function primes(n) { if (n < 2) return 0; const s = new Uint8Array(n + 1); let c = 0; for (let i = 2; i <= n; i++) if (!s[i]) { c++; for (let j = i * i; j <= n; j += i) s[j] = 1; } return c; }
const arr = (r, n, lo, hi) => Array.from({ length: n }, () => lo + Math.floor(r() * (hi - lo + 1)));

function arenaProblems() {
  const r = rng(2026);
  const P = [];
  // 1. Tổng từ 1 đến n
  P.push({ title: 'Tổng từ 1 đến n', difficulty: 'de', tags: 'vòng lặp, công thức, tràn số', time: 1000,
    statement: 'Tính **S = 1 + 2 + 3 + … + n**.\n\nBài dễ nhưng **n rất lớn** ở các nhóm test sau. Cách cộng từng số có kịp không? Kết quả có vừa kiểu `int` của C++ không?',
    input: 'Một số nguyên n (0 ≤ n ≤ 2·10^9).', output: 'Giá trị S.',
    groups: [{ name: 'Nhóm 1', desc: 'n ≤ 1 000 – cộng từng số là đủ', points: 30 }, { name: 'Nhóm 2', desc: 'n ≤ 10^7 – vòng lặp còn kịp với C++', points: 30 }, { name: 'Nhóm 3', desc: 'n ≤ 2·10^9 – cần công thức, kết quả vượt int', points: 30 }, { name: 'Đặc biệt', desc: 'n = 0, n = 1', points: 10 }],
    samples: [[10, 55], [3, 6]].map(([a, b]) => io(a, b)),
    tests: [[1, 0], [57, 0], [1000, 0], [9999999, 1], [10000000, 1], [123456789, 2], [2000000000, 2], [1999999999, 2], [0, 3], [1, 3]].map(([n, g]) => ({ ...io(n, SUMN(n)), g })),
    editorial: '**Cách 1 – Cộng từng số, O(n).** `for i in 1..n: s += i`. Đủ cho nhóm 1; C++ qua nhóm 2 (10^7 phép cộng ≈ 0,02 giây); Python thường quá giờ ở nhóm 2.\n\n**Cách 2 – Công thức Gauss, O(1).** S = n(n+1)/2. Ghép 1 với n, 2 với n−1, … mỗi cặp có tổng n+1, có n/2 cặp.\n\n**Bẫy tràn số (C++).** n = 2·10^9 thì S ≈ 2·10^18: vượt `int` (≈ 2,1·10^9) nhưng vừa `long long` (≈ 9,2·10^18). Phải viết `1LL * n * (n + 1) / 2`, nếu không phép nhân tràn trước khi chia.\n\n**Bẫy nhỏ:** n = 0 thì S = 0 – vòng lặp `for (i = 1; i <= n; …)` vẫn đúng, nhưng nhiều bạn viết điều kiện sai.' });
  // 2. Dãy con có tổng lớn nhất
  const ms = (n, lo, hi) => { const a = arr(r, n, lo, hi); return { input: `${n}\n${a.join(' ')}`, output: String(maxSub(a)) }; };
  P.push({ title: 'Đoạn đường nhiều xu nhất', difficulty: 'vua', tags: 'mảng, tổng tiền tố, Kadane', time: 1000,
    statement: 'Mèo chạy trên một con đường gồm **n ô** liên tiếp. Ô thứ i có **a_i** đồng xu (số âm nghĩa là ô có bẫy, bị mất xu). Mèo được chọn **một đoạn ô liên tiếp** (ít nhất 1 ô) để chạy qua và nhận tổng số xu của đoạn đó.\n\nHỏi Mèo nhận được **nhiều nhất** bao nhiêu xu?',
    input: 'Dòng 1: n (1 ≤ n ≤ 2·10^5). Dòng 2: n số nguyên a_i (|a_i| ≤ 10^4).', output: 'Tổng lớn nhất của một đoạn liên tiếp.',
    groups: [{ name: 'Nhóm 1', desc: 'n ≤ 100 – thử mọi đoạn, O(n³) vẫn kịp', points: 20 }, { name: 'Nhóm 2', desc: 'n ≤ 3 000 – cần O(n²)', points: 30 }, { name: 'Nhóm 3', desc: 'n ≤ 2·10^5 – cần O(n)', points: 40 }, { name: 'Đặc biệt', desc: 'mọi ô đều âm, n = 1', points: 10 }],
    samples: [io('8\n-2 1 -3 4 -1 2 1 -5', 6), io('3\n5 -1 5', 9)],
    tests: [{ ...ms(50, -50, 50), g: 0 }, { ...ms(100, -100, 100), g: 0 }, { ...ms(2000, -1000, 1000), g: 1 }, { ...ms(3000, -10000, 10000), g: 1 }, { ...ms(200000, -10000, 10000), g: 2 }, { ...ms(200000, -10000, 9000), g: 2 },
      { ...io('5\n-5 -2 -8 -1 -9', -1), g: 3 }, { ...io('1\n-7', -7), g: 3 }, { ...ms(1000, -10000, -1), g: 3 }] });
  P[1].editorial = '**Cách 1 – Thử mọi đoạn, O(n³).** Hai vòng chọn đầu – cuối, vòng thứ ba cộng. Qua nhóm 1.\n\n**Cách 2 – Cộng dồn, O(n²).** Cố định đầu i, kéo dài cuối j và cộng dần. Qua nhóm 2.\n\n**Cách 3 – Tổng tiền tố, O(n).** Gọi P_j = a_1 + … + a_j. Tổng đoạn (i, j] = P_j − P_i. Với mỗi j, lấy P_i nhỏ nhất đã gặp.\n\n**Cách 4 – Kadane, O(n).** Đi từ trái sang phải, giữ `cur` = tổng tốt nhất của đoạn kết thúc tại ô hiện tại: `cur = max(a_i, cur + a_i)`, `best = max(best, cur)`.\n\n**Bẫy:** khởi tạo `best = 0` sẽ sai khi **mọi ô đều âm** (đáp án là ô âm ít nhất, không phải 0) – đó là nhóm Đặc biệt.';
  // 3. Cặp số có tổng bằng K
  const pr = (n, lo, hi, k) => { const a = arr(r, n, lo, hi); const K = k ?? (a[0] + a[n - 1]); return { input: `${n} ${K}\n${a.join(' ')}`, output: pairs(a, K) }; };
  P.push({ title: 'Ghép đôi bạn bè', difficulty: 'vua', tags: 'sắp xếp, hai con trỏ, từ điển, đếm', time: 1000,
    statement: 'Có **n** bạn, bạn thứ i có **a_i** viên bi. Cô giáo muốn chọn **hai bạn khác nhau** sao cho tổng số bi của hai bạn **đúng bằng K**. Có bao nhiêu cách chọn?\n\n(Chọn bạn 1 với bạn 2 cũng là chọn bạn 2 với bạn 1 – chỉ tính một lần.)',
    input: 'Dòng 1: n và K (2 ≤ n ≤ 2·10^5, |K| ≤ 2·10^9). Dòng 2: n số nguyên a_i (|a_i| ≤ 10^9).', output: 'Số cách chọn.',
    groups: [{ name: 'Nhóm 1', desc: 'n ≤ 1 000 – thử mọi cặp O(n²)', points: 30 }, { name: 'Nhóm 2', desc: 'n ≤ 2·10^5 – cần O(n log n) hoặc O(n)', points: 50 }, { name: 'Đặc biệt', desc: 'nhiều số trùng nhau, số âm – đáp án rất lớn', points: 20 }],
    samples: [io('5 6\n1 5 3 3 2', 2), io('4 10\n1 2 3 4', 0)],
    tests: [{ ...pr(500, 1, 100), g: 0 }, { ...pr(1000, -1000, 1000), g: 0 }, { ...pr(200000, 1, 1000000), g: 1 }, { ...pr(200000, -1000000000, 1000000000), g: 1 }, { ...pr(150000, 1, 50000, 50000), g: 1 },
      { ...io('6 4\n2 2 2 2 2 2', 15), g: 2 }, { input: `200000 10\n${Array(200000).fill(5).join(' ')}`, output: '19999900000', g: 2 }, { ...io('5 0\n-3 3 -3 3 0', 4), g: 2 }] });
  P[2].editorial = '**Cách 1 – Thử mọi cặp, O(n²).** Hai vòng lồng nhau, đếm cặp i < j có a_i + a_j = K. Qua nhóm 1.\n\n**Cách 2 – Sắp xếp + hai con trỏ, O(n log n).** Sắp xếp tăng dần, con trỏ trái ở đầu, phải ở cuối: tổng nhỏ hơn K thì tiến trái, lớn hơn thì lùi phải. Khi bằng, phải đếm **khối số trùng** cẩn thận.\n\n**Cách 3 – Từ điển đếm, O(n).** Đi từ trái sang phải; với mỗi x, số cặp mới = số lần đã gặp (K − x); rồi tăng đếm của x. Python dùng `dict`, C++ dùng `unordered_map` hoặc `map`.\n\n**Bẫy:** 200 000 bạn đều có 5 bi, K = 10 → đáp án = n(n−1)/2 ≈ 2·10^10, **vượt int**. Biến đếm phải là `long long`.';
  // 4. Đếm số nguyên tố
  P.push({ title: 'Đếm số nguyên tố', difficulty: 'vua', tags: 'số học, sàng Eratosthenes', time: 1500,
    statement: 'Đếm xem có bao nhiêu **số nguyên tố** không vượt quá **n**.\n\nSố nguyên tố là số lớn hơn 1 chỉ chia hết cho 1 và chính nó: 2, 3, 5, 7, 11, 13, …',
    input: 'Một số nguyên n (1 ≤ n ≤ 2·10^6).', output: 'Số lượng số nguyên tố ≤ n.',
    groups: [{ name: 'Nhóm 1', desc: 'n ≤ 1 000 – thử chia mọi số', points: 25 }, { name: 'Nhóm 2', desc: 'n ≤ 50 000 – thử chia tới căn bậc hai', points: 25 }, { name: 'Nhóm 3', desc: 'n ≤ 2·10^6 – cần sàng', points: 40 }, { name: 'Đặc biệt', desc: 'n = 1, n = 2', points: 10 }],
    samples: [io(10, 4), io(30, 10)],
    tests: [[100, 0], [997, 0], [1000, 0], [30000, 1], [50000, 1], [1000000, 2], [2000000, 2], [1999993, 2], [1, 3], [2, 3]].map(([n, g]) => ({ ...io(n, primes(n)), g })),
    editorial: '**Cách 1 – Thử chia hết, O(n²).** Với mỗi số x, thử chia cho 2…x−1. Qua nhóm 1.\n\n**Cách 2 – Thử tới √x, O(n√n).** Nếu x có ước thì có ước ≤ √x. Qua nhóm 2.\n\n**Cách 3 – Sàng Eratosthenes, O(n log log n).** Đánh dấu mọi số là nguyên tố; với mỗi số nguyên tố p (từ 2), gạch các bội p², p²+p, … Số chưa bị gạch là nguyên tố. Qua cả nhóm 3.\n\n**Bẫy:** 1 **không phải** số nguyên tố; n = 2 thì đáp án là 1.' });
  // 5. Fibonacci
  P.push({ title: 'Thỏ sinh sôi (Fibonacci)', difficulty: 'kho', tags: 'đệ quy, quy hoạch động, nhân ma trận', time: 1000,
    statement: 'Dãy Fibonacci: F(0) = 0, F(1) = 1, F(n) = F(n−1) + F(n−2). Vài số đầu: 0, 1, 1, 2, 3, 5, 8, 13, …\n\nTính **F(n) chia lấy dư cho 1 000 000 007**.',
    input: 'Một số nguyên n (0 ≤ n ≤ 10^18).', output: 'F(n) mod 1 000 000 007.',
    groups: [{ name: 'Nhóm 1', desc: 'n ≤ 25 – đệ quy thẳng vẫn kịp', points: 20 }, { name: 'Nhóm 2', desc: 'n ≤ 10^6 – vòng lặp O(n)', points: 30 }, { name: 'Nhóm 3', desc: 'n ≤ 10^18 – cần O(log n)', points: 40 }, { name: 'Đặc biệt', desc: 'n = 0, n = 1', points: 10 }],
    samples: [io(10, 55), io(2, 1)],
    tests: [[20, 0], [25, 0], [1000, 1], [999999, 1], [1000000, 1], ['1000000000000', 2], ['1000000000000000000', 2], ['123456789123456789', 2], [0, 3], [1, 3]].map(([n, g]) => ({ ...io(n, fib(n)), g })),
    editorial: '**Cách 1 – Đệ quy thẳng, O(2^n).** `F(n) = F(n-1) + F(n-2)` gọi lại rất nhiều lần. Chỉ kịp khi n nhỏ (nhóm 1).\n\n**Cách 2 – Vòng lặp (quy hoạch động), O(n).** Giữ hai số cuối, lặp n lần, nhớ chia lấy dư mỗi bước. Qua nhóm 2.\n\n**Cách 3 – Nhân ma trận / nhân đôi nhanh, O(log n).** [[1,1],[1,0]]^n chứa F(n). Lũy thừa nhanh: bình phương liên tục, chỉ cần khoảng 60 lần cho n = 10^18. Công thức nhân đôi: F(2k) = F(k)·(2F(k+1) − F(k)), F(2k+1) = F(k)² + F(k+1)².\n\n**Bẫy:** n tới 10^18 phải đọc bằng `long long`; khi nhân hai số < 10^9+7 phải dùng `long long` để không tràn.' });
  return P;
}

function seedArenaV3(log, adminId) {
  if (db.prepare("SELECT 1 FROM arenas WHERE slug='tu-duy-mua-1'").get()) return;
  const now = Date.now();
  const aid = db.prepare("INSERT INTO arenas (slug, title, description, starts_at, ends_at, status, created_by) VALUES (?,?,?,?,?,'published',?)")
    .run('tu-duy-mua-1', 'Lôi Đài Tư Duy – Mùa 1', 'Mỗi bài có **nhiều cách giải**: cách đơn giản lấy được điểm nhóm nhỏ, cách thông minh hơn mới qua được nhóm lớn. Đừng quên các **trường hợp đặc biệt**!\n\n- Điểm mỗi nhóm chỉ được khi **đúng hết** các test trong nhóm.\n- Xếp hạng: điểm cao hơn → giải xong sớm hơn → chương trình chạy nhanh hơn.\n- Khi em đạt trọn điểm một bài (hoặc hết giờ thi), mục **Lời giải** mở ra để so sánh các cách.',
      toDbDate(new Date(now - 600e3)), toDbDate(new Date(now + 30 * 86400e3)), adminId).lastInsertRowid;
  const ins = db.prepare(`INSERT INTO arena_problems (arena_id, sort, title, statement, input_desc, output_desc, points, time_limit_ms, langs, samples_json, tests_json, groups_json, editorial, difficulty, tags)
                          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  arenaProblems().forEach((p, i) => ins.run(aid, i + 1, p.title, p.statement, p.input, p.output, p.groups.reduce((a, g) => a + g.points, 0), p.time, 'python,cpp',
    JSON.stringify(p.samples), JSON.stringify(p.tests), JSON.stringify(p.groups), p.editorial, p.difficulty, p.tags));
  log('✔ Bản 3: tạo Lôi Đài “Tư Duy – Mùa 1” (5 bài nhiều cách giải, test chia nhóm): /loi-dai/tu-duy-mua-1');
}

module.exports = { upgradeLessons, seedArenaV3 };
