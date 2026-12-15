# JOYCODER GAME STUDIO – bản 3

Bản demo theo đề án 2.1:

- **Sân chơi code miễn phí** (`/thu-code`). Ai cũng dùng được, không cần đăng nhập.
  - Kéo khối tiếng Việt, thấy code Python sinh ngay bên cạnh.
  - Bấm khối thì dòng code tương ứng sáng lên.
  - Có thang 4 bậc, chạy chậm (tô sáng từng dòng) và lỗi giải thích bằng tiếng Việt.
  - Game chạy trong **cửa sổ Sân khấu nổi**.
  - Có 3 game mẫu: Nhặt xu, Bắn thiên thạch, Thoát mê cung.
- **Học viện**: danh mục khóa học → trang khóa học → ghi danh (mã kích hoạt / trung tâm ghi danh / khóa miễn phí) → **Màn hình Học dạng lật**.
  - **Mặt Lý thuyết:** video YouTube, mốc thực hành tự dừng video, nội dung, nhiệm vụ.
  - **Mặt Code:** Joy Studio đầy đủ, nút Kiểm tra tự chấm.
  - Nội dung bài **chỉ trả về khi học sinh có ghi danh đúng khóa**, kiểm tra ở máy chủ.
- **Tab C++ và So sánh:** cùng bộ khối sinh code C++ song song với Python. Tab So sánh đặt hai ngôn ngữ cạnh nhau.
  - Game C++ chạy chung runtime với game Python.
  - Có chế độ **C++ thuần** với thư viện chuẩn đầy đủ (cin/cout, printf/scanf, vector, map, set, queue, sort…) cho học sinh luyện thi HSG, chuyên Tin.
  - Máy chủ biên dịch bằng **clang + wasm-ld** (không cần Emscripten). Mỗi lần biên dịch dưới 1 giây và có cache. Lỗi biên dịch được giải thích bằng tiếng Việt.
- **AI Mentor:** gợi ý 3 bậc, giải thích lỗi, giải thích đoạn code đang chọn, hỏi tự do.
  - Có giới hạn lượt dùng mỗi ngày.
  - Câu trả lời chứa nguyên lời giải sẽ bị chặn.
  - Học sinh báo được câu trả lời không phù hợp; quản trị viên xem ở tab AI Mentor.
  - Dùng Claude (Anthropic) hoặc dịch vụ tương thích OpenAI. Chưa có khóa API thì chạy chế độ thử.
- **Tách Sân khấu** ra cửa sổ trình duyệt riêng (nút ⧉ Tách), dùng khi có hai màn hình hoặc chiếu lên máy chiếu. Đóng cửa sổ đó thì sân khấu về lại trang.
- **Quản trị** (`/quan-tri`):
  - Học sinh: danh sách, hồ sơ, nhập hàng loạt từ Excel, in thẻ đăng nhập, khóa tài khoản, đặt lại mật khẩu.
  - Ghi danh: gia hạn, tạm dừng, hủy.
  - Mã kích hoạt: tạo lô, mã combo nhiều khóa, thu hồi.
  - Soạn khóa học: chương, bài, bước, video YouTube, mốc, tiêu chí kiểm tra.
  - Nhật ký thao tác.

Công nghệ:
- Node.js (Express) + SQLite (better-sqlite3).
- Giao diện HTML/JS thuần, không cần bước build.
- Blockly, CodeMirror 5, Pyodide (Python chạy ngay trên trình duyệt).
- Mọi thư viện được **tự host** từ `node_modules`, không phụ thuộc CDN. Riêng video YouTube vẫn tải từ YouTube.

---

## Nâng cấp từ bản 1 lên bản 2 (đọc trước khi đẩy lên web)

