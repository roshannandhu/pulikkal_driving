-- Branch database schema (docs/03-data-model.md §3)

-- 3.1 Settings, counters, idempotency
CREATE TABLE settings (
  key             TEXT PRIMARY KEY,
  value_json      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  updated_by      INTEGER,
  updated_by_name TEXT
);

CREATE TABLE counters (
  name  TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

CREATE TABLE idempotency_keys (
  key          TEXT PRIMARY KEY,
  route        TEXT NOT NULL,
  user_id      INTEGER NOT NULL,
  ref_uid      TEXT,
  summary_json TEXT,
  created_at   TEXT NOT NULL
);

-- 3.2 Staff
CREATE TABLE staff (
  id                       INTEGER PRIMARY KEY,
  uid                      TEXT    NOT NULL UNIQUE,
  name                     TEXT    NOT NULL,
  phone                    TEXT    NOT NULL,
  designation              TEXT    NOT NULL,
  is_instructor            INTEGER NOT NULL DEFAULT 0 CHECK (is_instructor IN (0,1)),
  can_collect_fees         INTEGER NOT NULL DEFAULT 0 CHECK (can_collect_fees IN (0,1)),
  can_add_extra_classes    INTEGER NOT NULL DEFAULT 0 CHECK (can_add_extra_classes IN (0,1)),
  can_add_learning_licence INTEGER NOT NULL DEFAULT 0 CHECK (can_add_learning_licence IN (0,1)),
  can_add_learning         INTEGER NOT NULL DEFAULT 0 CHECK (can_add_learning IN (0,1)),
  can_add_licence_only     INTEGER NOT NULL DEFAULT 0 CHECK (can_add_licence_only IN (0,1)),
  monthly_salary_paise     INTEGER NOT NULL DEFAULT 0 CHECK (monthly_salary_paise >= 0),
  join_date                TEXT,
  address                  TEXT,
  notes                    TEXT,
  user_id                  INTEGER,
  active                   INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at               TEXT    NOT NULL,
  created_by               INTEGER NOT NULL,
  created_by_name          TEXT    NOT NULL,
  updated_at               TEXT
);
CREATE UNIQUE INDEX staff_user ON staff(user_id) WHERE user_id IS NOT NULL;

-- 3.3 Students
CREATE TABLE students (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  code                TEXT    NOT NULL UNIQUE,
  category            TEXT    NOT NULL
                      CHECK (category IN ('learning_licence','learning','licence_only')),
  name                TEXT    NOT NULL,
  whatsapp            TEXT    NOT NULL,
  alt_phone           TEXT,
  gender              TEXT    CHECK (gender IN ('male','female')),
  dob                 TEXT,
  address             TEXT,
  licence_class       TEXT    NOT NULL,
  licence_app_no      TEXT,
  stage               TEXT    NOT NULL DEFAULT 'enrolled'
                      CHECK (stage IN ('enrolled','learners_applied','learners_passed','test_scheduled',
                                       'test_failed','test_passed','licence_issued')),
  enrol_date          TEXT    NOT NULL,
  learners_passed_on  TEXT,
  test_date           TEXT,
  licence_no          TEXT,
  licence_issued_on   TEXT,
  instructor_staff_id INTEGER REFERENCES staff(id),
  total_fee_paise     INTEGER NOT NULL CHECK (total_fee_paise >= 0),
  discount_paise      INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  discount_reason     TEXT,
  paid_paise          INTEGER NOT NULL DEFAULT 0 CHECK (paid_paise >= 0),
  total_classes       INTEGER NOT NULL DEFAULT 0 CHECK (total_classes >= 0),
  hours_per_class     INTEGER NOT NULL DEFAULT 0 CHECK (hours_per_class >= 0),
  completed_classes   INTEGER NOT NULL DEFAULT 0 CHECK (completed_classes >= 0),
  wa_blocked          INTEGER NOT NULL DEFAULT 0 CHECK (wa_blocked IN (0,1)),
  wa_invalid          INTEGER NOT NULL DEFAULT 0 CHECK (wa_invalid IN (0,1)),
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
CREATE UNIQUE INDEX students_import ON students(import_uid, import_row) WHERE import_uid IS NOT NULL;

CREATE TABLE bulk_imports (
  uid             TEXT PRIMARY KEY,
  category        TEXT    NOT NULL CHECK (category IN ('learning_licence','learning','licence_only')),
  file_name       TEXT    NOT NULL,
  opening         INTEGER NOT NULL DEFAULT 0 CHECK (opening IN (0,1)),
  send_welcome    INTEGER NOT NULL DEFAULT 0 CHECK (send_welcome IN (0,1)),
  total_rows      INTEGER NOT NULL,
  imported_rows   INTEGER NOT NULL DEFAULT 0,
  skipped_rows    INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT    NOT NULL,
  created_by      INTEGER NOT NULL,
  created_by_name TEXT    NOT NULL
);

-- 3.4 Payments & cash hand-overs
CREATE TABLE payments (
  id                    INTEGER PRIMARY KEY,
  uid                   TEXT    NOT NULL UNIQUE,
  student_id            INTEGER NOT NULL REFERENCES students(id),
  kind                  TEXT    NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment','refund')),
  receipt_no            TEXT    NOT NULL UNIQUE,
  amount_paise          INTEGER NOT NULL CHECK (amount_paise > 0),
  method                TEXT    NOT NULL CHECK (method IN ('cash','upi','bank','other')),
  reference             TEXT,
  note                  TEXT,
  paid_on               TEXT    NOT NULL,
  opening               INTEGER NOT NULL DEFAULT 0 CHECK (opening IN (0,1)),
  created_at            TEXT    NOT NULL,
  created_by            INTEGER NOT NULL,
  created_by_name       TEXT    NOT NULL,
  collected_by_staff_id INTEGER REFERENCES staff(id),
  voided_at             TEXT,
  voided_by             INTEGER,
  voided_by_name        TEXT,
  void_reason           TEXT,
  CHECK ((voided_at IS NULL) = (void_reason IS NULL)),
  CHECK (collected_by_staff_id IS NULL OR (kind = 'payment' AND opening = 0 AND method IN ('cash','upi')))
);
CREATE INDEX payments_student   ON payments(student_id, id);
CREATE INDEX payments_paid_on   ON payments(paid_on, id);
CREATE INDEX payments_voided    ON payments(voided_at) WHERE voided_at IS NOT NULL;
CREATE INDEX payments_collected ON payments(collected_by_staff_id, id) WHERE collected_by_staff_id IS NOT NULL;

CREATE TABLE cash_handovers (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  instructor_staff_id INTEGER NOT NULL REFERENCES staff(id),
  amount_paise        INTEGER NOT NULL CHECK (amount_paise > 0),
  received_on         TEXT    NOT NULL,
  note                TEXT,
  created_at          TEXT    NOT NULL,
  created_by          INTEGER NOT NULL,
  created_by_name     TEXT    NOT NULL
);
CREATE INDEX cash_handovers_instructor ON cash_handovers(instructor_staff_id, id);

CREATE TABLE cash_handover_items (
  handover_id INTEGER NOT NULL REFERENCES cash_handovers(id),
  payment_id  INTEGER NOT NULL UNIQUE REFERENCES payments(id),
  PRIMARY KEY (handover_id, payment_id)
);

-- 3.5 Class log
CREATE TABLE class_log (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  student_id          INTEGER NOT NULL REFERENCES students(id),
  kind                TEXT    NOT NULL CHECK (kind IN ('class','reduce','correction','opening')),
  delta               INTEGER NOT NULL CHECK (delta <> 0),
  class_date          TEXT    NOT NULL,
  instructor_staff_id INTEGER REFERENCES staff(id),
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

-- 3.6 Groups
CREATE TABLE groups (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  name            TEXT    NOT NULL,
  gender          TEXT    NOT NULL CHECK (gender IN ('male','female')),
  start_date      TEXT    NOT NULL,
  end_date        TEXT    NOT NULL,
  wa_status       TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (wa_status IN ('pending','creating','ready','failed','manual')),
  wa_group_jid    TEXT,
  invite_link     TEXT,
  wa_error        TEXT,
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
  student_id     INTEGER NOT NULL UNIQUE REFERENCES students(id),
  source         TEXT    NOT NULL CHECK (source IN ('learners_passed','manual')),
  added_at       TEXT    NOT NULL,
  added_by       INTEGER NOT NULL,
  added_by_name  TEXT    NOT NULL,
  invite_sent_at TEXT,
  wa_added_at    TEXT,
  add_queued_at  TEXT,
  add_error      TEXT    CHECK (add_error IN ('refused','not_admin','failed'))
);
CREATE INDEX group_members_group ON group_members(group_id);

-- 3.7 Road Safety Class
CREATE TABLE safety_classes (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  name            TEXT    NOT NULL,
  class_date      TEXT    NOT NULL,
  start_time      TEXT    NOT NULL,
  place           TEXT,
  note            TEXT,
  reminders_json  TEXT    NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','cancelled','done')),
  change_stamp    INTEGER NOT NULL DEFAULT 0,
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

-- 3.8 Money
CREATE TABLE expense_categories (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL UNIQUE,
  type       TEXT    NOT NULL CHECK (type IN ('expense','income')),
  system_key TEXT    UNIQUE CHECK (system_key IN ('salary','petrol')),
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
  staff_id        INTEGER REFERENCES staff(id),
  salary_kind     TEXT    CHECK (salary_kind IN ('salary','advance','bonus')),
  salary_month    TEXT,
  vehicle_no      TEXT,
  litres_milli    INTEGER CHECK (litres_milli > 0),
  odometer_km     INTEGER CHECK (odometer_km >= 0),
  station         TEXT,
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
  CHECK ((voided_at IS NULL) = (void_reason IS NULL))
);
CREATE INDEX transactions_date     ON transactions(txn_date, id);
CREATE INDEX transactions_category ON transactions(category_id, txn_date);
CREATE INDEX transactions_salary   ON transactions(staff_id, salary_month) WHERE staff_id IS NOT NULL;
CREATE INDEX transactions_vehicle  ON transactions(vehicle_no, txn_date) WHERE vehicle_no IS NOT NULL;

CREATE TABLE salary_months (
  id              INTEGER PRIMARY KEY,
  staff_id        INTEGER NOT NULL REFERENCES staff(id),
  month           TEXT    NOT NULL,
  payable_paise   INTEGER NOT NULL CHECK (payable_paise >= 0),
  note            TEXT,
  updated_at      TEXT    NOT NULL,
  updated_by      INTEGER NOT NULL,
  updated_by_name TEXT    NOT NULL,
  UNIQUE (staff_id, month)
);

-- 3.9 WhatsApp
CREATE TABLE wa_templates (
  kind            TEXT PRIMARY KEY
                  CHECK (kind IN ('welcome','payment_received','payment_cancelled','refund_issued','fee_reminder',
                                  'group_invite','safety_class_reminder','safety_class_changed','safety_class_cancelled',
                                  'extra_classes')),
  body            TEXT    NOT NULL,
  enabled         INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  updated_at      TEXT    NOT NULL,
  updated_by      INTEGER,
  updated_by_name TEXT
);

CREATE TABLE wa_outbox (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  job             TEXT    NOT NULL DEFAULT 'message' CHECK (job IN ('message','create_group','add_member')),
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
CREATE INDEX wa_outbox_queue   ON wa_outbox(status, priority, send_after, id);
CREATE INDEX wa_outbox_student ON wa_outbox(student_id, id);
CREATE INDEX wa_outbox_created ON wa_outbox(created_at);

-- 3.10 Audit log
CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY,
  at          TEXT    NOT NULL,
  actor_id    INTEGER,
  actor_name  TEXT    NOT NULL,
  actor_role  TEXT    NOT NULL CHECK (actor_role IN ('super_admin','staff','instructor','vehicle_incharge','system','gateway')),
  action      TEXT    NOT NULL,
  entity      TEXT    NOT NULL,
  entity_id   INTEGER,
  student_id  INTEGER,
  summary     TEXT    NOT NULL,
  before_json TEXT,
  after_json  TEXT,
  client      TEXT    CHECK (client IN ('web','desktop','android'))
);
CREATE INDEX audit_entity  ON audit_log(entity, entity_id, id);
CREATE INDEX audit_student ON audit_log(student_id, id) WHERE student_id IS NOT NULL;
CREATE INDEX audit_at      ON audit_log(at);
