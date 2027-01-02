# 03 · Data model

Three Cloudflare D1 (SQLite) databases:

| Database | Binding | Holds |
|---|---|---|
| `pulikkal-central` | `DB_CENTRAL` | Branches, users, sessions, WhatsApp senders and their limits. No student or money data |
| `pulikkal-branch-pulikkal` | `DB_BRANCH_PULIKKAL` | Everything about the Pulikkal branch |
| `pulikkal-branch-branch2` | `DB_BRANCH_BRANCH2` | Everything about the second branch. Identical schema |

There are no foreign keys between databases. Where a branch row refers to a central user it stores the user's `id` and a copy of the name at that moment.

## 1. Conventions

| Topic | Rule |
|---|---|
| Primary keys | `id INTEGER PRIMARY KEY` (SQLite rowid) |
| `uid` | UUID v4 text, generated in the Worker, `UNIQUE`. Used to refer to a row inside the same batch that creates it and as the public job identifier for the gateway |
| Money | Integer paise, column names end in `_paise` |
| Business dates | `TEXT` `YYYY-MM-DD`, Indian Standard Time |
| Months | `TEXT` `YYYY-MM` |
| Moments | `TEXT` UTC ISO 8601 with `Z`, for example `2026-12-20T04:45:10Z` |
| Times of day | `TEXT` `HH:MM`, 24-hour, IST |
| Booleans | `INTEGER` 0 or 1 with a `CHECK` |
| Enums | `TEXT` with a `CHECK (… IN (…))` |
| Who did it | `created_by INTEGER` (central `users.id`) plus `created_by_name TEXT` copied at write time |
| Phones | 10 digits, no country code, first digit 6 to 9 |
| "Today" in SQL | `date('now', '+330 minutes')` |
| Foreign keys | Declared within a database. `PRAGMA foreign_keys` is on in D1 |

## 2. Central database

```sql
CREATE TABLE wa_senders (
  id                   INTEGER PRIMARY KEY,
  label                TEXT    NOT NULL,                 -- shown to the Super Admin, e.g. 'Pulikkal office number'
  phone                TEXT,                             -- digits with country code, filled by the gateway after linking
  status               TEXT    NOT NULL DEFAULT 'unlinked'
                       CHECK (status IN ('unlinked','pairing','connected','disconnected','logged_out')),
  desired              TEXT    NOT NULL DEFAULT 'idle'   -- what the Super Admin asked the gateway to do next
                       CHECK (desired IN ('idle','link','logout')),
  link_method          TEXT    CHECK (link_method IN ('qr','code')),
  link_phone           TEXT,                             -- number to link when link_method = 'code'
  qr_payload           TEXT,                             -- latest QR string from the gateway
  pairing_code         TEXT,                             -- 8-character code when link_method = 'code'
  link_expires_at      TEXT,
  last_seen_at         TEXT,                             -- last time the gateway reported this sender
  connected_at         TEXT,
  last_error           TEXT,
  per_hour             INTEGER NOT NULL DEFAULT 30   CHECK (per_hour BETWEEN 1 AND 200),
  per_day              INTEGER NOT NULL DEFAULT 150  CHECK (per_day BETWEEN 1 AND 1000),
  adds_per_day         INTEGER NOT NULL DEFAULT 20   CHECK (adds_per_day BETWEEN 0 AND 200),    -- students added to groups directly in one IST day; 0 = never (BR-WA-52)
  gap_min_s            INTEGER NOT NULL DEFAULT 10   CHECK (gap_min_s >= 3),
  gap_max_s            INTEGER NOT NULL DEFAULT 30   CHECK (gap_max_s >= gap_min_s),
  send_from_min        INTEGER NOT NULL DEFAULT 480  CHECK (send_from_min BETWEEN 0 AND 1439),   -- 08:00 IST
  send_to_min          INTEGER NOT NULL DEFAULT 1260 CHECK (send_to_min BETWEEN 1 AND 1440),     -- 21:00 IST
  autopause_failures   INTEGER NOT NULL DEFAULT 5    CHECK (autopause_failures BETWEEN 1 AND 50),
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  paused               INTEGER NOT NULL DEFAULT 0    CHECK (paused IN (0,1)),
  paused_reason        TEXT    CHECK (paused_reason IN ('manual','failures','logged_out')),
  created_at           TEXT    NOT NULL,
  CHECK (send_to_min > send_from_min)
);

CREATE TABLE branches (
  id           INTEGER PRIMARY KEY,
  slug         TEXT    NOT NULL UNIQUE,                  -- 'pulikkal', 'branch2'; used in URLs; 2 to 20 of a-z, 0-9, hyphen
  name         TEXT    NOT NULL,                         -- 'Pulikkal Motor Driving School, Pulikkal'
  code_prefix  TEXT    NOT NULL UNIQUE,                  -- 'PLK', 'PM2'; 2 to 4 uppercase letters or digits starting with a letter (D-063)
  db_binding   TEXT    NOT NULL UNIQUE,                  -- 'DB_BRANCH_PULIKKAL'
  r2_binding   TEXT    NOT NULL UNIQUE,                  -- 'FILES_PULIKKAL'
  wa_sender_id INTEGER REFERENCES wa_senders(id),        -- NULL = this branch sends nothing
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at   TEXT    NOT NULL
);

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  email         TEXT    NOT NULL UNIQUE,                 -- lower case Google email
  name          TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('super_admin','staff','instructor','vehicle_incharge')),   -- vehicle_incharge: D-109
  branch_id     INTEGER REFERENCES branches(id),
  staff_id      INTEGER,                                 -- staff.id in that branch's database; required for instructors and for the Vehicle In-charge; set for every branch login added since D-149, office staff too
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  picture_url   TEXT,
  last_login_at TEXT,
  created_at    TEXT    NOT NULL,
  created_by    INTEGER,
  username        TEXT    UNIQUE,                        -- D-115: the user ID; NULL = none; lower case, 4 to 20 of a-z 0-9 . _
  password_hash   TEXT,                                  -- D-115: 'pbkdf2$100000$<salt_b64>$<hash_b64>'; NULL = no password set
  password_set_at TEXT,
  failed_logins   INTEGER NOT NULL DEFAULT 0,            -- wrong passwords in a row
  locked_until    TEXT,                                  -- password sign-in is refused until this moment (ACCOUNT_LOCKED)
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0,1)),   -- D-121: 1 = the password was set by the Super Admin and the person has not chosen their own yet
  CHECK ((role = 'super_admin' AND branch_id IS NULL) OR (role <> 'super_admin' AND branch_id IS NOT NULL)),
  CHECK (role NOT IN ('instructor','vehicle_incharge') OR staff_id IS NOT NULL)
);
CREATE INDEX users_branch ON users(branch_id);

CREATE TABLE password_resets (                           -- D-115: one row for each reset email
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  token_hash TEXT    NOT NULL UNIQUE,                    -- SHA-256 hex of the token in the emailed link
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL,                           -- created_at + 30 minutes
  used_at    TEXT
);
CREATE INDEX password_resets_user ON password_resets(user_id, created_at);

CREATE TABLE login_codes (                               -- D-131: one row for each emailed sign-in code
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  salt       TEXT    NOT NULL,                           -- random, hex
  code_hash  TEXT    NOT NULL,                           -- SHA-256 hex of salt + the 6 digits; the digits are never stored
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL,                           -- created_at + 10 minutes
  tries      INTEGER NOT NULL DEFAULT 0,                 -- wrong tries; at 5 the code is dead
  used_at    TEXT                                        -- set when used, and when a newer code replaces it
);
CREATE INDEX login_codes_user ON login_codes(user_id, created_at);

CREATE TABLE sessions (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  token_hash   TEXT    NOT NULL UNIQUE,                  -- SHA-256 hex of the session token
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
  code_hash  TEXT PRIMARY KEY,                           -- SHA-256 hex of the hand-off code
  state_hash TEXT NOT NULL,                              -- SHA-256 hex of the shell's random state
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,                              -- created_at + 120 seconds
  used_at    TEXT
);

CREATE TABLE wa_send_counts (
  sender_id INTEGER NOT NULL REFERENCES wa_senders(id),
  day       TEXT    NOT NULL,                            -- IST business date
  hour      INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),   -- IST hour
  count     INTEGER NOT NULL DEFAULT 0,
  adds      INTEGER NOT NULL DEFAULT 0,                  -- `add_member` jobs queued in this hour (BR-WA-52); counted when queued, not when done
  PRIMARY KEY (sender_id, day, hour)
) WITHOUT ROWID;

CREATE TABLE admin_audit_log (
  id          INTEGER PRIMARY KEY,
  at          TEXT    NOT NULL,
  actor_id    INTEGER,
  actor_name  TEXT    NOT NULL,
  action      TEXT    NOT NULL,     -- 'user.create', 'user.deactivate', 'sender.link', 'sender.limits', 'branch.forbidden_attempt', …
  entity      TEXT    NOT NULL,
  entity_id   INTEGER,
  summary     TEXT    NOT NULL,
  before_json TEXT,
  after_json  TEXT
);
CREATE INDEX admin_audit_at ON admin_audit_log(at);

CREATE TABLE system_kv (
  key        TEXT PRIMARY KEY,      -- 'gateway.last_pull_at', 'gateway.version', 'reconcile.last_run', 'groups.auto_check.{slug}' (D-129); the push keys are listed below (D-119)
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE push_tokens (                               -- D-119: one row for each phone that asked for push
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  token        TEXT    NOT NULL UNIQUE,                  -- the Expo push token, 'ExponentPushToken[...]'
  device_label TEXT,                                     -- the phone's name as the app sent it, up to 60 characters
  created_at   TEXT    NOT NULL,
  last_seen_at TEXT    NOT NULL,                         -- last time the phone sent the token (EP-PUSH-01)
  disabled_at  TEXT                                      -- set when Expo answers DeviceNotRegistered; a disabled token is not sent to
);
CREATE INDEX push_tokens_user ON push_tokens(user_id);

CREATE TABLE gateway_auth_state (                        -- D-128: the gateway's WhatsApp login keys, mirrored for a host with no lasting disk
  sender_id  INTEGER NOT NULL REFERENCES wa_senders(id) ON DELETE CASCADE,
  type       TEXT    NOT NULL,                           -- 'creds', or the name of a Baileys signal-key kind
  id         TEXT    NOT NULL,                           -- 'creds' for the creds row; the key's own id otherwise
  value      TEXT    NOT NULL,                           -- ciphertext made in the gateway (AES-256-GCM); the Worker never has the key
  updated_at TEXT    NOT NULL,
  PRIMARY KEY (sender_id, type, id)
);
```

Seed rows (central):

| Table | Rows |
|---|---|
| `branches` | `(1,'pulikkal','Pulikkal Motor Driving School','PLK','DB_BRANCH_PULIKKAL','FILES_PULIKKAL',NULL,1,…)` and `(2,'branch2','Pulikkal Motor Driving School, Branch 2','PM2','DB_BRANCH_BRANCH2','FILES_BRANCH2',NULL,1,…)` |
| `users` | The first Super Admin, inserted by the seed command with the owner's Google email |

