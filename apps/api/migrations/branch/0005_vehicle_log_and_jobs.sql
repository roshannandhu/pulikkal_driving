-- D-108 & D-110 (P6-T18): vehicle_logs, paperwork_jobs, linked columns on transactions,
-- system categories ('vehicle', 'paperwork'), and settings ('vehicles', 'paperwork_kinds').

-- 3.11 Vehicle log
CREATE TABLE vehicle_logs (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  log_date        TEXT    NOT NULL,
  vehicle_no      TEXT    NOT NULL,
  driver_staff_id INTEGER NOT NULL REFERENCES staff(id),
  start_km        INTEGER NOT NULL CHECK (start_km >= 0),
  end_km          INTEGER NOT NULL,
  fuel            TEXT    NOT NULL CHECK (fuel IN ('petrol','diesel')),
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
CREATE UNIQUE INDEX vehicle_logs_day    ON vehicle_logs(vehicle_no, log_date) WHERE voided_at IS NULL;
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

-- 3.12 Paperwork jobs
CREATE TABLE paperwork_jobs (
  id               INTEGER PRIMARY KEY,
  uid              TEXT    NOT NULL UNIQUE,
  customer_name    TEXT    NOT NULL,
  phone            TEXT    NOT NULL,
  vehicle_no       TEXT,
  kind             TEXT    NOT NULL,
  agreed_fee_paise INTEGER NOT NULL CHECK (agreed_fee_paise >= 0),
  status           TEXT    NOT NULL DEFAULT 'received'
                   CHECK (status IN ('received','submitted','finished','delivered','cancelled')),
  cancel_reason    TEXT,
  received_on      TEXT    NOT NULL,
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

CREATE TRIGGER paperwork_jobs_no_delete BEFORE DELETE ON paperwork_jobs
BEGIN SELECT RAISE(ABORT, 'JOB_IMMUTABLE'); END;

-- Rebuild expense_categories to add 'vehicle' and 'paperwork' system_key
CREATE TABLE expense_categories_new (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL UNIQUE,
  type       TEXT    NOT NULL CHECK (type IN ('expense','income')),
  system_key TEXT    UNIQUE CHECK (system_key IN ('salary','petrol','vehicle','paperwork')),
  active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 100
);

INSERT INTO expense_categories_new (id, name, type, system_key, active, sort_order)
SELECT id, name, type, system_key, active, sort_order FROM expense_categories;

UPDATE expense_categories_new
   SET system_key = 'vehicle'
 WHERE name = 'Vehicle maintenance' AND system_key IS NULL;

INSERT OR IGNORE INTO expense_categories_new (name, type, system_key, active, sort_order)
VALUES ('Paperwork', 'income', 'paperwork', 1, 120);

-- Rebuild transactions with vehicle_log_id, job_id and expanded CHECK constraints
CREATE TABLE transactions_new (
  id              INTEGER PRIMARY KEY,
  uid             TEXT    NOT NULL UNIQUE,
  type            TEXT    NOT NULL CHECK (type IN ('expense','income')),
  category_id     INTEGER NOT NULL REFERENCES expense_categories_new(id),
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
  vehicle_log_id  INTEGER REFERENCES vehicle_logs(id),
  job_id          INTEGER REFERENCES paperwork_jobs(id),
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

INSERT INTO transactions_new (
  id, uid, type, category_id, amount_paise, txn_date, method, note, bill_r2_key,
  staff_id, salary_kind, salary_month, vehicle_no, litres_milli, odometer_km, station,
  vehicle_log_id, job_id,
  created_at, created_by, created_by_name, updated_at, updated_by, updated_by_name,
  voided_at, voided_by, voided_by_name, void_reason
)
SELECT
  id, uid, type, category_id, amount_paise, txn_date, method, note, bill_r2_key,
  staff_id, salary_kind, salary_month, vehicle_no, litres_milli, odometer_km, station,
  NULL, NULL,
  created_at, created_by, created_by_name, updated_at, updated_by, updated_by_name,
  voided_at, voided_by, voided_by_name, void_reason
FROM transactions;

DROP TRIGGER IF EXISTS transactions_no_delete;
DROP TABLE transactions;
DROP TABLE expense_categories;

ALTER TABLE expense_categories_new RENAME TO expense_categories;
ALTER TABLE transactions_new RENAME TO transactions;

CREATE INDEX transactions_date        ON transactions(txn_date, id);
CREATE INDEX transactions_category    ON transactions(category_id, txn_date);
CREATE INDEX transactions_salary      ON transactions(staff_id, salary_month) WHERE staff_id IS NOT NULL;
CREATE INDEX transactions_vehicle     ON transactions(vehicle_no, txn_date) WHERE vehicle_no IS NOT NULL;
CREATE INDEX transactions_vehicle_log ON transactions(vehicle_log_id) WHERE vehicle_log_id IS NOT NULL;
CREATE INDEX transactions_job         ON transactions(job_id) WHERE job_id IS NOT NULL;

CREATE TRIGGER transactions_no_delete BEFORE DELETE ON transactions
BEGIN SELECT RAISE(ABORT, 'TRANSACTION_IMMUTABLE'); END;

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

CREATE TRIGGER paperwork_jobs_guard_fee BEFORE UPDATE OF agreed_fee_paise ON paperwork_jobs
BEGIN
  SELECT RAISE(ABORT, 'FEE_BELOW_PAID')
   WHERE NEW.agreed_fee_paise < (SELECT COALESCE(SUM(amount_paise), 0) FROM transactions
                                  WHERE job_id = NEW.id AND voided_at IS NULL);
END;

-- Seed vehicles (empty) and default paperwork_kinds settings
INSERT OR IGNORE INTO settings (key, value_json, updated_at, updated_by, updated_by_name) VALUES
  ('vehicles', '[]', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('paperwork_kinds', '[{"code":"OWNERSHIP","label":"Ownership change","fee_paise":150000,"active":true},{"code":"RC","label":"RC work","fee_paise":100000,"active":true},{"code":"HP","label":"HP (hypothecation)","fee_paise":100000,"active":true},{"code":"LIC_RENEWAL","label":"Licence renewal","fee_paise":80000,"active":true},{"code":"BRAKE","label":"Brake","fee_paise":50000,"active":true},{"code":"FITNESS","label":"Fitness","fee_paise":100000,"active":true}]', '2026-12-20T00:00:00Z', NULL, 'System');
