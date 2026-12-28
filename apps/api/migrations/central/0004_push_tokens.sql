-- Central migration 0004: Expo push tokens (D-119, BR-PSH-01..12)

CREATE TABLE push_tokens (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  token        TEXT    NOT NULL UNIQUE,
  device_label TEXT,
  created_at   TEXT    NOT NULL,
  last_seen_at TEXT    NOT NULL,
  disabled_at  TEXT
);
CREATE INDEX push_tokens_user ON push_tokens(user_id);