**Emailed sign-in code (D-131).** The table `login_codes` is added by `central/0006_login_codes.sql`. It is not a permanent table: rows are deleted by the nightly cleanup when `expires_at` is in the past (`06` BR-WA-61).

**Password sign-in (D-115).** The five password columns of `users` (`username`, `password_hash`, `password_set_at`, `failed_logins`, `locked_until`) and the table `password_resets` are added by `central/0003_password_signin.sql`. SQLite cannot add a `UNIQUE` column with `ALTER TABLE`, so that file adds `username` as a plain column and makes it unique with `CREATE UNIQUE INDEX users_username ON users(username)`. `users.email` stays compulsory. A password is never stored, only `password_hash`; a reset token is never stored, only `token_hash` (`02`, section 6.7). The index of `password_resets` serves the count of "at most 3 emails in an hour for one account". The first Super Admin of the seed command has no user ID and no password: the owner signs in with Google once and sets them. The local test seed gives its sample users the sample password and a user ID (`13`, section 2).

**Starting password (D-121).** `users.must_change_password` is added by the same file, `central/0003_password_signin.sql`, as one more `ALTER TABLE users ADD COLUMN`. It is 1 from the moment the Super Admin sets a person's password (`EP-ADM-05` with `password`, `EP-ADM-06` with `new_password`) until the person chooses their own (`EP-AUTH-10`) or resets by the emailed link (`EP-AUTH-09`), and 0 at every other time. The password is stored in `password_hash` like any other; nothing tells a starting password from another but this column. Every existing user, the first Super Admin and the sample users of the local test seed have 0. The column joined file `0003` while no server had applied that file, so rule 3 of section 7 is kept. If `0003` has been applied on any server before the column is written, the column goes into a new file instead, `central/0005_d121_must_change_password.sql`: the number `0004` belongs to the push table (D-119) whether or not that file exists yet. (That fallback was not needed: the column is in `0003`. The number `0005` now belongs to `central/0005_gateway_auth_state.sql`, D-128; if the fallback file were ever needed after all, it would take the next free number.) `wrangler d1 migrations apply` applies every file whose name is not in its list of applied files (read in the source of wrangler 4.72.0), and the two files do not touch each other, so either may reach a server first.

**Push (D-119).** The table `push_tokens` is added by `central/0004_push_tokens.sql`. It holds no student and no money data, and no branch database gains a table or a column. A token is unique: when a phone sends a token that another user's row holds, the row moves to the user who sent it (`EP-PUSH-01`), so a phone that changed hands never gets the first person's pushes. One user may have several rows, one for each phone. `EP-PUSH-02` deletes the row; rows are deleted, not kept, because a token is an address and not a record. The branch of a push is never stored here: receivers are found when a push is sent, from `users.role`, `users.branch_id` and `users.active` (BR-PSH-05).

The push scan keeps its state in `system_kv`. Every key is written by the scan only:

| Key | Value | Meaning |
|---|---|---|
| `push.cursor.{slug}` | An `audit_log.id` of that branch | The last audit row of the branch the scan has handled. Rows with a higher `id` are new. On the first run it is set to the highest `id` and nothing is sent |
| `push.cursor.central` | An `admin_audit_log.id` | The same for the central rows (a password reset asked for, an account locked) |
| `push.wa.{slug}` | `ok`, `disconnected` or `paused` | The state of the branch's WhatsApp number that was last pushed. A push is sent only when the state changes to `disconnected` or `paused` |
| `push.wa_failed.{slug}` | A business date | The last day a "messages failed" push went out for the branch: at most one a day |
| `push.daily.fees_overdue.{slug}`, `push.daily.tests_tomorrow.{slug}`, `push.daily.vehicle_log.{slug}`, `push.daily.groups_not_joined.{slug}` (D-129) | A business date | The last day that daily item was handled for the branch, whether or not anyone had to be told |
| `push.daily.summary` | A business date | The last day the Super Admin's daily summary went out |

`{slug}` is the branch's slug. The keys hold no personal data.

**Daily check marker (D-129).** `groups.auto_check.{slug}` is not a push key: it holds the business date on which the scheduler last queued the daily "Check who joined" for the branch (BR-WA-64). It is written by the scheduler only, in the same way as the marker of the daily reconcile (BR-WA-61), and is never written when `settings.groups.auto_check` is false.

**Gateway login keys (D-128).** The table `gateway_auth_state` is added by `central/0005_gateway_auth_state.sql`. It is used only when the gateway runs with `STATE_STORE=api` (on Render, whose disk is wiped at every restart; `06`, section 4.3); with the default `disk` it stays empty. One row is one row of a sender's Baileys auth state: the creds row has `type` = `'creds'` and `id` = `'creds'`, and every signal-key row has its kind in `type` and its own id in `id`. `value` is ciphertext: the gateway encrypts it with AES-256-GCM and the key `GATEWAY_STATE_KEY` before it leaves, and the Worker, the database and a backup file never hold that key (`12`, section 5, S10). Only `EP-GW-03` reads the table and only `EP-GW-04` writes it; no user session reaches it. Deleting a sender (`EP-ADM-17`) deletes its rows through the foreign key. It holds no student and no money data, and no branch database gains a table or a column. No audit row is written for it: it is machine data, like `wa_send_counts`.

## 3. Branch database

Every branch database has exactly this schema.

### 3.1 Settings, counters, idempotency

```sql
CREATE TABLE settings (
  key             TEXT PRIMARY KEY,
  value_json      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  updated_by      INTEGER,
  updated_by_name TEXT
);

CREATE TABLE counters (
  name  TEXT PRIMARY KEY,           -- 'student', 'receipt'
  value INTEGER NOT NULL
);

CREATE TABLE idempotency_keys (
  key          TEXT PRIMARY KEY,    -- the Idempotency-Key header
  route        TEXT NOT NULL,       -- endpoint ID, e.g. 'EP-PAY-02'
  user_id      INTEGER NOT NULL,
  ref_uid      TEXT,                -- uid of the row created, when there is exactly one
  summary_json TEXT,                -- stored response for operations that create many rows
  created_at   TEXT NOT NULL
);
```

Setting keys and their JSON shapes:

| Key | Shape (default) | Edited by |
|---|---|---|
| `profile` | `{"name":"Pulikkal Motor Driving School","short_name":"Pulikkal","address":"","phone":""}` (`short_name` is used in WhatsApp group names) | staff, super_admin |
| `class_defaults` | `{"road_classes":25,"ground_classes":5,"hours_per_class":4}` (D-147). `branch/0012` writes each branch's value in this shape: road = the stored `total_classes`, except that a stored 30 becomes road 25 (Karadparamba's 30 already held the 5 ground classes, owner 2027-01-02); ground 5; hours as stored. A value still in the old shape, `{"total_classes":25,"hours_per_class":4}`, is read as road = its `total_classes` and ground 5 | staff, super_admin |
| `licence_classes` | `[{"code":"LMV","label":"LMV (Car)","fee_learning_licence_paise":950000,"fee_learning_paise":700000,"fee_licence_only_paise":350000,"extra_class_fee_paise":50000,"active":true}, …]` defaults below. One fee for each student type (D-090); a type with classes is offered for a class only when its fee is above 0. `extra_class_fee_paise` is the fee for one extra class of a student whose type has classes (BR-CLS-11, D-073). `retest_fee_paise` and `reissue_fee_paise` (D-150) are the class's retest fee and learner's reissue fee (BR-FEE-20); 0 means no price is set. Both may be left out when the value is saved: an item then keeps the two prices stored for its code (0 for a new code), and an item stored before D-150 reads them as 0 | staff, super_admin |
| `payment_qr` | `{"file_key":null}`: the branch's UPI QR picture (BR-FEE-16, D-073) | staff, super_admin |
| `vehicles` | `[]`: the branch's vehicles, for the vehicle log (BR-VEH-01, D-110). Each item is `{"vehicle_no":"KL10AB1234","label":"Swift","fuel":"petrol","active":true}`; `fuel` is `petrol` or `diesel`. The list is empty until the branch types its vehicles. There is no vehicles table | staff, super_admin |
| `paperwork_kinds` | `[{"code":"OWNERSHIP","label":"Ownership change","fee_paise":150000,"active":true}, …]` defaults below: the kinds of paperwork job, each with its standard fee (BR-JOB-01, D-108) | staff, super_admin |
| `fee_reminder` | `{"enabled":true,"days_before":[7,3,1],"send_time":"10:00"}` | super_admin |
| `test_reminder` | `{"enabled":true,"send_time":"18:00"}`: the reminder sent the day before a learner's test and a driving test (BR-WA-63, D-107) | super_admin |
| `safety_class` | `{"default_name":"Road Safety Class","default_place":"","reminders":[{"days_before":1,"time":"18:00"}]}` (one reminder since D-143: with the first message a class sends two by default) | super_admin |
| `welcome` | `{"send_on_enrol":true,"mock_test_link":"https://play.google.com/store/apps/details?id=co.infotura.leads"}` | super_admin |
| `groups` | `{"name_pattern":"{branch} {gender} {month} {year}","auto_check":false}`: `auto_check` switches the daily "Check who joined" (BR-WA-64, D-129; off at first) | super_admin |

Default `licence_classes` (fees are placeholders until the owner gives real ones):

| code | label | Learning + Licence fee | Learning fee | Licence Only fee | Extra class fee |
|---|---|---|---|---|---|
| `LMV` | LMV (Car) | ₹9,500 | ₹7,000 | ₹3,500 | ₹500 |
| `MCWG` | MCWG (Two-wheeler) | ₹6,000 | ₹4,000 | ₹2,800 | ₹300 |
| `LMV_MCWG` | LMV + MCWG | ₹10,500 | ₹8,000 | ₹4,500 | ₹500 |
| `HEAVY` | Heavy / Transport | ₹14,000 | ₹10,000 | ₹6,500 | ₹800 |
| `RENEWAL` | Renewal | not offered (0) | not offered (0) | ₹2,200 | ₹0 (no classes) |

The Learning + Licence fee is the fee that was called "Learning fee" before D-090. The Learning fee (classes alone) is a placeholder the owner has not given yet (`14`, section 14).

Default `paperwork_kinds` (D-108; fees are placeholders until the owner gives real ones):

| code | label | Standard fee |
|---|---|---|
| `OWNERSHIP` | Ownership change | ₹1,500 |
| `RC` | RC work | ₹1,000 |
| `HP` | HP (hypothecation) | ₹1,000 |
| `LIC_RENEWAL` | Licence renewal | ₹800 |
| `BRAKE` | Brake | ₹500 |
| `FITNESS` | Fitness | ₹1,000 |

Rules for setting values (checked by the API when a setting is saved):

