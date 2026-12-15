// Nạp thế giới, mini-game và 120 bài học vào database.
// Chạy tự động khi server khởi động lần đầu. Chạy tay: npm run seed  (thêm --force để ghi đè nội dung bài học đã sửa).
const db = require('./db');
const { WORLDS, GAMES, allLessons } = require('./curriculum');

async function seed({ force = false } = {}) {
  for (const w of WORLDS) {
    await db.run(`INSERT INTO worlds (id, code, name_vi, name_en, level, description, color, sort_order) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT (id) DO UPDATE SET name_vi=excluded.name_vi, name_en=excluded.name_en, level=excluded.level, description=excluded.description, color=excluded.color`,
      [w.id, w.code, w.name_vi, w.name_en, w.level, w.description, w.color, w.id]);
  }
  for (const g of GAMES) {
    await db.run(`INSERT INTO mini_games (code, name_vi, name_en, skill, input_mode) VALUES (?,?,?,?,?)
      ON CONFLICT (code) DO UPDATE SET name_vi=excluded.name_vi, name_en=excluded.name_en, skill=excluded.skill, input_mode=excluded.input_mode`,
      [g.code, g.name_vi, g.name_en, g.skill, g.input_mode]);
  }
  const existing = await db.get('SELECT COUNT(*) AS n FROM lessons');
  if (Number(existing.n) > 0 && !force) return { lessons: Number(existing.n), seeded: false };
  const now = Date.now();
  for (const L of allLessons()) {
    const sql = `INSERT INTO lessons (id, world_id, num, title_vi, title_en, game, input_mode, new_keys, goal, content, target_wpm, published, version, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,1,1,?)
      ON CONFLICT (id) DO ${force ? `UPDATE SET title_vi=excluded.title_vi, title_en=excluded.title_en, game=excluded.game, input_mode=excluded.input_mode,
      new_keys=excluded.new_keys, goal=excluded.goal, content=excluded.content, target_wpm=excluded.target_wpm, updated_at=excluded.updated_at` : 'NOTHING'}`;
    await db.run(sql, [L.id, L.world_id, L.num, L.title_vi, L.title_en, L.game, L.input_mode, L.new_keys, L.goal, JSON.stringify(L.content), L.target_wpm, now]);
  }
  return { lessons: 120, seeded: true };
}

module.exports = seed;

if (require.main === module) {
  require('dotenv').config();
  (async () => {
    await db.init();
    const r = await seed({ force: process.argv.includes('--force') });
    console.log('Seed xong:', r);
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
}