1. Chép đè mã mới (giữ nguyên thư mục `data/` và file `.env`), rồi chạy `npm install`.
2. **Chạy `npm run seed` nếu trang chưa có khóa học.** Trên bản đang chạy, `/api/public/courses` trả về danh sách rỗng, nghĩa là bước seed chưa được chạy. Seed không xóa tài khoản đã có.
3. Cài trình biên dịch C++ cùng thư viện C++ chuẩn (Ubuntu 24.04):
   ```bash
   sudo apt install clang lld wasi-libc libc++-18-dev-wasm32 libc++abi-18-dev-wasm32 libclang-rt-18-dev-wasm32
   ```
   Số 18 phải trùng phiên bản clang (xem bằng `clang --version`). Khởi động lại rồi mở `/api/cpp/status`, phải thấy `"available": true, "std": true`.
   Nếu `"std": false`, C++ vẫn chạy nhưng ở chế độ rút gọn (không có map, set, queue…).
   Có thể kiểm tra nhanh bằng: `bash deploy/check-cpp.sh https://www.flexidoc.io.vn`. Script báo thiếu gói nào và in lệnh cài.
4. Muốn dùng AI Mentor thì điền `AI_PROVIDER` và `AI_API_KEY` vào `.env`. Nếu để trống, Mentor chạy chế độ thử.
5. Khởi động lại bằng `pm2 restart joycoder`. Nếu trang chạy sau Cloudflare, vào **Caching → Purge Everything** để trình duyệt nhận file JS mới.
6. Học sinh không phải xóa gì: vị trí cửa sổ Sân khấu bị lỗi của bản 1 sẽ tự được bỏ qua.
7. Nếu trang đi qua **Cloudflare rồi nginx**, đặt `TRUST_PROXY=2` trong `.env`. Như vậy máy chủ thấy đúng IP từng máy, và giới hạn lượt không gộp chung mọi người dùng.

### Dùng trên điện thoại, máy tính bảng
- Khối lệnh, code và kết quả xếp chồng theo chiều dọc. Sân khấu chiếm cả chiều ngang màn hình.
- Trên màn hình cảm ứng, Sân khấu có thêm **nút mũi tên và nút Cách** để chơi game thay cho bàn phím.

### Nhập dữ liệu từ bàn phím (input / cin)
- Khi chương trình Python gặp `input()` hoặc chương trình C++ gặp `cin`, khung Kết quả hiện một ô nhập. Học sinh gõ rồi bấm **Gửi** (hoặc Enter).
- Cách làm: mỗi lần nhập, chương trình chạy lại từ đầu với các giá trị đã nhập và giữ nguyên số ngẫu nhiên. Vì vậy không cần header COOP/COEP và video YouTube vẫn chạy.
- Với C++, nút **Hết dữ liệu** báo hết đầu vào cho các vòng lặp `while (cin >> x)`.
- Ô "Dữ liệu vào" cũng có thể điền sẵn để chạy một lần.
- Trong chế độ game (có sân khấu), `input()` không dùng được. Hãy dùng phím bấm.
- Nếu học sinh sửa tay code của một dự án game thành chương trình chỉ nhập/in (không dùng nhân vật, sự kiện, điểm…), máy tự chạy như chương trình thuần và không mở Sân khấu.

## Bản 2.2: đăng ký, mã kích hoạt, thống kê, Lôi Đài

**Nâng cấp:** chép đè code, chạy `npm install` rồi `pm2 restart joycoder`. Cơ sở dữ liệu tự thêm bảng và cột mới, dữ liệu cũ giữ nguyên. Chạy `npm run seed` để có Lôi Đài mẫu (seed không xóa gì).

**Học sinh tự đăng ký** (`/dang-ky`, nút **Đăng ký** cạnh **Đăng nhập** trên mọi trang)
- Thông tin: họ và tên, lớp, trường, số điện thoại phụ huynh, email, tên đăng nhập (tự gợi ý từ họ tên), mật khẩu. Phải tích ô "phụ huynh đồng ý".
- Đăng ký xong là đăng nhập luôn, học được ngay khóa miễn phí. Khóa có phí vẫn mở bằng mã kích hoạt.
- Tab Học sinh trong trang quản trị có thêm trường, số điện thoại, email và nhãn "Tự ĐK". Bộ lọc "Tự đăng ký trên trang" lọc riêng các tài khoản này.
- Muốn tạm tắt đăng ký: `ALLOW_SIGNUP=0`.

