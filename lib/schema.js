// Cấu trúc cơ sở dữ liệu (PostgreSQL). Tự tạo ở lần chạy đầu tiên; cũng có thể dán vào Neon SQL Editor.
export const SCHEMA = [
`CREATE TABLE IF NOT EXISTS users (
  id          SERIAL PRIMARY KEY,
  username    TEXT UNIQUE,
  email       TEXT UNIQUE,
  name        TEXT NOT NULL,
  pass_hash   TEXT,
  google_sub  TEXT UNIQUE,
  picture     TEXT,
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login  TIMESTAMPTZ
)`,
`CREATE TABLE IF NOT EXISTS bookings (
  id            SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  village_id    TEXT NOT NULL,
  workshop_id   TEXT NOT NULL,
  workshop_name TEXT NOT NULL,
  price         INT NOT NULL DEFAULT 0,
  date          DATE NOT NULL,
  slot          TEXT NOT NULL,
  guests        INT NOT NULL CHECK (guests BETWEEN 1 AND 500),
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL,
  note          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected','cancelled')),
  reply         TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings (user_id, created_at DESC)`,
`CREATE INDEX IF NOT EXISTS bookings_slot_idx ON bookings (workshop_id, date, slot)`,
`CREATE TABLE IF NOT EXISTS reviews (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  village_id TEXT NOT NULL,
  stars      INT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  text       TEXT NOT NULL,
  reply      TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS reviews_village_idx ON reviews (village_id, created_at DESC)`,
`CREATE TABLE IF NOT EXISTS questions (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  village_id TEXT NOT NULL,
  text       TEXT NOT NULL,
  answer     TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS questions_village_idx ON questions (village_id, created_at DESC)`,
`CREATE TABLE IF NOT EXISTS posts (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  village_id TEXT NOT NULL,
  text       TEXT NOT NULL,
  img        TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS post_likes (
  post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
)`,
`CREATE TABLE IF NOT EXISTS post_comments (
  id         SERIAL PRIMARY KEY,
  post_id    INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS events (
  id          SERIAL PRIMARY KEY,
  village_id  TEXT NOT NULL,
  title       TEXT NOT NULL,
  date        DATE NOT NULL,
  time        TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_by  INT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS events_date_idx ON events (date)`,
`CREATE TABLE IF NOT EXISTS stamps (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  village_id TEXT NOT NULL,
  stamped_on DATE NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY (user_id, village_id)
)`,
`CREATE TABLE IF NOT EXISTS interests (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  village_id TEXT NOT NULL,
  PRIMARY KEY (user_id, village_id)
)`,
`CREATE TABLE IF NOT EXISTS biz (
  village_id TEXT PRIMARY KEY,
  data       JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS views (
  village_id TEXT NOT NULL,
  day        DATE NOT NULL,
  n          INT NOT NULL DEFAULT 0,
  PRIMARY KEY (village_id, day)
)`,
];
