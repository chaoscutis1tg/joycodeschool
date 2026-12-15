// Lớp truy cập dữ liệu dùng chung cho SQLite (mặc định) và PostgreSQL (khi có DATABASE_URL).
// Câu SQL viết với dấu ? ; với PostgreSQL sẽ được đổi thành $1, $2...
const path = require('path');
const fs = require('fs');

const isPg = !!process.env.DATABASE_URL;
let pool = null;
let sqlite = null;

function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + (++i));
}

async function init() {
  if (isPg) {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
      max: Number(process.env.PG_POOL_MAX || 10),
    });
    await pool.query('SELECT 1');
  } else {
    const Database = require('better-sqlite3');
    const file = process.env.SQLITE_FILE || path.join(__dirname, '..', 'data', 'joytype.db');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    sqlite = new Database(file);
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma('busy_timeout = 5000');
  }
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const stmts = schema.split(/;\s*\n/).map(s => s.trim()).filter(Boolean);
  for (let s of stmts) {
    if (isPg) s = s.replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g, 'SERIAL PRIMARY KEY');
    await exec(s);
  }
}

async function exec(sql) {
  if (isPg) return pool.query(sql);
  return sqlite.exec(sql);
}

async function all(sql, params = []) {
  if (isPg) return (await pool.query(toPg(sql), params)).rows;
  return sqlite.prepare(sql).all(...params);
}

async function get(sql, params = []) {
  if (isPg) return (await pool.query(toPg(sql), params)).rows[0];
  return sqlite.prepare(sql).get(...params);
}

async function run(sql, params = []) {
  if (isPg) {
    const r = await pool.query(toPg(sql), params);
    return { changes: r.rowCount, rows: r.rows };
  }
  const st = sqlite.prepare(sql);
  if (/\bRETURNING\b/i.test(sql)) {
    const rows = st.all(...params);
    return { changes: rows.length, rows };
  }
  const r = st.run(...params);
  return { changes: r.changes, rows: [] };
}

// Giao dịch: fn nhận một đối tượng có all/get/run chạy trên cùng kết nối.
async function tx(fn) {
  if (isPg) {
    const client = await pool.connect();
    const q = {
      all: async (s, p = []) => (await client.query(toPg(s), p)).rows,
      get: async (s, p = []) => (await client.query(toPg(s), p)).rows[0],
      run: async (s, p = []) => { const r = await client.query(toPg(s), p); return { changes: r.rowCount, rows: r.rows }; },
    };
    try {
      await client.query('BEGIN');
      const out = await fn(q);
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
  // better-sqlite3 là đồng bộ, nên BEGIN/COMMIT thủ công vẫn an toàn trong một tiến trình.
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    const out = await fn({ all, get, run });
    sqlite.exec('COMMIT');
    return out;
  } catch (e) {
    sqlite.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { init, all, get, run, tx, isPg };