**Mã kích hoạt**
- Bảng hiện **mã đầy đủ**, có nút sao chép, trạng thái (chưa dùng / đang dùng / đã dùng hết / hết hạn / thu hồi), và **tài khoản nào đã dùng mã**, lúc nào.
- Có ô tìm kiếm theo mã, lô, tên hoặc tên đăng nhập; lọc theo trạng thái và lô; xuất CSV; khôi phục mã đã thu hồi.
- Mã tạo **trước** bản 2.2 chỉ còn 4 ký tự cuối, vì bản cũ không lưu mã gốc. Mã tạo từ bản 2.2 trở đi luôn xem lại được.

**Thống kê** (tab đầu tiên của trang quản trị)
- Xem theo **ngày** (30 ngày), **tuần** (12 tuần), **tháng** (12 tháng), **năm** (5 năm), tính theo giờ Việt Nam.
- Các chỉ số:
  - Người dùng thử: khách chưa đăng nhập đã mở Sân chơi hoặc bấm Chạy.
  - Người đăng ký.
  - Người mua khóa học: được mở khóa có phí.
  - Người hoạt động.
  - Bài nộp Lôi Đài.
  - Người **đang sử dụng ngay lúc này**: trong 5 phút qua, tự cập nhật mỗi 30 giây.
- Có dạng biểu đồ, dạng bảng và tải CSV.
- Cách đếm: mỗi trình duyệt có một mã ngẫu nhiên trong cookie `jc_vid`. Máy chủ không lưu IP và không lưu nội dung code. Robot, công cụ tự động và trình duyệt chạy ẩn (headless) không được tính.

**Lôi Đài** (`/loi-dai`)
- Mỗi Lôi Đài có giờ bắt đầu, giờ kết thúc và nhiều bài. Học sinh nộp Python hoặc C++, máy chủ chấm theo từng test và cho điểm ngay.
- Bảng xếp hạng sắp theo tổng điểm. Bằng điểm thì ai có ít phút hơn (tính từ lúc bắt đầu tới lúc đạt điểm cao nhất mỗi bài) đứng trên.
- Có thêm **Bảng vàng**: tổng điểm qua mọi Lôi Đài.
- Tên trên bảng chỉ gồm tên gọi, chữ cái đầu của họ và lớp (ví dụ "Ngọc T. 7A"), không lộ họ tên đầy đủ.
- Trang làm bài có:
  - Đề, ví dụ, trình soạn code.
  - **Chạy thử** với dữ liệu tự nhập.
  - **Nộp bài**, xem kết quả từng test. Test ví dụ sai thì hiện "kết quả đúng" và "code em in ra" cạnh nhau.
  - Nháp tự lưu trên máy.
- Sau giờ kết thúc vẫn nộp để luyện tập được, nhưng không tính điểm.
- Quản trị: tab **🏆 Lôi Đài**
  - Tạo và sửa Lôi Đài, thêm bài kèm ví dụ (học sinh thấy) và test ẩn.
  - **Sinh kết quả đúng từ lời giải mẫu**: chỉ cần nhập dữ liệu vào, rồi dán lời giải mẫu.
  - Xem bảng xếp hạng (tải CSV), xem code từng bài nộp, **chấm lại** sau khi sửa test.
- Máy chấm:
  - Python chạy bằng Pyodide trong một **tiến trình riêng bị khóa quyền** (`--experimental-permission` của Node): chỉ đọc được thư mục pyodide, không chạy được lệnh hệ thống, không ghi file, không tạo code từ chuỗi.
  - C++ cần `"std": true` ở `/api/cpp/status`, tức đã cài thư viện C++ chuẩn như hướng dẫn ở trên.
  - Bài nộp xếp hàng và chấm lần lượt: thử 30 bài cùng lúc mất khoảng 20 giây.
  - Python được gấp đôi thời gian (`JUDGE_PY_TIME_FACTOR`).
  - Máy chấm Python dùng khoảng 200 MB RAM, khởi động sẵn khi bật máy chủ (`JUDGE_WARMUP=0` để tắt).
  - Cần **Node.js 20 trở lên**.
- Giới hạn: 6 lần nộp và 20 lần chạy thử mỗi phút cho mỗi học sinh (`ARENA_SUBMITS_PER_MIN`, `ARENA_RUNS_PER_MIN`).

**Trang chủ mới**
- Ngay phần đầu là Lôi Đài đang diễn ra, có đồng hồ đếm ngược và top 3.
- Tiếp theo là các khóa học dạng thẻ lớn (Miễn phí / Có phí), danh sách Lôi Đài với Bảng vàng, và 3 bước bắt đầu.

