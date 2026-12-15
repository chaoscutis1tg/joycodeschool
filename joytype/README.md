# JOYTYPE – Gõ 10 ngón, chơi vui mỗi ngày

Nền tảng game web luyện gõ bàn phím 10 ngón cho trẻ em, làm theo đề án GDD JOYTYPE:
6 thế giới · 120 bài · 5 mini-game MVP · tiếng Việt có dấu (Telex/VNI) và tiếng Anh ·
tài khoản phụ huynh quản lý nhiều hồ sơ trẻ · theo dõi WPM, độ chính xác, lỗi theo phím ·
XP, xu, sao, huy hiệu, bảng xếp hạng · trang quản trị nội dung (CMS).

## Chạy thử trên máy (5 phút)

Cần Node.js 18 trở lên (khuyên dùng bản 20 LTS).

```bash
npm install
npm start
```

Mở http://localhost:3000 → **Đăng ký**. Tài khoản đăng ký đầu tiên tự động là **quản trị viên**
(menu tên người chơi → *Quản trị nội dung*). Mặc định dữ liệu lưu trong file `data/joytype.db` (SQLite),
không cần cài database.

## Đưa lên server

### Cách 1 – Docker Compose (khuyên dùng, có sẵn PostgreSQL)

```bash
cp .env.example .env        # sửa POSTGRES_PASSWORD, ADMIN_EMAILS
docker compose up -d --build
```

Ứng dụng chạy ở cổng 3000. Dữ liệu PostgreSQL nằm trong volume `pgdata`.

### Cách 2 – VPS Ubuntu với Node + PM2 + Nginx

```bash
# 1. Cài Node 20 và PM2
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx
sudo npm i -g pm2

# 2. Tải mã nguồn lên server (ví dụ /var/www/joytype), rồi:
cd /var/www/joytype
cp .env.example .env         # sửa nếu cần (DATABASE_URL, ADMIN_EMAILS…)
npm install --omit=dev
pm2 start deploy/ecosystem.config.js && pm2 save && pm2 startup

# 3. Nginx + HTTPS
sudo cp deploy/nginx-joytype.conf /etc/nginx/sites-available/joytype   # sửa tên miền
sudo ln -s /etc/nginx/sites-available/joytype /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d tenmien.vn
```

Sau khi có HTTPS, đặt `COOKIE_SECURE=true` trong `.env` rồi `pm2 restart joytype`.

### Cách 3 – Dịch vụ PaaS (Render, Railway, Fly.io…)

Lệnh build `npm install`, lệnh chạy `npm start`, đặt biến `DATABASE_URL` (Postgres của dịch vụ,
thêm `PGSSL=true` nếu họ yêu cầu SSL) và `COOKIE_SECURE=true`. Không dùng SQLite trên PaaS vì
ổ đĩa bị xóa mỗi lần triển khai lại.

## Biến môi trường

| Biến | Ý nghĩa |
|---|---|
| `PORT` | Cổng web (mặc định 3000) |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL. Bỏ trống = dùng SQLite |
| `SQLITE_FILE` | Đường dẫn file SQLite (mặc định `data/joytype.db`) |
| `PGSSL` | `true` nếu Postgres cần SSL |
| `COOKIE_SECURE` | `true` khi chạy HTTPS |
| `ADMIN_EMAILS` | Email được cấp quyền quản trị khi đăng ký, cách nhau bằng dấu phẩy |
| `SESSION_DAYS` | Số ngày giữ đăng nhập (mặc định 30) |
| `TRUST_PROXY` | Mặc định tin 1 proxy (Nginx). Đặt `false` nếu chạy trực tiếp không qua proxy |

Cấp quyền quản trị cho tài khoản có sẵn: `npm run make-admin -- email@vidu.com`

## Cấu trúc mã nguồn

```
server/
  index.js        API REST /api/v1 (Express), xác thực, chấm điểm, phần thưởng, CMS
  db.js           Lớp CSDL dùng chung SQLite / PostgreSQL
  schema.sql      Bảng: users, sessions, player_profiles, worlds, mini_games, lessons,
                  player_progress, typing_attempts, typing_errors, player_daily_stats, player_rewards
  curriculum.js   Chương trình 120 bài (nạp vào CSDL lần đầu; sau đó sửa trong CMS)
  seed.js         npm run seed  (--force để nạp lại nội dung gốc, ghi đè bài đã sửa)
public/
  index.html, css/app.css
  js/engine.js    Typing Core: chuẩn hóa NFC, xử lý IME Telex/VNI, WPM, Accuracy, lỗi theo phím
  js/keyboard.js  Bàn phím QWERTY tô màu theo ngón + bàn tay hướng dẫn
  js/games.js     5 mini-game: G01 Phiêu lưu Đảo Phím, G02 Ếch nhảy lá sen, G03 Xưởng Robot,
                  G04 Đua xe gõ phím, G05 Chiến đấu vũ trụ
  js/app.js       Giao diện: trang chủ, đăng nhập, chọn hồ sơ, bản đồ, bài học, kết quả,
                  hồ sơ & tiến độ, nhân vật & thú cưng, bảng xếp hạng, quản trị
  assets/char/    Chân dung Joy, Mia, Botty và ảnh đầu (avatar)
  assets/sprites/ Dải animation 128×128 PNG nền trong cho từng nhân vật và tư thế
                  (idle, walk, run/bay, jump, fall, land, action, success, fail, interact, sit/ngủ),
                  cùng sprite sheet tổng {joy,mia,botty}-sheet.png + .json dùng ngay được cho Phaser 3
  assets/faces/   12 biểu cảm khuôn mặt mỗi nhân vật
```

