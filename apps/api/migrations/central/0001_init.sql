-- Central database schema (docs/03-data-model.md §2)

CREATE TABLE wa_senders (
  id                   INTEGER PRIMARY KEY,
  label                TEXT    NOT NULL,
  phone                TEXT,
  status               TEXT    NOT NULL DEFAULT 'unlinked'
                       CHECK (status IN ('unlinked','pairing','connected','disconnected','logged_out')),
  desired              TEXT    NOT NULL DEFAULT 'idle'
                       CHECK (desired IN ('idle','link','logout')),
  link_method          TEXT    CHECK (link_method IN ('qr','code')),
  link_phone           TEXT,
  qr_payload           TEXT,
  pairing_code         TEXT,
  link_expires_at      TEXT,
  last_seen_at         TEXT,
  connected_at         TEXT,
  last_error           TEXT,
  per_hour             INTEGER NOT NULL DEFAULT 30   CHECK (per_hour BETWEEN 1 AND 200),
  per_day              INTEGER NOT NULL DEFAULT 150  CHECK (per_day BETWEEN 1 AND 1000),
  adds_per_day         INTEGER NOT NULL DEFAULT 20   CHECK (adds_per_day BETWEEN 0 AND 200),
  gap_min_s            INTEGER NOT NULL DEFAULT 10   CHECK (gap_min_s >= 3),
  gap_max_s            INTEGER NOT NULL DEFAULT 30   CHECK (gap_max_s >= gap_min_s),
  send_from_min        INTEGER NOT NULL DEFAULT 480  CHECK (send_from_min BETWEEN 0 AND 1439),
  send_to_min          INTEGER NOT NULL DEFAULT 1260 CHECK (send_to_min BETWEEN 1 AND 1440),
  autopause_failures   INTEGER NOT NULL DEFAULT 5    CHECK (autopause_failures BETWEEN 1 AND 50),
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  paused               INTEGER NOT NULL DEFAULT 0    CHECK (paused IN (0,1)),
  paused_reason        TEXT    CHECK (paused_reason IN ('manual','failures','logged_out')),
  created_at           TEXT    NOT NULL,
  CHECK (send_to_min > send_from_min)
);

CREATE TABLE branches (
  id           INTEGER PRIMARY KEY,
  slug         TEXT    NOT NULL UNIQUE,
  name         TEXT    NOT NULL,
  code_prefix  TEXT    NOT NULL UNIQUE,
  db_binding   TEXT    NOT NULL UNIQUE,
  r2_binding   TEXT    NOT NULL UNIQUE,
  wa_sender_id INTEGER REFERENCES wa_senders(id),
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at   TEXT    NOT NULL
);

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  email         TEXT    NOT NULL UNIQUE,
  name          TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('super_admin','staff','instructor','vehicle_incharge')),
  branch_id     INTEGER REFERENCES branches(id),
  staff_id      INTEGER,
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  picture_url   TEXT,
  last_login_at TEXT,
  created_at    TEXT    NOT NULL,
  created_by    INTEGER,
  CHECK ((role = 'super_admin' AND branch_id IS NULL) OR (role <> 'super_admin' AND branch_id IS NOT NULL)),
  CHECK (role NOT IN ('instructor','vehicle_incharge') OR staff_id IS NOT NULL)
);
CREATE INDEX users_branch ON users(branch_id);

CREATE TABLE sessions (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  token_hash   TEXT    NOT NULL UNIQUE,
  client       TEXT    NOT NULL CHECK (client IN ('web','desktop','android')),
  user_agent   TEXT,
  created_at   TEXT    NOT NULL,
  last_seen_at TEXT    NOT NULL,
  expires_at   TEXT    NOT NULL,
  revoked_at   TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE desktop_handoffs (
  code_hash  TEXT PRIMARY KEY,
  state_hash TEXT NOT NULL,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);

CREATE TABLE wa_send_counts (
  sender_id INTEGER NOT NULL REFERENCES wa_senders(id),
  day       TEXT    NOT NULL,
  hour      INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  count     INTEGER NOT NULL DEFAULT 0,
  adds      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (sender_id, day, hour)
) WITHOUT ROWID;

CREATE TABLE admin_audit_log (
  id          INTEGER PRIMARY KEY,
  at          TEXT    NOT NULL,
  actor_id    INTEGER,
  actor_name  TEXT    NOT NULL,
  action      TEXT    NOT NULL,
  entity      TEXT    NOT NULL,
  entity_id   INTEGER,
  summary     TEXT    NOT NULL,
  before_json TEXT,
  after_json  TEXT
);
CREATE INDEX admin_audit_at ON admin_audit_log(at);

CREATE TABLE system_kv (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