## Bản 3: mặt Code mới, Lôi Đài “nhiều cách giải”, trợ giảng Joy

**Cách nâng cấp trên máy chủ đang chạy bản 2.2** (dữ liệu cũ được giữ nguyên):

```bash
cd /opt/joycoder
# chép đè mã nguồn mới (KHÔNG xóa thư mục data/ và file .env)
npm install --omit=dev
npm run seed          # an toàn khi chạy lại: chỉ THÊM nội dung mẫu bản 3, không ghi đè bài thầy cô đã soạn
pm2 restart joycoder
```

Cơ sở dữ liệu tự thêm cột/bảng mới khi khởi động. Lệnh `seed` thêm: tóm tắt, ghi chú, ví dụ và bài tập vào/ra cho các bài của khóa mẫu (chỉ bài nào **chưa có**), và Lôi Đài mới “Tư Duy – Mùa 1” (`/loi-dai/tu-duy-mua-1`).

### 1. Mặt “Code” của bài học (không còn kéo khối)
- Lật sang **Code**: bên trái là 4 thẻ **Tóm tắt · Ghi chú · Ví dụ · Bài tập**, bên phải là trình soạn code.
- **Ví dụ**: bấm “Mở ví dụ trong khung code” để chạy thử; code nhiệm vụ của học sinh vẫn được giữ.
- **Bài tập**: có đề, dữ liệu vào/ra, ví dụ, gợi ý; học sinh chọn Python hoặc C++, bấm **Chấm bài** – máy chủ chấm bằng test ẩn (như Lôi Đài). Kết quả từng test, chỗ sai hiện so sánh “Đúng phải là / Em in ra”. Code bài tập tự lưu cùng bài.
- Khóa **Làm quen khối lệnh** (cho học sinh mới) vẫn dùng khối. Thầy cô đổi trong *Quản trị → Khóa học → Mặt “Code” của bài học*.
- Soạn nội dung: *Quản trị → Khóa học → chọn bài → “Mặt Code: tóm tắt, ví dụ, bài tập”*. Có nút **Điền kết quả** chạy lời giải mẫu để tự điền đáp án cho mọi test.

### 2. Lôi Đài thiết kế lại – đề “nhiều cách giải”
- Giao diện mới (nền đêm, vàng đèn lồng), có **bục vinh quang**, bảng xếp hạng thêm cột **Tốc độ**.
- Mỗi bài chia **nhóm test (bậc thang điểm)**: ví dụ Nhóm 1 dữ liệu nhỏ (cách đơn giản qua), Nhóm 2–3 dữ liệu lớn (phải nghĩ cách nhanh hơn), nhóm **Đặc biệt** (số 0, số âm, tràn số…). Nhóm chỉ được điểm khi **đúng hết** test trong nhóm. Kết quả chấm hiện từng bậc: qua / sai / **quá thời gian – cần cách nhanh hơn**.
- Xếp hạng: điểm → phút giải xong → tổng thời gian chạy.
- Mỗi bài có thẻ **Bảng tốc độ** (ai chạy nhanh nhất trong số các bạn đạt trọn điểm) và **Lời giải** (so sánh các cách, độ phức tạp, bẫy) – chỉ mở khi học sinh đạt trọn điểm hoặc Lôi Đài kết thúc.
- Soạn đề: *Quản trị → Lôi Đài → Sửa bài*: độ khó, nhóm test, gán test vào nhóm, lời giải, thẻ kiến thức. Test lớn (hàng trăm nghìn số) nạp bằng **tệp .txt**, hoặc viết **chương trình sinh dữ liệu** (Python, có biến `seed`) rồi chạy **lời giải mẫu** để điền đáp án. Quản trị viên được gửi tối đa 24 MB mỗi lần lưu.
- 5 bài mẫu: Tổng 1..n, Đoạn đường nhiều xu nhất (dãy con tổng lớn nhất), Ghép đôi bạn bè (cặp tổng K), Đếm số nguyên tố, Fibonacci mod 10^9+7 – đều đã kiểm tra: cách đơn giản chỉ được điểm bậc thấp, cách tối ưu được trọn điểm.