| Value | Rule |
|---|---|
| `profile.name` | 2 to 80 characters |
| `profile.short_name` | 2 to 20 characters |
| `profile.phone` | 6 to 15 digits; spaces and a leading `+` allowed (it may be a landline) |
| `profile.address` | Up to 200 characters |
| `class_defaults.road_classes` | 1 to 100 (D-147) |
| `class_defaults.ground_classes` | 0 to 100, and road + ground at most 100 (D-147) |
| `class_defaults.hours_per_class` | 1 to 12 |
| `licence_classes[].code` | 2 to 12 capital letters, digits or underscores; unique; never changed once a student uses it |
| `licence_classes[].label` | 2 to 40 characters |
| `licence_classes[]` fees, including `extra_class_fee_paise`, `retest_fee_paise` and `reissue_fee_paise` (D-150) | 0 to 100,000,000 paise |
| `payment_qr.file_key` | `null`, or a key under `payment_qr/` in the branch's own bucket, uploaded with `EP-FILE-01` (`purpose: payment_qr`) |
| `vehicles[].vehicle_no` | 4 to 12 capital letters and digits, stored upper case without spaces (as BR-TXN-02); unique; never changed once a vehicle log entry uses it. A vehicle is never removed from the list, only switched off |
| `vehicles[].label` | 2 to 40 characters |
| `vehicles[].fuel` | `petrol` or `diesel` |
| `paperwork_kinds[].code` | 2 to 12 capital letters, digits or underscores; unique; never changed once a job uses it. A kind is never removed from the list, only switched off |
| `paperwork_kinds[].label` | 2 to 40 characters |
| `paperwork_kinds[].fee_paise` | 0 to 100,000,000 paise |
| `fee_reminder.days_before` | Whole numbers 0 to 30, at most 5 values, no repeats |
| `fee_reminder.send_time`, `test_reminder.send_time`, reminder `time` | `HH:MM`, inside the sender's sending hours is recommended, not enforced |
| `safety_class.default_name` | 2 to 60 characters |
| `safety_class.reminders` | At most 4; `days_before` 0 to 7 |
| `welcome.mock_test_link` | An `https://` address up to 200 characters, or empty |
| `groups.name_pattern` | Up to 60 characters; must contain `{gender}` (BR-GRP-10) |
| `groups.auto_check` | `true` or `false`. A stored `groups` value that has no `auto_check` (every branch made before D-129) reads as `false`, because the settings read merges the default: no migration and no change to the seed. Saving `groups` without it stores `false` (D-129) |

### 3.2 Staff

```sql
CREATE TABLE staff (
  id                   INTEGER PRIMARY KEY,
  uid                  TEXT    NOT NULL UNIQUE,
  name                 TEXT    NOT NULL,
  phone                TEXT    NOT NULL,
  designation          TEXT    NOT NULL,                 -- free text: 'Instructor', 'Office staff'
  is_instructor        INTEGER NOT NULL DEFAULT 0 CHECK (is_instructor IN (0,1)),
  -- Instructor permissions (BR-STU-18, D-093): changed by the Super Admin only; the defaults of D-136 are below
  can_collect_fees          INTEGER NOT NULL DEFAULT 0 CHECK (can_collect_fees IN (0,1)),
  can_add_extra_classes     INTEGER NOT NULL DEFAULT 0 CHECK (can_add_extra_classes IN (0,1)),
  can_add_learning_licence  INTEGER NOT NULL DEFAULT 0 CHECK (can_add_learning_licence IN (0,1)),
  can_add_learning          INTEGER NOT NULL DEFAULT 0 CHECK (can_add_learning IN (0,1)),
  can_add_licence_only      INTEGER NOT NULL DEFAULT 0 CHECK (can_add_licence_only IN (0,1)),
  monthly_salary_paise INTEGER NOT NULL DEFAULT 0 CHECK (monthly_salary_paise >= 0),
  join_date            TEXT,
  address              TEXT,
  notes                TEXT,
  user_id              INTEGER,                          -- central users.id when this person has a login
  active               INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at           TEXT    NOT NULL,
  created_by           INTEGER NOT NULL,
  created_by_name      TEXT    NOT NULL,
  updated_at           TEXT
);
CREATE UNIQUE INDEX staff_user ON staff(user_id) WHERE user_id IS NOT NULL;
```

**Switch defaults (D-136).** `can_collect_fees`, `can_add_learning_licence`, `can_add_learning` and `can_add_licence_only` are on for an instructor unless the Super Admin switches them off; `can_add_extra_classes` is off until the Super Admin switches it on. The column default stays 0, because SQLite cannot change a default without rebuilding the table: `EP-STF-02` writes the four as 1 on every staff row it creates, `EP-STF-04` never writes them (D-139: turning `is_instructor` off and on keeps what is stored), and branch migration `0010` set them to 1 on every row with `is_instructor` = 1 (section 7, BR-STU-18). The switches count only while `is_instructor` = 1 and `active` = 1.

### 3.3 Students

```sql
CREATE TABLE students (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  code                TEXT    NOT NULL UNIQUE,           -- 'PLK-00042' (section 5)
  category            TEXT    NOT NULL                   -- the student's type (D-090)
                      CHECK (category IN ('learning_licence','learning','licence_only')),
  name                TEXT    NOT NULL,
  whatsapp            TEXT    NOT NULL,                  -- 10 digits
  alt_phone           TEXT,
  gender              TEXT    CHECK (gender IN ('male','female')),   -- NULL only for imported rows
  dob                 TEXT,                              -- asked for when a student is added by hand (D-105); NULL for older and imported rows
  address             TEXT,
  licence_class       TEXT    NOT NULL,                  -- a code from settings.licence_classes
  licence_app_no      TEXT,                              -- needed before the tests (BR-STU-20, D-105)
  stage               TEXT    NOT NULL DEFAULT 'enrolled'
                      CHECK (stage IN ('enrolled','learners_applied','learners_passed','test_scheduled',
                                       'test_failed','test_passed','licence_issued')),
  enrol_date          TEXT    NOT NULL,
  learners_test_date  TEXT,                              -- learner's test date, types with a licence (BR-STU-21, D-106)
  learners_passed_on  TEXT,
  test_date           TEXT,
  licence_no          TEXT,                              -- driving licence number, up to 30 characters (D-091)
  licence_issued_on   TEXT,                              -- date the licence was issued
  instructor_staff_id INTEGER REFERENCES staff(id),     -- D-136: limits nothing; kept from before D-136 and set only by a bulk import (BR-IMP-03); files a past student in a folder (BR-STU-16)
  total_fee_paise     INTEGER NOT NULL CHECK (total_fee_paise >= 0),               -- the fee to pay, after the discount
  discount_paise      INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),      -- BR-FEE-18, D-095
  discount_reason     TEXT,
  paid_paise          INTEGER NOT NULL DEFAULT 0 CHECK (paid_paise >= 0),          -- CACHE, maintained by triggers
  total_classes       INTEGER NOT NULL DEFAULT 0 CHECK (total_classes >= 0),       -- 0 for licence_only
  hours_per_class     INTEGER NOT NULL DEFAULT 0 CHECK (hours_per_class >= 0),
  completed_classes   INTEGER NOT NULL DEFAULT 0 CHECK (completed_classes >= 0),   -- CACHE, maintained by triggers
  ground_total        INTEGER NOT NULL DEFAULT 0                                   -- D-147: the ground part of total_classes
                      CHECK (ground_total BETWEEN 0 AND total_classes),
  ground_completed    INTEGER NOT NULL DEFAULT 0                                   -- D-147: CACHE, the ground part of completed_classes
                      CHECK ((ground_completed BETWEEN 0 AND ground_total)
                         AND ((completed_classes - ground_completed) BETWEEN 0 AND (total_classes - ground_total))),
  wa_blocked          INTEGER NOT NULL DEFAULT 0 CHECK (wa_blocked IN (0,1)),      -- "Do not message"
  wa_invalid          INTEGER NOT NULL DEFAULT 0 CHECK (wa_invalid IN (0,1)),      -- gateway: number not on WhatsApp
  notes               TEXT,
  status              TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  archived_at         TEXT,
  archived_reason     TEXT,
  import_uid          TEXT,
  import_row          INTEGER,
  created_at          TEXT    NOT NULL,
  created_by          INTEGER NOT NULL,
  created_by_name     TEXT    NOT NULL,
  updated_at          TEXT,
  deleting            INTEGER NOT NULL DEFAULT 0 CHECK (deleting IN (0,1)),        -- 1 only inside the batch that deletes the student (D-120, below)
  CHECK (paid_paise <= total_fee_paise),
  CHECK (completed_classes <= total_classes),
  CHECK (category IN ('learning_licence','learning') OR (total_classes = 0 AND completed_classes = 0)),
  CHECK (discount_paise = 0 OR discount_reason IS NOT NULL)
);
CREATE INDEX students_list       ON students(status, category, id);
CREATE INDEX students_name       ON students(name COLLATE NOCASE);
CREATE INDEX students_whatsapp   ON students(whatsapp);
CREATE INDEX students_licence_no ON students(licence_no) WHERE licence_no IS NOT NULL;
CREATE INDEX students_instructor ON students(instructor_staff_id, status);
CREATE INDEX students_test_date  ON students(test_date) WHERE test_date IS NOT NULL AND status = 'active';
CREATE INDEX students_learners_test_date ON students(learners_test_date) WHERE learners_test_date IS NOT NULL AND status = 'active';
CREATE UNIQUE INDEX students_import ON students(import_uid, import_row) WHERE import_uid IS NOT NULL;

CREATE TABLE bulk_imports (
  uid             TEXT PRIMARY KEY,
  category        TEXT    NOT NULL CHECK (category IN ('learning_licence','learning','licence_only')),
  file_name       TEXT    NOT NULL,
  opening         INTEGER NOT NULL DEFAULT 0 CHECK (opening IN (0,1)),   -- 1 = existing students with opening figures
  send_welcome    INTEGER NOT NULL DEFAULT 0 CHECK (send_welcome IN (0,1)),
  total_rows      INTEGER NOT NULL,
  imported_rows   INTEGER NOT NULL DEFAULT 0,
  skipped_rows    INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT    NOT NULL,
  created_by      INTEGER NOT NULL,
  created_by_name TEXT    NOT NULL
);
```

**Road and ground classes (D-147).** `total_classes` and `completed_classes` count all classes of both kinds. `ground_total` and `ground_completed` hold the ground part (H and 8 tracks); road classes are `total_classes − ground_total`, of which `completed_classes − ground_completed` are done. The two columns were added by `branch/0012` with `ALTER TABLE … ADD COLUMN`; their own checks hold the rules between the columns: ground total at most the total, ground done at most the ground total, road done at most the road total. Licence Only has no ground classes because its total is 0.

A past student (BR-STU-15, D-091) is not a stored state. The condition is written once in the student queries: `(category IN ('learning_licence','licence_only') AND stage = 'licence_issued') OR (category = 'learning' AND total_classes > 0 AND completed_classes = total_classes)`. The default student list, every instructor query and the student counts add `NOT (…)`; the Past students list adds the condition itself.

**Deleting a student (D-120, BR-STU-22).** `EP-STU-22` removes a student and every row that points at them in one `db.batch()`, in this order. The rows that refer to others go first, because foreign keys are enforced:

