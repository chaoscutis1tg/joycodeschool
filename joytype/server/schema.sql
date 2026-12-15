CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'parent',
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS player_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname VARCHAR(24) NOT NULL,
  character_code VARCHAR(20) NOT NULL DEFAULT 'joy',
  pet VARCHAR(20) NOT NULL DEFAULT 'cat',
  pets_owned TEXT NOT NULL DEFAULT '["cat"]',
  lang VARCHAR(5) NOT NULL DEFAULT 'vi',
  accent INTEGER NOT NULL DEFAULT 1,
  mode VARCHAR(10) NOT NULL DEFAULT 'kids',
  sound INTEGER NOT NULL DEFAULT 1,
  unlock_all INTEGER NOT NULL DEFAULT 0,
  pin_hash VARCHAR(100),
  xp INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_players_user ON player_profiles(user_id);

CREATE TABLE IF NOT EXISTS worlds (
  id INTEGER PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name_vi VARCHAR(80) NOT NULL,
  name_en VARCHAR(80) NOT NULL,
  level VARCHAR(20) NOT NULL,
  description VARCHAR(200) NOT NULL,
  color VARCHAR(10) NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mini_games (
  code VARCHAR(10) PRIMARY KEY,
  name_vi VARCHAR(80) NOT NULL,
  name_en VARCHAR(80) NOT NULL,
  skill VARCHAR(80) NOT NULL,
  input_mode VARCHAR(10) NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id VARCHAR(10) PRIMARY KEY,
  world_id INTEGER NOT NULL REFERENCES worlds(id),
  num INTEGER NOT NULL,
  title_vi VARCHAR(120) NOT NULL,
  title_en VARCHAR(120) NOT NULL,
  game VARCHAR(10) NOT NULL REFERENCES mini_games(code),
  input_mode VARCHAR(10) NOT NULL,
  new_keys VARCHAR(40) NOT NULL DEFAULT '',
  goal VARCHAR(240) NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  target_wpm INTEGER NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at BIGINT NOT NULL,
  UNIQUE (world_id, num)
);

CREATE TABLE IF NOT EXISTS player_progress (
  player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
  lesson_id VARCHAR(10) NOT NULL REFERENCES lessons(id),
  stars INTEGER NOT NULL DEFAULT 0,
  best_wpm INTEGER NOT NULL DEFAULT 0,
  best_acc INTEGER NOT NULL DEFAULT 0,
  plays INTEGER NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (player_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS typing_attempts (
  id VARCHAR(40) PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
  lesson_id VARCHAR(10),
  game VARCHAR(10) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'started',
  started_at BIGINT NOT NULL,
  finished_at BIGINT,
  duration_ms INTEGER,
  correct_chars INTEGER,
  errors INTEGER,
  wpm INTEGER,
  net_wpm INTEGER,
  accuracy INTEGER,
  stars INTEGER,
  xp INTEGER,
  coins INTEGER,
  won INTEGER,
  result_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_attempts_player_time ON typing_attempts(player_id, finished_at);
CREATE INDEX IF NOT EXISTS idx_attempts_time ON typing_attempts(finished_at);

CREATE TABLE IF NOT EXISTS typing_errors (
  player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
  key_code VARCHAR(12) NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, key_code)
);

CREATE TABLE IF NOT EXISTS player_daily_stats (
  player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
  day VARCHAR(10) NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, day)
);

CREATE TABLE IF NOT EXISTS player_rewards (
  player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
  reward_code VARCHAR(30) NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (player_id, reward_code)
);