### 3. Trợ giảng Joy
- Chú robot Joy nổi ở góc phải màn hình khi học (mặt Code) và ở trang Thử code. Bấm để hỏi; có nút nhanh **Gợi ý cho em · Giải thích lỗi · Code này làm gì? · Bài này học gì?**
- Joy tự bật lời nhắc khi code báo lỗi hoặc khi em chấm bài tập sai 2 lần.
- Joy dùng AI Mentor (khóa API trong `.env`). Chưa có khóa API: Joy vẫn trả lời câu hỏi thường gặp và tóm tắt bài học từ nội dung thầy cô soạn. Joy **không viết lời giải** bài tập, chỉ gợi ý từng bậc.
- Tắt Joy/AI cho một khóa (ví dụ khi làm bài kiểm tra): bỏ chọn “Bật AI Mentor cho khóa này”.

## 1. Chạy thử trên máy tính

Cần Node.js 20 trở lên.

```bash
npm install
npm run seed      # tạo admin, khóa học mẫu, học sinh demo, 3 mã kích hoạt (in ra màn hình)
npm start         # mở http://localhost:3000
```

Tài khoản demo sau khi seed:

| Vai trò | Đăng nhập | Mật khẩu |
|---|---|---|
| Quản trị | `admin` | in ra khi chạy seed (hoặc đặt bằng `ADMIN_PASSWORD`) |
| Học sinh | `hocsinh1` | `joycoder` (chưa ghi danh khóa nào – dùng mã kích hoạt in ra khi seed) |

Quên mật khẩu admin: `npm run reset-password -- admin MatKhauMoi` (chạy trong thư mục ứng dụng trên máy chủ).

## 2. Đưa lên VPS (Ubuntu 22.04/24.04)

```bash
# 2.1 Cài Node.js 20, nginx, sqlite3, PM2, clang + lld (biên dịch C++)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx sqlite3 build-essential python3 clang lld \
  wasi-libc libc++-18-dev-wasm32 libc++abi-18-dev-wasm32 libclang-rt-18-dev-wasm32
sudo npm install -g pm2

# 2.2 Chép mã nguồn lên máy chủ (ví dụ /opt/joycoder) rồi cài thư viện
cd /opt/joycoder
npm ci --omit=dev

# 2.3 Cấu hình
cp .env.example .env
nano .env            # đổi SESSION_SECRET, ADMIN_PASSWORD, DATA_DIR
sudo mkdir -p /var/lib/joycoder && sudo chown $USER /var/lib/joycoder

# 2.4 Tạo dữ liệu ban đầu (chạy SAU khi đã đặt SESSION_SECRET)
npm run seed

# 2.5 Chạy nền và tự khởi động lại khi máy chủ reboot
pm2 start ecosystem.config.js
pm2 save && pm2 startup     # làm theo lệnh nó in ra

# 2.6 nginx + HTTPS
sudo cp deploy/nginx-joycoder.conf /etc/nginx/sites-available/joycoder
sudo nano /etc/nginx/sites-available/joycoder   # đổi tên miền
sudo ln -s /etc/nginx/sites-available/joycoder /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d joycoder.vn -d www.joycoder.vn
```

**Sao lưu hằng ngày:** `crontab -e` rồi thêm dòng
`0 2 * * * DATA_DIR=/var/lib/joycoder /opt/joycoder/deploy/backup.sh`

**Cập nhật phiên bản mới:** chép mã mới đè lên (giữ nguyên `.env`), chạy `npm ci --omit=dev`, rồi `pm2 restart joycoder`.
Cơ sở dữ liệu tự thêm bảng mới khi khởi động.

**Hoặc dùng Docker:** `cp .env.example .env`, sửa file, rồi chạy `docker compose up -d --build`. Sau đó cấu hình nginx như bước 2.6.

> Nếu `npm ci` báo lỗi khi cài `better-sqlite3`, hãy kiểm tra đã cài `build-essential` và `python3` (bước 2.1).

## 3. Lưu ý vận hành

