'use strict';
// Đặt lại mật khẩu cho một tài khoản (dùng khi quên mật khẩu admin).
// Cách dùng:  node server/reset-password.js admin MatKhauMoi
require('./env');
const { db } = require('./db');
const A = require('./auth');
const [user = 'admin', pw] = process.argv.slice(2);
if (!pw || pw.length < 6) { console.log('Cách dùng: node server/reset-password.js <tên đăng nhập> <mật khẩu mới, ít nhất 6 ký tự>'); process.exit(1); }
const r = db.prepare('UPDATE users SET password_hash=? WHERE username=?').run(A.hashPassword(pw), user.trim().toLowerCase());
if (!r.changes) { console.log('Không có tài khoản:', user); console.log('Các tài khoản quản trị:', db.prepare("SELECT username FROM users WHERE role='admin'").all().map(x => x.username).join(', ') || '(chưa có – hãy chạy npm run seed)'); process.exit(1); }
try { db.prepare('UPDATE users SET must_change_password=0 WHERE username=?').run(user.trim().toLowerCase()); } catch (_) { /* cột có thể không có */ }
console.log(`✔ Đã đặt mật khẩu mới cho “${user}”. Khởi động lại không cần thiết.`);
