-- Central database migration 0006: emailed sign-in codes (D-131)

CREATE TABLE login_codes (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  salt       TEXT    NOT NULL,
  code_hash  TEXT    NOT NULL,
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL,
  tries      INTEGER NOT NULL DEFAULT 0,
  used_at    TEXT
);
CREATE INDEX login_codes_user ON login_codes(user_id, created_at);