- **Bắt buộc đổi** `SESSION_SECRET` trước khi seed. Mã kích hoạt được băm bằng chuỗi này, nên đổi sau khi đã phát mã thì các mã cũ sẽ không dùng được nữa.
- Đặt `COOKIE_SECURE=1` khi web đã chạy HTTPS.
- **Video bài giảng:** đăng lên kênh YouTube của trung tâm ở chế độ **Không công khai**, rồi dán link vào bước Video trong trang Quản trị.
  - Khóa mẫu đang dùng một video công khai chỉ để thử tính năng mốc. Hãy thay bằng video của trung tâm.
  - Nếu mạng trường chặn YouTube, học sinh vẫn làm phần code được và có nút đánh dấu đã qua bước video.
- **Lần đầu mở Joy Studio**, trình duyệt tải khoảng 10 MB thư viện Python. Các lần sau dùng cache nên mở gần như ngay.
- Máy chủ không chạy code của học sinh: Python chạy trong Web Worker trên trình duyệt. Nút Dừng hủy Worker, nên dừng được cả vòng lặp vô hạn.
- **Kiểm tra bài tự động** chạy trên trình duyệt. Kết quả chỉ dùng để tính tiến độ tự học, không phải điểm chính thức.
- **Soạn tiêu chí kiểm tra:** mỗi dòng có các phần cách nhau bằng ` | ` (có dấu cách hai bên). Ví dụ:
  ```
  code | add_score\(10\) | Cộng 10 điểm | Tìm khối “cộng điểm” | 0:08
  khối | jc_on_collide | Có khối khi Mèo chạm Xu | Kéo khối từ nhóm Sự kiện
  kết quả | 2 x 1 = 2\n2 x 2 = 4 | In đúng bảng nhân | Dùng print
  ```
- **Dự án khởi đầu của một bài:**
  1. Dựng game ở Sân chơi.
  2. Mở trang soạn bài trên cùng trình duyệt.
  3. Bấm “lấy dự án đang mở ở Sân chơi”, rồi bấm Lưu bài.

## 4. C++ và AI Mentor

**C++:**
- Kiểm tra máy chủ đã sẵn sàng: mở `/api/cpp/status`, phải thấy `"available": true`.
- Khách chưa đăng nhập cũng chạy được C++ (giới hạn theo IP). Muốn bắt buộc đăng nhập, đặt `CPP_GUESTS=0`.
- **Chương trình C++ thường** (không có `joycoder.h`) dùng thư viện C++ chuẩn thật (libc++): `map`, `set`, `queue`, `stack`, `deque`, `priority_queue`, `unordered_map`, `sstream`, `printf/scanf`, `bits/stdc++.h`, `__gcd`…
  - `freopen("bai.inp", ...)` được bỏ qua: chương trình đọc từ bàn phím hoặc ô Dữ liệu vào, và in ra khung Kết quả.
  - `system("pause")` được bỏ qua.
  - Chưa hỗ trợ: đọc/ghi file bằng `ifstream`/`ofstream`, `try/catch`, và các thư viện chỉ có trên Windows như `conio.h` hay `windows.h`. Gặp những thứ này, máy báo lỗi tiếng Việt rõ ràng.
- **Game C++** (có `#include "joycoder.h"`) dùng bản thư viện rút gọn: `iostream`, `string`, `vector`, `algorithm`, `cmath`, `iomanip`, `cstdio`.
- Máy chủ chặn `#include` ngoài danh sách thư viện chuẩn và giới hạn thời gian, bộ nhớ khi biên dịch.
- Giới hạn số lần biên dịch: 120 lần mỗi 10 phút cho mỗi học sinh, 400 lần cho mỗi IP khách. Chạy lại code không sửa thì dùng bản đã biên dịch, không tính lượt.
- Khi vận hành thật cho nhiều trung tâm, nên chạy ứng dụng trong Docker (đã cài sẵn clang/lld) để cô lập việc biên dịch.
- Game C++ dùng cùng API với Python: `Sprite cat("cat");`, `OnKey("left", f)`, `OnCollide(cat, coin, f)`, `AddScore(10)`, `cat.x += 20`, `coin.Clone()`…
- Chạy chậm tô sáng từng dòng hiện chỉ có với Python.