```sql
-- 1  open the five delete triggers for this student, and only when no instructor still holds cash from them
UPDATE students SET deleting = 1
 WHERE id = ?1
   AND NOT EXISTS (SELECT 1 FROM payments p
                    WHERE p.student_id = ?1 AND p.kind = 'payment' AND p.method = 'cash'
                      AND p.collected_by_staff_id IS NOT NULL AND p.voided_at IS NULL
                      AND NOT EXISTS (SELECT 1 FROM cash_handover_items i WHERE i.payment_id = p.id))
   AND NOT EXISTS (SELECT 1 FROM pending_collections c WHERE c.student_id = ?1 AND c.status = 'pending');   -- D-133
-- 2  the student's lines in cash hand-overs; the cash_handovers rows stay, with their amount (3.4)
DELETE FROM cash_handover_items WHERE payment_id IN (SELECT id FROM payments WHERE student_id = ?1);
-- 2a  D-133: the student's decided collection requests (they point at payments, so before step 3); a waiting one blocks the delete
DELETE FROM pending_collections WHERE student_id = ?1;
-- 3  payments and refunds, cancelled ones too
DELETE FROM payments WHERE student_id = ?1;
-- 4
DELETE FROM class_log WHERE student_id = ?1;
-- 5  group membership
DELETE FROM group_members WHERE student_id = ?1;
-- 6  Road Safety Class attendance
DELETE FROM safety_class_attendance WHERE student_id = ?1;
-- 7  messages, sent and waiting; a waiting add_member job carries student_id and goes with them (BR-WA-54)
DELETE FROM wa_outbox WHERE student_id = ?1;
-- 7a D-136: the approved pending_students row the student came from (it points at the student)
DELETE FROM pending_students WHERE student_id = ?1;
-- 8
DELETE FROM students WHERE id = ?1 AND deleting = 1;
-- 9  audit_log row `student.delete`, with student_id = ?1 and the snapshot of 12, section 6.4
```

1. `deleting` is 1 only inside this batch. A batch commits whole or not at all, so the row with `deleting` = 1 is either gone or was never changed: no stored student ever has `deleting` = 1. Nothing else in `apps/api` sets the column.
2. The service checks the cash block and the waiting-request block before the batch and answers `CASH_NOT_HANDED_OVER` or `COLLECTION_PENDING` (D-133). Statement 1 repeats both conditions, so a collection or a request saved between the check and the batch cannot be deleted: `deleting` stays 0, statement 2, 2a or 3 is refused by its trigger and everything rolls back. The service then answers the same error code.
3. The five triggers `payments_no_delete`, `cash_handover_items_no_delete`, `pending_collections_no_delete` (3.4), `class_log_no_delete` (3.5) and `pending_students_no_delete` (below, D-136) let a delete through only for a row whose student has `deleting` = 1. Every other delete is refused as before, also a delete of another student's row inside the same batch.
4. `audit_log.student_id` has no foreign key: the old audit rows and the new one keep the `id` of a student that no longer exists. `audit_log`, `cash_handovers`, `transactions`, `vehicle_logs` and `paperwork_jobs` rows are never deleted, and their triggers do not change.
5. The counters are not touched, so the student code and the receipt numbers are not used again (section 5). After the batch has committed, the service deletes the student's receipt files `receipts/<payment uid>.pdf` from the branch's file bucket (D-138; the uids are read before the batch). A failure there is logged and does not undo the delete. Nothing else is deleted from the file bucket.

**Students added by instructors (D-136, BR-STU-19, BR-STU-23).** A student an instructor adds is not a `students` row until staff or the Super Admin approve it: until then it is one row of `pending_students`, so no query on `students` can see it, and the table `students`, its triggers and its indexes do not change. Branch migration `0010_d136_pending_students.sql`:

```sql
CREATE TABLE pending_students (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  instructor_staff_id INTEGER NOT NULL REFERENCES staff(id),     -- the instructor who added the student
  form_json           TEXT    NOT NULL,                          -- the body of EP-STU-19 as the shared schema accepted it (05 §3, InstructorEnrolForm)
  requested_at        TEXT    NOT NULL,
  status              TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_at          TEXT,
  decided_by_name     TEXT,
  reject_reason       TEXT,
  student_id          INTEGER REFERENCES students(id),           -- the student made by the approval
  CHECK ((status = 'pending'  AND decided_at IS NULL AND decided_by_name IS NULL AND reject_reason IS NULL AND student_id IS NULL)
      OR (status = 'approved' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NULL AND student_id IS NOT NULL)
      OR (status = 'rejected' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NOT NULL AND student_id IS NULL))
);
CREATE INDEX pending_students_status ON pending_students(status, instructor_staff_id);

-- a row changes once: pending -> approved or rejected, and only its decision columns
CREATE TRIGGER pending_students_guard BEFORE UPDATE ON pending_students
BEGIN
  SELECT RAISE(ABORT, 'PENDING_STUDENT_IMMUTABLE')
   WHERE OLD.status <> 'pending' OR NEW.status NOT IN ('approved','rejected')
      OR NEW.id IS NOT OLD.id OR NEW.uid IS NOT OLD.uid OR NEW.instructor_staff_id IS NOT OLD.instructor_staff_id
      OR NEW.form_json IS NOT OLD.form_json OR NEW.requested_at IS NOT OLD.requested_at;
END;
-- never deleted, except the approved row of a student who is deleted whole (D-120, above)
CREATE TRIGGER pending_students_no_delete BEFORE DELETE ON pending_students
BEGIN
  SELECT RAISE(ABORT, 'PENDING_STUDENT_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;
```

