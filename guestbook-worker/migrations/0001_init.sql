CREATE TABLE IF NOT EXISTS drawings (
  id         TEXT PRIMARY KEY CHECK (length(id) = 36),
  title      TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 40),
  approved   INTEGER NOT NULL DEFAULT 0 CHECK (approved IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ip_hash    TEXT NOT NULL                       -- IP가 아니라 비밀 값과 섞은 SHA-256
);
CREATE INDEX IF NOT EXISTS drawings_public ON drawings (approved, created_at DESC);

-- k: IP 해시 또는 전체 합계용 '*'
CREATE TABLE IF NOT EXISTS quota (
  k   TEXT NOT NULL,
  day TEXT NOT NULL,
  n   INTEGER NOT NULL,
  PRIMARY KEY (k, day)
);
