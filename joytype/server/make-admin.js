// Cấp quyền quản trị cho một tài khoản: npm run make-admin -- email@vidu.com
require('dotenv').config();
const db = require('./db');
(async () => {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) { console.log('Cách dùng: npm run make-admin -- email@vidu.com'); process.exit(1); }
  await db.init();
  const r = await db.run("UPDATE users SET role='admin' WHERE email=?", [email]);
  console.log(r.changes ? `Đã cấp quyền admin cho ${email}` : `Không tìm thấy tài khoản ${email}`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