**AI Mentor:**
- Đặt khóa API trong `.env`: `ANTHROPIC_API_KEY=...` để dùng Claude, hoặc `AI_PROVIDER=openai` + `AI_API_KEY` + `AI_BASE_URL` cho dịch vụ tương thích OpenAI. Sau đó chạy `pm2 restart joycoder`.
- Mentor chỉ gửi nhiệm vụ, code và lỗi sang dịch vụ AI. Không gửi tên hay thông tin của học sinh; số điện thoại và email trong câu hỏi tự do được che trước khi gửi.
- Giới hạn lượt dùng đặt bằng `AI_DAILY_LIMIT` (mỗi học sinh/ngày) và `AI_GLOBAL_DAILY_LIMIT` (toàn hệ thống/ngày). Hội thoại tự xóa sau `AI_RETENTION_DAYS` ngày.
- Bật/tắt Mentor theo từng khóa trong trang soạn khóa học. Nên tắt khi làm bài kiểm tra.
- Khách chưa đăng nhập không dùng được Mentor.

## 5. Phạm vi bản demo (so với đề án)

**Đã có:**
- Sân chơi code.
- Thang 4 bậc.
- Đồng bộ khối ↔ dòng.
- Chạy chậm / từng bước.
- Lỗi tiếng Việt.
- Cửa sổ Sân khấu nổi.
- Danh mục và ghi danh (mã kích hoạt, combo, trung tâm ghi danh, khóa miễn phí).
- Màn hình Học dạng lật với YouTube và mốc.
- Tự kiểm tra bài (khối, mẫu code, kết quả in ra).
- Tiến độ và học tuần tự.
- Quản lý học sinh, soạn khóa học, nhật ký.

**Chưa có (theo lộ trình đề án):**
- Lớp học và giao bài/chấm rubric (Classroom).
- Kiểm tra bằng mô phỏng game.
- Video nhỏ trên mặt Code.
- Chứng nhận PDF.
- Thanh toán trực tuyến.
- Cổng phụ huynh.
- Vai trò giáo viên riêng (bản demo chỉ có quản trị viên và học sinh).

Luồng đồng ý của phụ huynh trong bản demo chỉ là ô đánh dấu trong hồ sơ học sinh. Cần luật sư rà soát trước khi vận hành thật (mục 12.2 đề án).

## 6. Cấu trúc thư mục

```
server/            máy chủ Express + SQLite
  server.js        khởi động, định tuyến trang, tự host thư viện
  db.js            lược đồ cơ sở dữ liệu, tính tiến độ
  auth.js          đăng nhập, phiên, mã kích hoạt, giới hạn tần suất
  routes-public.js danh mục công khai, ghi danh, khóa học của tôi, dự án
  routes-learn.js  nội dung bài (chỉ khi có ghi danh), tiến độ
  routes-admin.js  quản trị
  cpp-build.js     dịch vụ biên dịch C++ → WebAssembly (clang + wasm-ld), cache, lỗi tiếng Việt
  arena.js         Lôi Đài: đề, nộp bài, bảng xếp hạng, quản trị
  judge.js         máy chấm (hàng đợi, so kết quả); judge-py-worker.js (Python, tiến trình khóa quyền), judge-wasm-worker.js (C++)
  track.js         đếm người dùng thử / đang online cho trang Thống kê
  reset-password.js  đặt lại mật khẩu: npm run reset-password -- admin MatKhauMoi
  cpp/             runtime.cpp + include/ (thư viện chuẩn rút gọn, joycoder.h)
  ai.js            AI Mentor: gọi Anthropic/OpenAI, quota, chặn lời giải
  seed.js          dữ liệu ban đầu
public/
  *.html           các trang
  css/app.css
  js/common.js     tiện ích dùng chung
  js/pages/        mã từng trang (playground, learn, admin…)
  js/studio/       Joy Studio: blocks.js (khối + sinh Python), runtime.js (vòng lặp game),
                   py-worker.js + joycoder.py (Python SDK chạy trong Pyodide), studio.js (giao diện),
                   checks.js (tự kiểm tra), templates.js (game mẫu, dự án khởi đầu),
                   blocks-cpp.js (sinh C++ từ khối), cpp-worker.js (chạy WASM), mentor.js (khung Mentor)
  stage.html       cửa sổ Sân khấu tách riêng
deploy/            cấu hình nginx, script sao lưu
```