- **Request** (`EP-STU-19`): one batch inserts the row with `status` = `pending` and the audit row `student.request` (`entity` `pending_students`, no `student_id`). It touches no other table: no `students` row, no `counters`, no `group_members`, no `wa_outbox`, no `pending_collections`.
- **Approval** (`EP-STU-24`): one `db.batch()`, from the form staff send (the instructor's form with their corrections and the discount): (1) the `student` counter and (2) the `students` row with its code, as `EP-STU-02` writes them (section 5), with `instructor_staff_id` NULL and `created_by` the approver; (3) the group placement and what BR-GRP-04 queues for it; (4) the welcome through `enqueue()` (BR-WA-40); (5) when the instructor took money, a `pending_collections` row (3.4) with this row's `instructor_staff_id` and `requested_at`, the amount, method and reference of `form_json`, and `status` `pending`, with no `payment.collect_request` audit row of its own (the approval's audit row names it); (6) this row set to `approved` with `decided_at`, `decided_by_name` and `student_id`; (7) the audit row `student.create`; (8) the `idempotency_keys` row. The service checks that the row is `pending` before the batch. When two approvals race, statement (6) of the second is refused by `pending_students_guard`, the whole second batch rolls back (no counter step, no second student), and the service answers `WRONG_STATUS`.
- **Rejection** (`EP-STU-25`): one batch sets `rejected` with `decided_at`, `decided_by_name` and `reject_reason`, and inserts the audit row `student.reject` and the idempotency row. Nothing else is written.
- A rejected row, and the approved row of a student who is not deleted, stay for good: with the audit rows they are the record of what the instructor sent, the money they reported taken included.

### 3.4 Payments

```sql
CREATE TABLE payments (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  student_id      INTEGER NOT NULL REFERENCES students(id),
  kind            TEXT    NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment','refund')),
  receipt_no      TEXT    NOT NULL UNIQUE,              -- 'PLK-R-000123' (section 5)
  amount_paise    INTEGER NOT NULL CHECK (amount_paise > 0),
  method          TEXT    NOT NULL CHECK (method IN ('cash','upi','bank','other')),
  reference       TEXT,
  note            TEXT,
  paid_on         TEXT    NOT NULL,
  opening         INTEGER NOT NULL DEFAULT 0 CHECK (opening IN (0,1)),   -- imported opening figure
  created_at      TEXT    NOT NULL,
  created_by      INTEGER NOT NULL,
  created_by_name TEXT    NOT NULL,
  collected_by_staff_id INTEGER REFERENCES staff(id),   -- the instructor who took the fee (BR-FEE-15); NULL when the office recorded it
  voided_at       TEXT,
  voided_by       INTEGER,
  voided_by_name  TEXT,
  void_reason     TEXT,
  CHECK ((voided_at IS NULL) = (void_reason IS NULL)),
  CHECK (collected_by_staff_id IS NULL OR (kind = 'payment' AND opening = 0 AND method IN ('cash','upi')))
);
CREATE INDEX payments_student ON payments(student_id, id);
CREATE INDEX payments_paid_on ON payments(paid_on, id);
CREATE INDEX payments_voided  ON payments(voided_at) WHERE voided_at IS NOT NULL;
CREATE INDEX payments_collected ON payments(collected_by_staff_id, id) WHERE collected_by_staff_id IS NOT NULL;
```

Triggers (payments are never edited, and never deleted except with their whole student, D-120; the cache follows the ledger):

```sql
CREATE TRIGGER payments_guard_insert BEFORE INSERT ON payments
BEGIN
  SELECT RAISE(ABORT, 'STUDENT_ARCHIVED')
   WHERE NEW.kind = 'payment' AND NEW.opening = 0
     AND (SELECT status FROM students WHERE id = NEW.student_id) <> 'active';
  SELECT RAISE(ABORT, 'AMOUNT_EXCEEDS_BALANCE')
   WHERE NEW.kind = 'payment'
     AND NEW.amount_paise > (SELECT total_fee_paise - paid_paise FROM students WHERE id = NEW.student_id);
  SELECT RAISE(ABORT, 'REFUND_EXCEEDS_PAID')
   WHERE NEW.kind = 'refund'
     AND NEW.amount_paise > (SELECT paid_paise FROM students WHERE id = NEW.student_id);
END;

CREATE TRIGGER payments_after_insert AFTER INSERT ON payments
BEGIN
  UPDATE students
     SET paid_paise = paid_paise + CASE NEW.kind WHEN 'payment' THEN NEW.amount_paise ELSE -NEW.amount_paise END
   WHERE id = NEW.student_id;
END;

CREATE TRIGGER payments_guard_update BEFORE UPDATE ON payments
BEGIN
  SELECT RAISE(ABORT, 'PAYMENT_IMMUTABLE')
   WHERE OLD.voided_at IS NOT NULL
      OR NEW.voided_at IS NULL
      OR NEW.uid <> OLD.uid OR NEW.student_id <> OLD.student_id OR NEW.kind <> OLD.kind
      OR NEW.receipt_no <> OLD.receipt_no OR NEW.amount_paise <> OLD.amount_paise
      OR NEW.method <> OLD.method OR NEW.paid_on <> OLD.paid_on OR NEW.opening <> OLD.opening
      OR NEW.created_at <> OLD.created_at OR NEW.created_by <> OLD.created_by
      OR NEW.reference IS NOT OLD.reference OR NEW.note IS NOT OLD.note
      OR NEW.collected_by_staff_id IS NOT OLD.collected_by_staff_id;
  SELECT RAISE(ABORT, 'VOID_WOULD_GO_NEGATIVE')
   WHERE OLD.kind = 'payment'
     AND (SELECT paid_paise FROM students WHERE id = OLD.student_id) < OLD.amount_paise;
  SELECT RAISE(ABORT, 'VOID_WOULD_EXCEED_FEE')
   WHERE OLD.kind = 'refund'
     AND (SELECT paid_paise + OLD.amount_paise > total_fee_paise FROM students WHERE id = OLD.student_id);
END;

CREATE TRIGGER payments_after_void AFTER UPDATE OF voided_at ON payments
WHEN OLD.voided_at IS NULL AND NEW.voided_at IS NOT NULL
BEGIN
  UPDATE students
     SET paid_paise = paid_paise - CASE NEW.kind WHEN 'payment' THEN NEW.amount_paise ELSE -NEW.amount_paise END
   WHERE id = NEW.student_id;
END;

-- D-120: still refused, except for a payment of a student who is being deleted (3.3)
CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments
BEGIN
  SELECT RAISE(ABORT, 'PAYMENT_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;
```

The only update a payment row ever receives is the one that sets the four `void…` columns once. The only delete is the one of 3.3, "Deleting a student": no trigger moves `paid_paise` then, because the student row goes in the same batch.

Collections waiting for approval (BR-FEE-15, BR-FEE-19, D-133). An instructor's collection is first one row here; a `payments` row is written only when staff or the Super Admin approve it. Branch migration `0008_pending_collections.sql`:

```sql
CREATE TABLE pending_collections (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  student_id          INTEGER NOT NULL REFERENCES students(id),
  instructor_staff_id INTEGER NOT NULL REFERENCES staff(id),     -- the instructor who took the money
  amount_paise        INTEGER NOT NULL CHECK (amount_paise >= 100),
  method              TEXT    NOT NULL CHECK (method IN ('cash','upi')),
  reference           TEXT    CHECK (reference IS NULL OR length(reference) <= 60),
  requested_at        TEXT    NOT NULL,
  status              TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_at          TEXT,
  decided_by_name     TEXT,
  reject_reason       TEXT,
  payment_id          INTEGER REFERENCES payments(id),             -- the payment made by the approval
  CHECK ((status = 'pending'  AND decided_at IS NULL AND decided_by_name IS NULL AND reject_reason IS NULL AND payment_id IS NULL)
      OR (status = 'approved' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NULL AND payment_id IS NOT NULL)
      OR (status = 'rejected' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NOT NULL AND payment_id IS NULL))
);
CREATE INDEX pending_collections_status  ON pending_collections(status, id);
CREATE INDEX pending_collections_student ON pending_collections(student_id, status);

-- a row changes once: pending -> approved or rejected, and only its decision columns
CREATE TRIGGER pending_collections_guard BEFORE UPDATE ON pending_collections
BEGIN
  SELECT RAISE(ABORT, 'COLLECTION_IMMUTABLE')
   WHERE OLD.status <> 'pending' OR NEW.status NOT IN ('approved','rejected')
      OR NEW.id IS NOT OLD.id OR NEW.uid IS NOT OLD.uid OR NEW.student_id IS NOT OLD.student_id
      OR NEW.instructor_staff_id IS NOT OLD.instructor_staff_id OR NEW.amount_paise IS NOT OLD.amount_paise
      OR NEW.method IS NOT OLD.method OR NEW.reference IS NOT OLD.reference OR NEW.requested_at IS NOT OLD.requested_at;
END;
-- never deleted, except with the whole student (D-120, 3.3)
CREATE TRIGGER pending_collections_no_delete BEFORE DELETE ON pending_collections
BEGIN
  SELECT RAISE(ABORT, 'COLLECTION_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;
```

- **Request** (`EP-PAY-09`): one batch inserts the row with `status` = `pending` and the audit row `payment.collect_request` (`entity` `pending_collection`). The money taken with a student an instructor added becomes a row here only when staff approve that student, inside the approval's batch and with no `payment.collect_request` row of its own (3.3, D-136). It writes no `payments` row, does not touch `counters`, and inserts no `wa_outbox` row. The service first checks `amount_paise` <= `total_fee_paise` − `paid_paise` − the sum of the student's other `pending` rows, and the insert is `INSERT … SELECT … WHERE` the same condition, so two requests sent at the same moment cannot together pass the balance: when it inserts nothing the request answers `AMOUNT_EXCEEDS_BALANCE` and its idempotency key is removed (D-139).
- **Approval** (`EP-PAY-14`): one `db.batch()`, in this order, every statement guarded by `WHERE status = 'pending'` of the row, so a second approval changes nothing: (1) the receipt counter, as `EP-PAY-02`; (2) the `payments` row (`kind` `payment`, `method` and `reference` of the request, `paid_on` = the business date of the approval, `created_by` the approver, `collected_by_staff_id` = `instructor_staff_id`); the existing triggers move `paid_paise`; (3) for cash, a `cash_handovers` row (`instructor_staff_id`, `amount_paise`, `received_on` = the approval date, `created_by` the approver) and its `cash_handover_items` row, so the cash is never "with the instructor" (BR-FEE-17); (4) the audit row `payment.collect`; (5) the `payment_received` message through `enqueue()` (BR-WA-41); (6) the update to `approved` with `decided_at`, `decided_by_name` and `payment_id`; (7) the `idempotency_keys` row. The balance is checked again before the batch and by statement (2) (`AMOUNT_EXCEEDS_BALANCE`).
- **Rejection** (`EP-PAY-15`): one batch updates the row to `rejected` with `decided_at`, `decided_by_name` and `reject_reason`, and inserts the audit row `payment.collect_reject` and the idempotency row. Nothing else is written, and nothing is sent to the student.
- A row with a payment (`approved`) is never touched again; cancelling that payment later is the ordinary `EP-PAY-05` and does not change this row.

Cash hand-overs (BR-FEE-17, D-073). Since D-133 an approval writes the hand-over itself (above); the "with the instructor" state below exists only for collections recorded before D-133. A cash payment with `collected_by_staff_id` set, not cancelled, and with no `cash_handover_items` row is "with the instructor". A hand-over is a new row; the payment rows are never touched:

```sql
CREATE TABLE cash_handovers (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  instructor_staff_id INTEGER NOT NULL REFERENCES staff(id),
  amount_paise        INTEGER NOT NULL CHECK (amount_paise > 0),   -- the sum of its payments when it was recorded; it stays when a student is deleted (D-120)
  received_on         TEXT    NOT NULL,                             -- business date the office received the cash
  note                TEXT,
  created_at          TEXT    NOT NULL,
  created_by          INTEGER NOT NULL,
  created_by_name     TEXT    NOT NULL
);
CREATE INDEX cash_handovers_instructor ON cash_handovers(instructor_staff_id, id);

CREATE TABLE cash_handover_items (
  handover_id INTEGER NOT NULL REFERENCES cash_handovers(id),
  payment_id  INTEGER NOT NULL UNIQUE REFERENCES payments(id),   -- a payment is handed over once
  PRIMARY KEY (handover_id, payment_id)
);

CREATE TRIGGER cash_handover_items_guard BEFORE INSERT ON cash_handover_items
BEGIN
  SELECT RAISE(ABORT, 'WRONG_STATUS')
   WHERE NOT EXISTS (SELECT 1 FROM payments p, cash_handovers h
                      WHERE p.id = NEW.payment_id AND h.id = NEW.handover_id
                        AND p.method = 'cash' AND p.voided_at IS NULL
                        AND p.collected_by_staff_id = h.instructor_staff_id);
END;
CREATE TRIGGER cash_handovers_no_update BEFORE UPDATE ON cash_handovers BEGIN SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE'); END;
CREATE TRIGGER cash_handovers_no_delete BEFORE DELETE ON cash_handovers BEGIN SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE'); END;
CREATE TRIGGER cash_handover_items_no_update BEFORE UPDATE ON cash_handover_items BEGIN SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE'); END;
-- D-120: still refused, except for the item of a payment whose student is being deleted (3.3)
CREATE TRIGGER cash_handover_items_no_delete BEFORE DELETE ON cash_handover_items
BEGIN
  SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE')
   WHERE COALESCE((SELECT s.deleting FROM payments p JOIN students s ON s.id = p.student_id
                    WHERE p.id = OLD.payment_id), 0) <> 1;
END;
```

The API writes the hand-over row, its items and the audit row in one batch, with `amount_paise` equal to the sum of the items' payments.

When a student is deleted (D-120, 3.3) their items leave the hand-over and the `cash_handovers` row is not touched: the office did receive that cash. Such a hand-over holds more than its remaining items add up to. The difference, `amount_paise` − the sum of the payments still in it, is returned as `CashHandover.deleted_paise` (`05`, section 3) and shown as "Deleted students: ₹X" (BR-FEE-17). It is worked out when read; nothing is stored for it.

### 3.5 Class log

```sql
CREATE TABLE class_log (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  student_id          INTEGER NOT NULL REFERENCES students(id),
  kind                TEXT    NOT NULL CHECK (kind IN ('class','reduce','correction','opening')),
  class_type          TEXT    NOT NULL DEFAULT 'road' CHECK (class_type IN ('road','ground')),  -- D-147, added by branch/0012
  delta               INTEGER NOT NULL CHECK (delta <> 0),
  class_date          TEXT    NOT NULL,
  instructor_staff_id INTEGER REFERENCES staff(id),     -- who taught; NULL for corrections and opening figures
  note                TEXT,
  created_at          TEXT    NOT NULL,
  created_by          INTEGER NOT NULL,
  created_by_name     TEXT    NOT NULL,
  CHECK ((kind = 'class' AND delta = 1) OR (kind = 'reduce' AND delta = -1)
         OR kind = 'correction' OR (kind = 'opening' AND delta > 0)),
  CHECK (kind = 'class' OR kind = 'opening' OR (note IS NOT NULL AND length(trim(note)) >= 5))
);
CREATE INDEX class_log_student ON class_log(student_id, id);
CREATE INDEX class_log_date    ON class_log(class_date, instructor_staff_id);

-- D-147: both triggers as replaced by branch/0012 (each kind has its own cap and the ground cache).
CREATE TRIGGER class_log_guard_insert BEFORE INSERT ON class_log
BEGIN
  SELECT RAISE(ABORT, 'NOT_A_LEARNING_STUDENT')
   WHERE (SELECT category FROM students WHERE id = NEW.student_id) NOT IN ('learning_licence','learning');
  SELECT RAISE(ABORT, 'STUDENT_ARCHIVED')
   WHERE NEW.kind <> 'opening' AND (SELECT status FROM students WHERE id = NEW.student_id) <> 'active';
  SELECT RAISE(ABORT, 'CLASS_COUNT_OUT_OF_RANGE')
   WHERE (SELECT completed_classes + NEW.delta < 0 OR completed_classes + NEW.delta > total_classes
            FROM students WHERE id = NEW.student_id);
  SELECT RAISE(ABORT, 'CLASS_COUNT_OUT_OF_RANGE')
   WHERE NEW.class_type = 'ground'
     AND (SELECT ground_completed + NEW.delta < 0 OR ground_completed + NEW.delta > ground_total
            FROM students WHERE id = NEW.student_id);
  SELECT RAISE(ABORT, 'CLASS_COUNT_OUT_OF_RANGE')
   WHERE NEW.class_type = 'road'
     AND (SELECT (completed_classes - ground_completed) + NEW.delta < 0
              OR (completed_classes - ground_completed) + NEW.delta > total_classes - ground_total
            FROM students WHERE id = NEW.student_id);
END;

CREATE TRIGGER class_log_after_insert AFTER INSERT ON class_log
BEGIN
  UPDATE students
     SET completed_classes = completed_classes + NEW.delta,
         ground_completed  = ground_completed + CASE WHEN NEW.class_type = 'ground' THEN NEW.delta ELSE 0 END
   WHERE id = NEW.student_id;
END;


CREATE TRIGGER class_log_no_update BEFORE UPDATE ON class_log
BEGIN SELECT RAISE(ABORT, 'CLASS_LOG_IMMUTABLE'); END;

-- D-120: still refused, except for a row of a student who is being deleted (3.3)
CREATE TRIGGER class_log_no_delete BEFORE DELETE ON class_log
BEGIN
  SELECT RAISE(ABORT, 'CLASS_LOG_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;
```

### 3.6 Groups

```sql
CREATE TABLE groups (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  name            TEXT    NOT NULL,                     -- also the WhatsApp group subject
  gender          TEXT    NOT NULL CHECK (gender IN ('male','female')),
  start_date      TEXT    NOT NULL,
  end_date        TEXT    NOT NULL,
  wa_status       TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (wa_status IN ('pending','creating','ready','failed','manual')),
  wa_group_jid    TEXT,
  invite_link     TEXT,
  wa_error        TEXT,
  members_checked_at TEXT,                              -- when 'Check who joined' last read the group (BR-GRP-14)
  archived        INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  created_at      TEXT    NOT NULL,
  created_by      INTEGER NOT NULL,
  created_by_name TEXT    NOT NULL,
  CHECK (end_date >= start_date),
  CHECK (wa_status NOT IN ('ready','manual') OR invite_link IS NOT NULL)
);
CREATE INDEX groups_period ON groups(gender, start_date, end_date) WHERE archived = 0;

CREATE TABLE group_members (
  id             INTEGER PRIMARY KEY,
  group_id       INTEGER NOT NULL REFERENCES groups(id),
  student_id     INTEGER NOT NULL UNIQUE REFERENCES students(id),   -- a student is in at most one group
  source         TEXT    NOT NULL CHECK (source IN ('learners_passed','manual','enrolment')),
  added_at       TEXT    NOT NULL,
  added_by       INTEGER NOT NULL,
  added_by_name  TEXT    NOT NULL,
  invite_sent_at TEXT,                                             -- when an invite message was last queued
  wa_added_at    TEXT,                                             -- when the software added the member, or staff marked them as added; NULL = "To add" (BR-GRP-04, BR-GRP-11)
  add_queued_at  TEXT,                                             -- when an `add_member` job was queued and has not ended (BR-GRP-04, BR-WA-54)
  add_error      TEXT    CHECK (add_error IN ('refused','not_admin','failed'))   -- why the last direct add did not add the member
);
CREATE INDEX group_members_group ON group_members(group_id);
```

`wa_status` meanings: `manual` (staff pasted an invite link; every group made from D-113 on). `pending`, `creating`, `ready` and `failed` belong to groups the software created before D-113 and are never set again. `source` = `enrolment` is a member placed when the student was enrolled (BR-GRP-03); `learners_passed` belongs to members placed before D-113; `manual` is a member added by hand or by "Place waiting students" (BR-GRP-15).

**No column for D-129.** A student's `group_state` and the "Wrong group" mark are derived when read (BR-GRP-17): the state from `wa_added_at`, `add_queued_at` and `invite_sent_at` above, the mark from `students.gender` and `groups.gender`. Nothing is stored, so there is no migration for D-129.

### 3.7 Road Safety Class

```sql
CREATE TABLE safety_classes (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  name            TEXT    NOT NULL,
  class_date      TEXT    NOT NULL,
  start_time      TEXT    NOT NULL,                     -- 'HH:MM' IST
  place           TEXT,
  note            TEXT,
  reminders_json  TEXT    NOT NULL,                     -- [{"days_before":1,"time":"18:00"}, …] max 4
  status          TEXT    NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','cancelled','done')),
  change_stamp    INTEGER NOT NULL DEFAULT 0,           -- +1 each time date, time or place changes after a message was queued
  copied_from_id  INTEGER REFERENCES safety_classes(id),
  created_at      TEXT    NOT NULL,
  created_by      INTEGER NOT NULL,
  created_by_name TEXT    NOT NULL,
  updated_at      TEXT
);
CREATE INDEX safety_classes_date ON safety_classes(class_date, status);

CREATE TABLE safety_class_attendance (
  id              INTEGER PRIMARY KEY,
  safety_class_id INTEGER NOT NULL REFERENCES safety_classes(id),
  student_id      INTEGER NOT NULL REFERENCES students(id),
  status          TEXT    NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','present','absent')),
  marked_at       TEXT,
  marked_by       INTEGER,
  marked_by_name  TEXT,
  UNIQUE (safety_class_id, student_id)
);
CREATE INDEX safety_attendance_student ON safety_class_attendance(student_id, status);

-- D-143: the WhatsApp groups a class tells (BR-SAF-10). Rows are only added, never removed.
CREATE TABLE safety_class_groups (
  safety_class_id INTEGER NOT NULL REFERENCES safety_classes(id),
  group_id        INTEGER NOT NULL REFERENCES groups(id),
  created_at      TEXT    NOT NULL,                     -- when the group was linked; a reminder already due then is not sent to it (BR-WA-47)
  PRIMARY KEY (safety_class_id, group_id)
);
```

One attendance row exists for every invited student. A student "has attended" when any of their rows is `present`.

One `safety_class_groups` row exists for every group the class tells on WhatsApp (D-143). A group is never deleted (it is archived), so the row always finds its group. The attendance list and the groups are separate: a student picked one by one is invited without any group, and a group's members who were left out (BR-SAF-02) still read the group's messages.

### 3.8 Money

```sql
CREATE TABLE expense_categories (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL UNIQUE,
  type       TEXT    NOT NULL CHECK (type IN ('expense','income')),
  system_key TEXT    UNIQUE CHECK (system_key IN ('salary','petrol','vehicle','paperwork')),   -- system categories cannot be renamed or switched off; `vehicle` and `paperwork`: D-110, D-108
  active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE transactions (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  type            TEXT    NOT NULL CHECK (type IN ('expense','income')),
  category_id     INTEGER NOT NULL REFERENCES expense_categories(id),
  amount_paise    INTEGER NOT NULL CHECK (amount_paise > 0),
  txn_date        TEXT    NOT NULL,
  method          TEXT    NOT NULL CHECK (method IN ('cash','upi','bank','other')),
  note            TEXT,
  bill_r2_key     TEXT,
  staff_id        INTEGER REFERENCES staff(id),         -- salary rows only
  salary_kind     TEXT    CHECK (salary_kind IN ('salary','advance','bonus')),
  salary_month    TEXT,                                 -- 'YYYY-MM'
  vehicle_no      TEXT,                                 -- petrol rows only, upper case, no spaces
  litres_milli    INTEGER CHECK (litres_milli > 0),     -- litres × 1000
  odometer_km     INTEGER CHECK (odometer_km >= 0),
  station         TEXT,
  vehicle_log_id  INTEGER REFERENCES vehicle_logs(id),     -- set on the rows a vehicle log entry writes (3.11, BR-VEH-03); NULL otherwise
  job_id          INTEGER REFERENCES paperwork_jobs(id),   -- set on the payments of a paperwork job (3.12, BR-JOB-03); NULL otherwise
  created_at      TEXT    NOT NULL,
  created_by      INTEGER NOT NULL,
  created_by_name TEXT    NOT NULL,
  updated_at      TEXT,
  updated_by      INTEGER,
  updated_by_name TEXT,
  voided_at       TEXT,
  voided_by       INTEGER,
  voided_by_name  TEXT,
  void_reason     TEXT,
  CHECK ((salary_kind IS NULL AND staff_id IS NULL AND salary_month IS NULL)
      OR (salary_kind IS NOT NULL AND staff_id IS NOT NULL AND salary_month IS NOT NULL AND type = 'expense')),
  CHECK ((voided_at IS NULL) = (void_reason IS NULL)),
  CHECK (vehicle_log_id IS NULL OR (job_id IS NULL AND salary_kind IS NULL AND type = 'expense')),
  CHECK (job_id IS NULL OR (salary_kind IS NULL AND type = 'income'))
);
CREATE INDEX transactions_date     ON transactions(txn_date, id);
CREATE INDEX transactions_category ON transactions(category_id, txn_date);
CREATE INDEX transactions_salary   ON transactions(staff_id, salary_month) WHERE staff_id IS NOT NULL;
CREATE INDEX transactions_vehicle  ON transactions(vehicle_no, txn_date) WHERE vehicle_no IS NOT NULL;
CREATE INDEX transactions_vehicle_log ON transactions(vehicle_log_id) WHERE vehicle_log_id IS NOT NULL;
CREATE INDEX transactions_job      ON transactions(job_id) WHERE job_id IS NOT NULL;

CREATE TRIGGER transactions_no_delete BEFORE DELETE ON transactions
BEGIN SELECT RAISE(ABORT, 'TRANSACTION_IMMUTABLE'); END;

-- A row linked to a vehicle log entry or a paperwork job is never edited, and no row becomes linked later.
-- The only update a linked row receives is the one that cancels it (D-108, D-110).
CREATE TRIGGER transactions_linked_guard BEFORE UPDATE ON transactions
WHEN OLD.vehicle_log_id IS NOT NULL OR OLD.job_id IS NOT NULL
  OR NEW.vehicle_log_id IS NOT NULL OR NEW.job_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'LINKED_ENTRY')
   WHERE OLD.voided_at IS NOT NULL
      OR NEW.voided_at IS NULL
      OR NEW.vehicle_log_id IS NOT OLD.vehicle_log_id OR NEW.job_id IS NOT OLD.job_id
      OR NEW.uid <> OLD.uid OR NEW.type <> OLD.type OR NEW.category_id <> OLD.category_id
      OR NEW.amount_paise <> OLD.amount_paise OR NEW.txn_date <> OLD.txn_date OR NEW.method <> OLD.method
      OR NEW.note IS NOT OLD.note OR NEW.bill_r2_key IS NOT OLD.bill_r2_key
      OR NEW.vehicle_no IS NOT OLD.vehicle_no OR NEW.litres_milli IS NOT OLD.litres_milli
      OR NEW.odometer_km IS NOT OLD.odometer_km OR NEW.station IS NOT OLD.station
      OR NEW.created_at <> OLD.created_at OR NEW.created_by <> OLD.created_by;
END;

-- A payment of a paperwork job: not on a cancelled job, and never above the job's balance (BR-JOB-03)
CREATE TRIGGER transactions_job_guard BEFORE INSERT ON transactions
WHEN NEW.job_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'WRONG_STATUS')
   WHERE (SELECT status FROM paperwork_jobs WHERE id = NEW.job_id) = 'cancelled';
  SELECT RAISE(ABORT, 'AMOUNT_EXCEEDS_BALANCE')
   WHERE NEW.amount_paise > (SELECT agreed_fee_paise FROM paperwork_jobs WHERE id = NEW.job_id)
                          - (SELECT COALESCE(SUM(amount_paise), 0) FROM transactions
                              WHERE job_id = NEW.job_id AND voided_at IS NULL);
END;

CREATE TABLE salary_months (
  id              INTEGER PRIMARY KEY,
  staff_id        INTEGER NOT NULL REFERENCES staff(id),
  month           TEXT    NOT NULL,                     -- 'YYYY-MM'
  payable_paise   INTEGER NOT NULL CHECK (payable_paise >= 0),
  note            TEXT,                                 -- reason when payable differs from the monthly salary
  updated_at      TEXT    NOT NULL,
  updated_by      INTEGER NOT NULL,
  updated_by_name TEXT    NOT NULL,
  UNIQUE (staff_id, month)
);
```

Salary, advance and bonus payments are rows of `transactions` in the system category `salary`. Petrol is a row in the system category `petrol`. So every rupee that leaves is in `transactions` exactly once.

The same holds for the vehicle log and for paperwork jobs (D-110, D-108). A vehicle log entry (3.11) holds no money: its fuel is a row in the system category `petrol`, and each of its other expenses is a row in the system category `vehicle` ("Vehicle maintenance"), every such row carrying `vehicle_log_id`. A payment of a paperwork job (3.12) is an `income` row in the system category `paperwork`, carrying `job_id`. A row with `vehicle_log_id` or `job_id` is a **linked row**: it is written and cancelled only together with its entry or through its job, never through the general money endpoints (`LINKED_ENTRY`). `transactions` refers to two tables that are written after it in this file; SQLite accepts a reference to a table that is created later in the same migration.

### 3.9 WhatsApp

```sql
CREATE TABLE wa_templates (
  kind            TEXT PRIMARY KEY
                  CHECK (kind IN ('welcome','payment_received','payment_cancelled','refund_issued','fee_reminder',
                                  'group_invite','safety_class_reminder','safety_class_changed','safety_class_cancelled',
                                  'extra_classes','learners_test_reminder','driving_test_reminder')),
  body            TEXT    NOT NULL,
  enabled         INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  updated_at      TEXT    NOT NULL,
  updated_by      INTEGER,
  updated_by_name TEXT
);

CREATE TABLE wa_outbox (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  job             TEXT    NOT NULL DEFAULT 'message' CHECK (job IN ('message','add_member','check_members')),
  template_kind   TEXT    NOT NULL,                     -- a wa_templates.kind, 'announcement', 'add_member' or 'check_members'
  target_type     TEXT    NOT NULL CHECK (target_type IN ('phone','group')),
  target          TEXT    NOT NULL,                     -- 10-digit phone, or a group JID; add_member: the student's phone; check_members: 'none'
  student_id      INTEGER REFERENCES students(id),
  body            TEXT    NOT NULL,                     -- final text; check_members and add_member: the group's JID, or its invite link for a `manual` group
  priority        INTEGER NOT NULL CHECK (priority BETWEEN 1 AND 5),
  send_after      TEXT    NOT NULL,
  expires_at      TEXT,
  status          TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','leased','sent','sent_manual','failed','expired','cancelled','skipped')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  last_error      TEXT,
  lease_token     TEXT,
  leased_at       TEXT,
  sent_at         TEXT,
  delivered_at    TEXT,
  wa_message_id   TEXT,
  dedupe_key      TEXT    NOT NULL UNIQUE,
  related_type    TEXT    CHECK (related_type IN ('payment','student','group','safety_class')),
  related_id      INTEGER,
  attachment_kind TEXT    CHECK (attachment_kind IN ('receipt')),   -- D-134, migration 0009; NULL = text only
  payment_uid     TEXT,                                 -- D-134: the payments.uid whose receipt PDF is attached; set exactly when attachment_kind is set
  created_at      TEXT    NOT NULL,
  created_by      INTEGER,                              -- NULL when queued by the scheduler
  created_by_name TEXT
);
CREATE INDEX wa_outbox_queue   ON wa_outbox(status, priority, send_after, id);
CREATE INDEX wa_outbox_student ON wa_outbox(student_id, id);
CREATE INDEX wa_outbox_created ON wa_outbox(created_at);
```

Status meanings and the allowed moves between them: `06`, BR-WA-12.

**Attachment (D-134).** `attachment_kind` and `payment_uid` are two nullable columns added by branch migration `0009_wa_outbox_attachment.sql` (`ALTER TABLE ADD COLUMN`; no row changes). Only `payment_received` rows set them: `attachment_kind` = `receipt` and `payment_uid` = the `uid` of the payment, written by `enqueue()` in the payment's own batch (`06`, BR-WA-65). `SQLite` cannot check two columns together in an added column, so "both or neither" is kept by `prepareEnqueue` and proved by `T-WA-37`. **The file (D-138).** The PDF the browser makes and uploads with `EP-PAY-16` is kept in the branch's file bucket at `receipts/<payment uid>.pdf` (first upload only); nothing about it is written in D1. `EP-GW-05` serves that object; when it is missing it draws the PDF from the payment, the student and the branch (D-134), and stores nothing. A row whose payment no longer exists (the student was deleted, D-120) goes with the student's other outbox rows.

### 3.10 Audit log

```sql
CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY,
  at          TEXT    NOT NULL,
  actor_id    INTEGER,                                  -- central users.id; NULL for scheduler and gateway
  actor_name  TEXT    NOT NULL,                         -- 'System' for the scheduler
  actor_role  TEXT    NOT NULL CHECK (actor_role IN ('super_admin','staff','instructor','vehicle_incharge','system','gateway')),
  action      TEXT    NOT NULL,                         -- list in 12, section 6
  entity      TEXT    NOT NULL,                         -- table name
  entity_id   INTEGER,
  student_id  INTEGER,                                  -- set when the action concerns one student
  summary     TEXT    NOT NULL,                         -- one English sentence shown in the interface
  before_json TEXT,
  after_json  TEXT,
  client      TEXT    CHECK (client IN ('web','desktop','android'))
);
CREATE INDEX audit_entity  ON audit_log(entity, entity_id, id);
CREATE INDEX audit_student ON audit_log(student_id, id) WHERE student_id IS NOT NULL;
CREATE INDEX audit_at      ON audit_log(at);

CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'AUDIT_IMMUTABLE'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'AUDIT_IMMUTABLE'); END;
```

### 3.11 Vehicle log

One row for each vehicle and day, entered by the Vehicle In-charge (BR-VEH-02, D-110). The row holds no money: the fuel and the other expenses of the entry are rows of `transactions` that carry its `id` in `vehicle_log_id` (3.8).

```sql
CREATE TABLE vehicle_logs (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  log_date        TEXT    NOT NULL,                       -- business date of the run: today or yesterday when entered (BR-VEH-02)
  vehicle_no      TEXT    NOT NULL,                       -- a vehicle_no of settings.vehicles
  driver_staff_id INTEGER NOT NULL REFERENCES staff(id),  -- the staff row of the in-charge who entered it
  start_km        INTEGER NOT NULL CHECK (start_km >= 0),
  end_km          INTEGER NOT NULL,
  fuel            TEXT    NOT NULL CHECK (fuel IN ('petrol','diesel')),   -- copied from the vehicle at entry
  note            TEXT,
  created_at      TEXT    NOT NULL,
  created_by      INTEGER NOT NULL,
  created_by_name TEXT    NOT NULL,
  voided_at       TEXT,
  voided_by       INTEGER,
  voided_by_name  TEXT,
  void_reason     TEXT,
  CHECK (end_km >= start_km),
  CHECK ((voided_at IS NULL) = (void_reason IS NULL))
);
CREATE UNIQUE INDEX vehicle_logs_day    ON vehicle_logs(vehicle_no, log_date) WHERE voided_at IS NULL;   -- one entry for a vehicle and day (BR-VEH-04)
CREATE INDEX        vehicle_logs_date   ON vehicle_logs(log_date, id);
CREATE INDEX        vehicle_logs_driver ON vehicle_logs(driver_staff_id, log_date);

CREATE TRIGGER vehicle_logs_guard_update BEFORE UPDATE ON vehicle_logs
BEGIN
  SELECT RAISE(ABORT, 'VEHICLE_LOG_IMMUTABLE')
   WHERE OLD.voided_at IS NOT NULL
      OR NEW.voided_at IS NULL
      OR NEW.uid <> OLD.uid OR NEW.log_date <> OLD.log_date OR NEW.vehicle_no <> OLD.vehicle_no
      OR NEW.driver_staff_id <> OLD.driver_staff_id OR NEW.start_km <> OLD.start_km OR NEW.end_km <> OLD.end_km
      OR NEW.fuel <> OLD.fuel OR NEW.note IS NOT OLD.note
      OR NEW.created_at <> OLD.created_at OR NEW.created_by <> OLD.created_by;
END;

CREATE TRIGGER vehicle_logs_no_delete BEFORE DELETE ON vehicle_logs
BEGIN SELECT RAISE(ABORT, 'VEHICLE_LOG_IMMUTABLE'); END;
```

The only update a vehicle log row ever receives is the one that sets the four `void…` columns once. The API cancels the entry and all its linked `transactions` rows in one batch (BR-VEH-06). A second entry for the same vehicle and day that is not cancelled fails on the unique index; the API answers `VEHICLE_LOG_EXISTS`.

### 3.12 Paperwork jobs

A register of the vehicle paperwork the school does for customers, who need not be students (BR-JOB-02, D-108). A job row is not a money row: it may be edited, and it is never deleted. Its payments are rows of `transactions` that carry its `id` in `job_id` (3.8); the paid amount and the balance are added up when read and are not stored.

```sql
CREATE TABLE paperwork_jobs (
  id               INTEGER PRIMARY KEY,
  uid              TEXT    NOT NULL UNIQUE,
  customer_name    TEXT    NOT NULL,
  phone            TEXT    NOT NULL,                      -- 10 digits (BR-STU-03)
  vehicle_no       TEXT,                                  -- optional; upper case, no spaces
  kind             TEXT    NOT NULL,                      -- a code from settings.paperwork_kinds
  agreed_fee_paise INTEGER NOT NULL CHECK (agreed_fee_paise >= 0),
  status           TEXT    NOT NULL DEFAULT 'received'
                   CHECK (status IN ('received','submitted','finished','delivered','cancelled')),
  cancel_reason    TEXT,
  received_on      TEXT    NOT NULL,                      -- business date the work was received
  note             TEXT,
  created_at       TEXT    NOT NULL,
  created_by       INTEGER NOT NULL,
  created_by_name  TEXT    NOT NULL,
  updated_at       TEXT,
  updated_by       INTEGER,
  updated_by_name  TEXT,
  CHECK ((status = 'cancelled') = (cancel_reason IS NOT NULL))
);
CREATE INDEX paperwork_jobs_date   ON paperwork_jobs(received_on, id);
CREATE INDEX paperwork_jobs_status ON paperwork_jobs(status, received_on);
CREATE INDEX paperwork_jobs_phone  ON paperwork_jobs(phone);

-- The agreed fee is never lowered below what is paid (BR-JOB-04)
CREATE TRIGGER paperwork_jobs_guard_fee BEFORE UPDATE OF agreed_fee_paise ON paperwork_jobs
BEGIN
  SELECT RAISE(ABORT, 'FEE_BELOW_PAID')
   WHERE NEW.agreed_fee_paise < (SELECT COALESCE(SUM(amount_paise), 0) FROM transactions
                                  WHERE job_id = NEW.id AND voided_at IS NULL);
END;

CREATE TRIGGER paperwork_jobs_no_delete BEFORE DELETE ON paperwork_jobs
BEGIN SELECT RAISE(ABORT, 'JOB_IMMUTABLE'); END;
```

`status` meanings: `received` (the papers are with the school), `submitted` (shown as "Submitted at RTO"), `finished` (the work is done), `delivered` (the customer has the papers back), `cancelled` (with `cancel_reason`). The allowed moves between them: `04`, BR-JOB-05.

## 4. Seed rows (each branch database)

| Table | Rows |
|---|---|
| `counters` | `('student', 0)`, `('receipt', 0)` |
| `settings` | The eleven keys in section 3.1 with their defaults (`vehicles` is an empty list); `profile.name` set per branch |
| `expense_categories` | Expense: Salary (`salary`), Petrol (`petrol`), Vehicle maintenance (`vehicle`, a system category since D-110), Rent, Electricity, Office expenses, Insurance, RTO and government fees, Marketing, Other expense. Income: Other income, Paperwork (`paperwork`, D-108). Twelve rows |
| `wa_templates` | The twelve kinds with the Malayalam default bodies from `06`, section 6, all enabled |

## 5. Generated identifiers

| Identifier | Format | Example | How |
|---|---|---|---|
| Student code | `{code_prefix}-{5 digits}` | `PLK-00042` | Counter `student` |
| Receipt number | `{code_prefix}-R-{6 digits}` | `PLK-R-000123` | Counter `receipt`. Payments and refunds share the sequence |

Numbers are never reused. A cancelled payment keeps its number. The sequence has no gaps because the counter and the row are written in the same batch. A student added by an instructor takes the next code only when staff approve them, in the approval's batch (3.3, D-136), so a rejected one uses no number.

Insert pattern (one `db.batch()`, so it is atomic):

```sql
-- 1
UPDATE counters SET value = value + 1 WHERE name = 'receipt';
-- 2
INSERT INTO payments (uid, student_id, kind, receipt_no, amount_paise, method, reference, note, paid_on,
                      created_at, created_by, created_by_name)
VALUES (?1, ?2, 'payment',
        (SELECT ?3 || '-R-' || printf('%06d', value) FROM counters WHERE name = 'receipt'),
        ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11);
-- 3  the message body was rendered with the literal token §RECEIPT§ where the number goes
INSERT INTO wa_outbox (uid, template_kind, target_type, target, student_id, body, priority, send_after,
                       dedupe_key, related_type, related_id, created_at, created_by, created_by_name)
VALUES (?1, 'payment_received', 'phone', ?2, ?3,
        replace(?4, '§RECEIPT§', (SELECT receipt_no FROM payments WHERE uid = ?5)),
        1, ?6, 'pay:' || ?5, 'payment', (SELECT id FROM payments WHERE uid = ?5), ?6, ?7, ?8);
-- 4 audit_log row, 5 idempotency_keys row
```

The same technique is used for the student code (`§CODE§`) in the welcome message. Balances shown in a message are computed in the Worker before the batch from the student row just read; the triggers reject the batch if another request changed the balance in between, and the request is retried once.

## 6. Cached values and the nightly check

| Cache | Ledger it must equal |
|---|---|
| `students.paid_paise` | `SUM(amount_paise)` of that student's non-voided `payments` of kind `payment` minus the same for kind `refund` |
| `students.completed_classes` | `SUM(delta)` of that student's `class_log` |
| `students.ground_completed` (D-147) | `SUM(delta)` of that student's `class_log` rows with `class_type` = `ground` |

Only the triggers in 3.4 and 3.5 write these three columns. Application code never does, and a test fails if any `UPDATE students` statement in `apps/api` names them.

The nightly job (02, section 8, step 5) runs:

```sql
SELECT s.id, s.code, s.paid_paise, COALESCE(p.paid, 0) AS ledger_paid
  FROM students s
  LEFT JOIN (SELECT student_id,
                    SUM(CASE kind WHEN 'payment' THEN amount_paise ELSE -amount_paise END) AS paid
               FROM payments WHERE voided_at IS NULL GROUP BY student_id) p ON p.student_id = s.id
 WHERE s.paid_paise <> COALESCE(p.paid, 0);
```

and the matching queries for classes and for ground classes (D-147). Any row returned is written to `audit_log` with action `reconcile.mismatch` and raises a red alert on the Super Admin overview. The job never corrects the value by itself.

**After a student is deleted (D-120) the check stays valid.** The student row and its `payments` and `class_log` rows go in one batch (3.3), so no cache is left without its ledger and no ledger row without its student; both queries start from `students` and so never see the deleted student. `cash_handovers.amount_paise` is not a cache and is not checked: after a delete it may be more than its remaining items add up to (3.4).

## 7. Migration policy

1. Files live in `apps/api/migrations/central/` and `apps/api/migrations/branch/`, named `NNNN_description.sql`, applied in order with `wrangler d1 migrations apply`.
2. The branch folder is applied to every branch database. A migration for one branch only is never written.
3. An applied migration file is never edited. A fix is a new file.
4. Drizzle schema files (`db/central.schema.ts`, `db/branch.schema.ts`) mirror the SQL by hand. A test applies all migrations to an empty local database and runs `SELECT … LIMIT 0` through every Drizzle table to catch a mismatch.
5. Triggers and partial indexes are written in SQL files; Drizzle does not generate them.
6. Dropping or renaming a column or table needs a decision in `16` first.
7. First files: `central/0001_init.sql`, `central/0002_seed.sql`, `branch/0001_init.sql`, `branch/0002_triggers.sql`, `branch/0003_seed.sql`. Later central files: `central/0003_password_signin.sql` (D-115, and `users.must_change_password` of D-121; section 2), `central/0004_push_tokens.sql` (D-119), `central/0005_gateway_auth_state.sql` (D-128). Later branch files: `branch/0004_learners_test_and_settings.sql` (D-105 to D-107), `branch/0005_vehicle_log_and_jobs.sql` (D-108, D-110), `branch/0006_d113_groups_at_enrolment.sql` (D-113), `branch/0007_d120_delete_student.sql` (D-120: `ALTER TABLE students ADD COLUMN deleting`, then `DROP TRIGGER` and `CREATE TRIGGER` for `payments_no_delete`, `cash_handover_items_no_delete` and `class_log_no_delete` as written in 3.4 and 3.5; no table is rebuilt and no row changes), `branch/0008_pending_collections.sql` (D-133: the table, its two indexes and its two triggers of 3.4; no row changes), `branch/0009_wa_outbox_attachment.sql` (D-134: the two `wa_outbox` columns of 3.9), `branch/0010_d136_pending_students.sql` (D-136: the `pending_students` table, its index and its two triggers of 3.3, then `UPDATE staff SET can_collect_fees = 1, can_add_learning_licence = 1, can_add_learning = 1, can_add_licence_only = 1 WHERE is_instructor = 1` (3.2); no `students` row changes and no column is dropped: `students.instructor_staff_id` and its index stay), `branch/0011_d143_safety_groups.sql` (D-143: the `safety_class_groups` table of 3.7; then three row changes and no other: the first line of the three `safety_class_…` rows of `wa_templates` becomes the group greeting of `06` section 6, by `replace()` so that the rest of an edited text is kept; `settings.safety_class.reminders` becomes the one-reminder default of 3.1 only where it still equals the old two-reminder default; and `wa_outbox` rows of the three kinds that are still `pending` to a phone are set `cancelled`, so no personal Road Safety message leaves after the change. No table is rebuilt, and no column or table is dropped), `branch/0012_d147_ground_classes.sql` (D-147: `ALTER TABLE students ADD COLUMN ground_total` and `ground_completed`, `ALTER TABLE class_log ADD COLUMN class_type`, then `DROP TRIGGER` and `CREATE TRIGGER` for `class_log_guard_insert` and `class_log_after_insert` as written in 3.5; then the rows: every student whose type has classes, who has `ground_total` 0, who is not a past student and whose total is not 30 gets `ground_total` = 5 and `total_classes` + 5; one whose total is 30 keeps it, with `ground_total` = the smaller of 5 and total − done (owner, 2027-01-02: that total already held the 5 ground classes); and each branch's `class_defaults` is written in the new shape, as in 3.1. `completed_classes`, every `class_log` row and every other settings row are untouched; no table is rebuilt and nothing is dropped. The Worker deployed before D-147 never names the new columns; only its reading of `class_defaults` in the new shape fails, so a student added in the minute between the migration and the new Worker is refused and added again).

**Stage F23 (D-112).** One exception to rule 3. The fourth role (D-109) changes two CHECKs: `users.role` in `central/0001_init.sql` and `audit_log.actor_role` in `branch/0001_init.sql`, and with them the staff-link CHECK of `users`. SQLite cannot change a CHECK with `ALTER TABLE`, and no database exists outside developers' machines yet, so these two files are edited in place and the local databases are made again. The tables, columns, triggers and seed rows of D-108 and D-110 (3.1, 3.8, 3.11, 3.12, section 4) are written by their own database task (`14`, `P6-T18`); while it is still true that no database exists outside developers' machines, that task may fold them into the first files in the same way, as `P1-T03` did. After the first staging deploy rule 3 holds without exception.

## 8. What the demo stored that this model replaces

| Demo field | Now |
|---|---|
| `student.amountPaid`, `pendingAmount`, `paymentStatus` | `paid_paise` cache; balance and status computed (BR-FEE-01, BR-FEE-08) |
| `student.classHistory[]` | `class_log` rows |
| `student.archived` | `status`, `archived_at`, `archived_reason` |
| `instructors[]` | `staff` with `is_instructor = 1` |
| `whatsappLogs[]` | `wa_outbox` |
| `activities[]`, `notifications[]` | `audit_log`, and alerts computed by `EP-DASH-03` |
| IDs `PK-LO-001`, `PK-LR-001` | One sequence `PLK-00001` for both categories |
