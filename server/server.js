'use strict';
require('./env');
// JOYCODER GAME STUDIO – máy chủ bản demo
// Chạy:  npm start   (mặc định cổng 3000, đổi bằng biến PORT)
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { loadUser } = require('./auth');

const app = express();
const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const NM = path.join(ROOT, 'node_modules');

app.disable('x-powered-by');
// Số tầng proxy đứng trước Node: 1 = chỉ nginx; 2 = Cloudflare + nginx (để lấy đúng IP học sinh khi giới hạn lượt)
app.set('trust proxy', Number(process.env.TRUST_PROXY || 1));

// Header bảo mật cơ bản. Không bật COOP/COEP để YouTube nhúng được (xem mục 6.9 đề án):
// nút Dừng dùng cách hủy Worker thay cho SharedArrayBuffer.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(cookieParser());
app.use(loadUser);
// Quản trị viên được gửi dữ liệu lớn hơn (bộ test Lôi Đài có thể vài MB); người khác giữ giới hạn 3 MB
const bigJson = express.json({ limit: '24mb' });
app.use('/api/admin', (req, res, next) => (req.user && req.user.role === 'admin' ? bigJson(req, res, next) : next()));
app.use(express.json({ limit: '3mb' }));
const track = require('./track');
app.use(track.middleware);

// ---------- API ----------
app.use('/api', track.router);
app.use('/api', require('./arena').router);
app.use('/api', require('./routes-public').router);
app.use('/api', require('./routes-learn').router);
app.use('/api', require('./cpp-build').router);
app.use('/api', require('./ai').router);
app.use('/api/admin', require('./routes-admin').router);
app.use('/api', (req, res) => res.status(404).json({ error: 'Không có API này.' }));

// ---------- Thư viện tự host (không phụ thuộc CDN – phòng máy chặn mạng ngoài vẫn chạy) ----------
const longCache = { maxAge: '30d', immutable: true };
app.use('/vendor/blockly', express.static(path.join(NM, 'blockly'), longCache));
app.use('/vendor/codemirror', express.static(path.join(NM, 'codemirror'), longCache));
app.use('/vendor/pyodide', express.static(path.join(NM, 'pyodide'), {
  ...longCache,
  setHeaders: (res, p) => { if (p.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm'); },
}));

// ---------- Trang ----------
// maxAge 0 + ETag: trình duyệt luôn kiểm tra bản mới (tránh lỗi trộn file cũ/mới sau khi cập nhật web)
app.use(express.static(PUB, { maxAge: 0, etag: true, extensions: ['html'], setHeaders: res => res.setHeader('Cache-Control', 'no-cache') }));
const page = name => (req, res) => res.sendFile(path.join(PUB, name));
app.get('/', page('index.html'));
app.get('/thu-code', page('studio.html'));
app.get('/san-khau', page('stage.html'));
app.get('/dang-nhap', page('login.html'));
app.get('/cua-toi', page('my.html'));
app.get('/quan-tri', page('admin.html'));
app.get('/khoa-hoc', (req, res) => res.redirect('/#khoa-hoc'));
app.get('/dang-ky', page('register.html'));
app.get('/loi-dai', page('arena-list.html'));
app.get('/loi-dai/:slug', page('arena.html'));
app.get('/loi-dai/:slug/:pid', page('arena-problem.html'));
app.get('/khoa-hoc/:slug', page('course.html'));
app.get('/hoc/:slug/:lessonId', page('learn.html'));

app.use((req, res) => res.status(404).sendFile(path.join(PUB, '404.html')));

app.use((err, req, res, _next) => {
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Dữ liệu quá lớn (tối đa 3 MB). Hãy bớt hình ảnh hoặc code thừa.' });
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) return res.status(400).json({ error: 'Dữ liệu gửi lên không hợp lệ.' });
  console.error(err);
  if (req.path.startsWith('/api')) return res.status(500).json({ error: 'Lỗi máy chủ. Vui lòng thử lại.' });
  res.status(500).send('Lỗi máy chủ');
});

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
if (require.main === module) {
  app.listen(PORT, HOST, () => console.log(`JOYCODER đang chạy tại http://${HOST}:${PORT}`));
}
module.exports = app;