## API chính (GDD mục 7.4)

| Phương thức | Đường dẫn | Chức năng |
|---|---|---|
| POST | /api/v1/auth/register, /auth/login, /auth/logout | Tài khoản phụ huynh/giáo viên |
| GET | /api/v1/auth/me | Tài khoản + danh sách hồ sơ trẻ |
| POST/PATCH/DELETE | /api/v1/players[/:id] | Tạo, sửa, xóa hồ sơ (biệt danh, nhân vật, ngôn ngữ, PIN) |
| GET | /api/v1/courses | Thế giới, bài học, mini-game |
| GET | /api/v1/lessons/:id?player= | Chi tiết bài (kiểm tra mở khóa trên server) |
| POST | /api/v1/attempts | Bắt đầu lượt chơi, nhận `attempt_id` |
| POST | /api/v1/attempts/:id/finish | Gửi kết quả; server tự tính WPM, sao, XP, xu, huy hiệu |
| GET | /api/v1/progress, /statistics?player= | Tiến độ, thống kê, lỗi theo phím |
| GET | /api/v1/leaderboard?period=week\|month\|all | Bảng xếp hạng theo biệt danh |
| GET/PUT/POST | /api/v1/admin/... | CMS: sửa bài, xuất/nhập JSON, thống kê |

## Những điểm theo đề án

- **Server không tin điểm do trình duyệt gửi** (GDD 9.2): XP, xu, sao, huy hiệu đều do server tính;
  thời lượng được đối chiếu với giờ bắt đầu lượt chơi trên server; kết quả vô lý (trên 220 WPM,
  số ký tự quá lớn) bị từ chối; gửi lại cùng `attempt_id` không cộng thưởng lần hai (idempotency).
- **Tiếng Việt** (GDD 5.3): chỉ chấm chữ đã xác nhận sau IME composition, chuẩn hóa NFC; trong lúc
  Telex/VNI đang ghép dấu (ví dụ `đuo` → `được`), so theo chữ gốc nên không báo lỗi oan.
  Bài luyện phím vật lý (thế giới 1–2) nhắc tắt bộ gõ tiếng Việt.
- **Bảo vệ trẻ em** (GDD 9.1): một tài khoản phụ huynh quản lý tối đa 12 hồ sơ; bảng xếp hạng chỉ
  hiện biệt danh; không có chat; mật khẩu và PIN được băm bằng bcrypt; xóa hồ sơ là xóa hết dữ liệu.
- **Độ khó thích ứng** (GDD 6.5): sau mỗi lượt, server xét độ chính xác 3 lượt gần nhất để gợi ý
  chậm lại, giữ nhịp, sang bài mới hoặc lên cấp. Trang Hồ sơ có bản đồ phím hay sai và nút
  *Luyện phím yếu* tạo bài riêng từ các phím đó.
- **Ba chế độ** Kids / Student / Pro dùng chung một hồ sơ năng lực, chỉ đổi tốc độ mục tiêu và nhịp game.

## Giới hạn hiện tại

- Mã PIN hồ sơ là khóa tiện lợi trong gia đình, không thay thế mật khẩu tài khoản.
- Giới hạn tần suất yêu cầu đang lưu trong bộ nhớ của một tiến trình. Khi chạy nhiều tiến trình
  hoặc nhiều máy, nên chuyển sang Redis như đề án đề xuất.
- Sprite nhân vật được cắt tự động từ ảnh "Sprite Sheet Nhân Vật Game" (mỗi khung gốc chỉ khoảng 30×50 px),
  phóng to 4 lần bằng Real-ESRGAN rồi tách nền. Hiển thị tốt ở cỡ trong game; khi in to hoặc làm
  poster nên dùng bản vẽ gốc độ phân giải cao. Ảnh mẫu vẽ 7 khung cho các hàng ghi "(8)", nên dải
  Đứng/Đi/Chạy có 7 khung.
- Đồ họa cảnh game dựng bằng SVG/CSS, chưa dùng Phaser 3 hay Spine.
  Game SDK (`js/games.js`) tách riêng, nên có thể thay từng game bằng bản Phaser sau này
  mà không phải sửa Typing Core và server.
- Gói Premium/Family/School và thanh toán chưa làm (ngoài phạm vi MVP).
