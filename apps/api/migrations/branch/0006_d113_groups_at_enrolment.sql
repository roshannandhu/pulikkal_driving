-- D-113: place students in WhatsApp groups at enrolment, manage groups by pasted link only,
-- and support "Check who joined" (`check_members`) gateway jobs (`docs/03` §3.6, §3.9).

ALTER TABLE groups ADD COLUMN members_checked_at TEXT;

-- Rebuild `group_members` to allow `source = 'enrolment'`.
CREATE TABLE group_members_new (
  id             INTEGER PRIMARY KEY,
  group_id       INTEGER NOT NULL REFERENCES groups(id),
  student_id     INTEGER NOT NULL UNIQUE REFERENCES students(id),
  source         TEXT    NOT NULL CHECK (source IN ('learners_passed','manual','enrolment')),
  added_at       TEXT    NOT NULL,
  added_by       INTEGER NOT NULL,
  added_by_name  TEXT    NOT NULL,
  invite_sent_at TEXT,
  wa_added_at    TEXT,
  add_queued_at  TEXT,
  add_error      TEXT    CHECK (add_error IN ('refused','not_admin','failed'))
);

INSERT INTO group_members_new (
  id, group_id, student_id, source, added_at, added_by, added_by_name,
  invite_sent_at, wa_added_at, add_queued_at, add_error
)
SELECT
  id, group_id, student_id, source, added_at, added_by, added_by_name,
  invite_sent_at, wa_added_at, add_queued_at, add_error
FROM group_members;

DROP TABLE group_members;
ALTER TABLE group_members_new RENAME TO group_members;
CREATE INDEX group_members_group ON group_members(group_id);

-- Rebuild `wa_outbox` to replace `create_group` with `check_members`.
CREATE TABLE wa_outbox_new (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  job             TEXT    NOT NULL DEFAULT 'message' CHECK (job IN ('message','add_member','check_members')),
  template_kind   TEXT    NOT NULL,
  target_type     TEXT    NOT NULL CHECK (target_type IN ('phone','group')),
  target          TEXT    NOT NULL,
  student_id      INTEGER REFERENCES students(id),
  body            TEXT    NOT NULL,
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
  created_at      TEXT    NOT NULL,
  created_by      INTEGER,
  created_by_name TEXT
);

INSERT INTO wa_outbox_new (
  id, uid, job, template_kind, target_type, target, student_id, body, priority,
  send_after, expires_at, status, attempts, last_error, lease_token, leased_at,
  sent_at, delivered_at, wa_message_id, dedupe_key, related_type, related_id,
  created_at, created_by, created_by_name
)
SELECT
  id, uid, job, template_kind, target_type, target, student_id, body, priority,
  send_after, expires_at, status, attempts, last_error, lease_token, leased_at,
  sent_at, delivered_at, wa_message_id, dedupe_key, related_type, related_id,
  created_at, created_by, created_by_name
FROM wa_outbox
WHERE job != 'create_group';

DROP TABLE wa_outbox;
ALTER TABLE wa_outbox_new RENAME TO wa_outbox;
CREATE INDEX wa_outbox_queue   ON wa_outbox(status, priority, send_after, id);
CREATE INDEX wa_outbox_student ON wa_outbox(student_id, id);
CREATE INDEX wa_outbox_created ON wa_outbox(created_at);

-- Drop removed `first_member_phone` property from stored `groups` settings (`BR-WA-51`).
UPDATE settings
   SET value_json = json_remove(value_json, '$.first_member_phone')
 WHERE key = 'groups'
   AND json_valid(value_json) = 1
   AND json_type(value_json, '$.first_member_phone') IS NOT NULL;
