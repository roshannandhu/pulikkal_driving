import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function hashSamplePassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.pbkdf2Sync(password, salt, 100_000, 32, 'sha256');
  return `pbkdf2$100000$${salt.toString('base64')}$${derived.toString('base64')}`;
}

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(apiDir, 'package.json'));
const wranglerEntry = path.resolve(path.dirname(require.resolve('wrangler/package.json')), 'bin', 'wrangler.js');
const SEED_AT = '2026-12-20T04:30:00Z';

function runWrangler(args) {
  execFileSync(process.execPath, [wranglerEntry, ...args], {
    cwd: apiDir,
    stdio: 'inherit',
    shell: false,
    env: { ...process.env, CI: 'true' },
  });
}

function executeSql(dbName, sqlText) {
  const tmpFile = path.join(os.tmpdir(), `pulikkal-e2e-${dbName}-${Date.now()}.sql`);
  fs.writeFileSync(tmpFile, sqlText, 'utf8');
  try {
    runWrangler(['d1', 'execute', dbName, '--local', '--file', tmpFile]);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}

// Clear local wrangler D1 state so every E2E run starts from a clean deterministic seed.
const wranglerD1Dir = path.join(apiDir, '.wrangler', 'state', 'v3', 'd1');
if (fs.existsSync(wranglerD1Dir)) {
  fs.rmSync(wranglerD1Dir, { recursive: true, force: true });
}

for (const db of ['pulikkal-central', 'pulikkal-branch-pulikkal', 'pulikkal-branch-branch2']) {
  runWrangler(['d1', 'migrations', 'apply', db, '--local']);
}

const sampleHashes = Array.from({ length: 7 }, () => hashSamplePassword('pulikkal123'));

executeSql(
  'pulikkal-central',
  `
INSERT INTO wa_senders (id, label, phone, status, desired, connected_at, created_at)
VALUES (1, 'Test number', '919847000000', 'connected', 'idle', '${SEED_AT}', '${SEED_AT}');
UPDATE branches SET wa_sender_id = 1 WHERE id = 1;
INSERT INTO users (id, email, name, role, branch_id, staff_id, active, created_at, username, password_hash, password_set_at)
VALUES
  (1, 'owner@test', 'Owner', 'super_admin', NULL, NULL, 1, '${SEED_AT}', 'owner', '${sampleHashes[0]}', '${SEED_AT}'),
  (2, 'staff.a@test', 'Priya', 'staff', 1, 3, 1, '${SEED_AT}', 'staff.a', '${sampleHashes[1]}', '${SEED_AT}'),
  (3, 'instructor.a@test', 'Arun', 'instructor', 1, 1, 1, '${SEED_AT}', 'instructor.a', '${sampleHashes[2]}', '${SEED_AT}'),
  (4, 'staff.b@test', 'Staff B', 'staff', 2, 3, 1, '${SEED_AT}', 'staff.b', '${sampleHashes[3]}', '${SEED_AT}'),
  (5, 'instructor.b@test', 'Instructor B', 'instructor', 2, 1, 1, '${SEED_AT}', 'instructor.b', '${sampleHashes[4]}', '${SEED_AT}'),
  (6, 'inactive@test', 'Inactive Staff', 'staff', 1, NULL, 0, '${SEED_AT}', 'inactive', '${sampleHashes[5]}', '${SEED_AT}'),
  (7, 'vehicle.a@test', 'Ravi', 'vehicle_incharge', 1, 4, 1, '${SEED_AT}', 'vehicle.a', '${sampleHashes[6]}', '${SEED_AT}');
`,
);

function seedBranchStaffSql(prefix, staffUserId, instructorUserId, vehicleInchargeUserId) {
  const lines = [
    `INSERT INTO staff (id, uid, name, phone, designation, is_instructor, can_collect_fees, can_add_extra_classes, can_add_learning_licence, can_add_learning, can_add_licence_only, monthly_salary_paise, user_id, active, created_at, created_by, created_by_name) VALUES`,
    `  (1, '${prefix}-stf-1', 'Arun', '9847010001', 'Instructor', 1, 1, 1, 1, 1, 1, 1800000, ${instructorUserId}, 1, '${SEED_AT}', 1, 'Owner'),`,
    `  (2, '${prefix}-stf-2', 'Suresh', '9847010002', 'Instructor', 1, 0, 0, 0, 0, 0, 1600000, NULL, 1, '${SEED_AT}', 1, 'Owner'),`,
    `  (3, '${prefix}-stf-3', 'Priya', '9847010003', 'Office staff', 0, 0, 0, 0, 0, 0, 1500000, ${staffUserId}, 1, '${SEED_AT}', 1, 'Owner');`,
  ];
  if (vehicleInchargeUserId !== null) {
    lines.push(
      `INSERT INTO staff (id, uid, name, phone, designation, is_instructor, monthly_salary_paise, user_id, active, created_at, created_by, created_by_name)`,
      `VALUES (4, '${prefix}-stf-4', 'Ravi', '9847010004', 'Driver', 0, 1500000, ${vehicleInchargeUserId}, 1, '${SEED_AT}', 1, 'Owner');`,
    );
  }
  return lines.join('\n');
}

executeSql('pulikkal-branch-pulikkal', seedBranchStaffSql('PLK', 2, 3, 7));
executeSql('pulikkal-branch-branch2', seedBranchStaffSql('PM2', 4, 5, null));

executeSql(
  'pulikkal-branch-pulikkal',
  `
INSERT INTO students (
  id, uid, code, category, name, whatsapp, gender, dob, licence_class, licence_app_no, stage,
  enrol_date, learners_passed_on, test_date, instructor_staff_id,
  total_fee_paise, discount_paise, total_classes, hours_per_class,
  licence_no, licence_issued_on, created_at, created_by, created_by_name
) VALUES
  (1, 'PLK-stu-1', 'PLK-00001', 'learning_licence', 'Rahul Kumar', '9847011201', 'male', '2001-04-12', 'LMV', 'PLK-APP-0001', 'enrolled', '2026-12-01', NULL, NULL, 1, 950000, 0, 25, 4, NULL, NULL, '${SEED_AT}', 1, 'Owner'),
  (2, 'PLK-stu-2', 'PLK-00002', 'learning_licence', 'Ananya Krishnan', '9847011202', 'female', '2002-01-19', 'LMV', NULL, 'enrolled', '2026-12-02', NULL, NULL, 1, 950000, 0, 25, 4, NULL, NULL, '${SEED_AT}', 1, 'Owner'),
  (3, 'PLK-stu-3', 'PLK-00003', 'learning_licence', 'Devika S', '9847011208', NULL, NULL, 'LMV', 'PLK-APP-0003', 'enrolled', '2026-12-04', NULL, NULL, NULL, 950000, 0, 25, 4, NULL, NULL, '${SEED_AT}', 1, 'Owner'),
  (4, 'PLK-stu-4', 'PLK-00004', 'learning_licence', 'Rohan Lal', '9847011214', 'male', '1999-03-15', 'LMV', 'PLK-APP-0014', 'licence_issued', '2026-07-15', '2026-08-02', '2026-09-20', 1, 950000, 0, 25, 4, 'KL1020260001234', '2026-10-05', '${SEED_AT}', 1, 'Owner');
UPDATE counters SET value = 4 WHERE name = 'student';
`,
);

function todayIstDate() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function shiftIstDate(ymd, deltaDays) {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().slice(0, 10);
}

const todayIst = todayIstDate();
const dMinus = (n) => shiftIstDate(todayIst, -n);
const vehiclesJson = JSON.stringify([
  { vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', active: true },
  { vehicle_no: 'KL10CD5678', label: 'Bolero', fuel: 'diesel', active: true },
  { vehicle_no: 'KL10EF9012', label: 'Old Alto', fuel: 'petrol', active: false },
]).replace(/'/g, "''");

executeSql(
  'pulikkal-branch-pulikkal',
  `
UPDATE settings SET value_json = '${vehiclesJson}', updated_at = '${SEED_AT}', updated_by_name = 'System' WHERE key = 'vehicles';

INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
VALUES
  (1, 'PLK-vlog-1', '${dMinus(7)}', 'KL10AB1234', 4, 45000, 45040, 'petrol', NULL, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (2, 'PLK-vlog-2', '${dMinus(6)}', 'KL10AB1234', 4, 45040, 45080, 'petrol', NULL, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (3, 'PLK-vlog-3', '${dMinus(5)}', 'KL10AB1234', 4, 45080, 45120, 'petrol', NULL, '${SEED_AT}', 7, 'Ravi', '${SEED_AT}', 2, 'Priya', 'Entered twice'),
  (4, 'PLK-vlog-4', '${dMinus(4)}', 'KL10AB1234', 4, 45120, 45160, 'petrol', NULL, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (5, 'PLK-vlog-5', '${dMinus(3)}', 'KL10AB1234', 4, 45160, 45200, 'petrol', NULL, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (6, 'PLK-vlog-6', '${dMinus(2)}', 'KL10AB1234', 4, 45200, 45240, 'petrol', NULL, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (7, 'PLK-vlog-7', '${dMinus(1)}', 'KL10AB1234', 4, 45240, 45280, 'petrol', NULL, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (8, 'PLK-vlog-8', '${dMinus(1)}', 'KL10CD5678', 2, 82000, 82060, 'diesel', NULL, '${SEED_AT}', 1, 'Owner', NULL, NULL, NULL, NULL);

INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, note, vehicle_no, litres_milli, odometer_km, vehicle_log_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
VALUES
  (1, 'PLK-txn-1', 'expense', (SELECT id FROM expense_categories WHERE system_key = 'petrol'), 100000, '${dMinus(7)}', 'cash', NULL, 'KL10AB1234', 10000, 45040, 1, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (2, 'PLK-txn-2', 'expense', (SELECT id FROM expense_categories WHERE system_key = 'petrol'), 50000, '${dMinus(5)}', 'cash', NULL, 'KL10AB1234', 5000, 45120, 3, '${SEED_AT}', 7, 'Ravi', '${SEED_AT}', 2, 'Priya', 'Entered twice'),
  (3, 'PLK-txn-3', 'expense', (SELECT id FROM expense_categories WHERE system_key = 'petrol'), 105000, '${dMinus(4)}', 'upi', NULL, 'KL10AB1234', 10500, 45160, 4, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (4, 'PLK-txn-4', 'expense', (SELECT id FROM expense_categories WHERE system_key = 'vehicle'), 35000, '${dMinus(2)}', 'cash', 'Puncture repair', NULL, NULL, NULL, 6, '${SEED_AT}', 7, 'Ravi', NULL, NULL, NULL, NULL),
  (5, 'PLK-txn-5', 'expense', (SELECT id FROM expense_categories WHERE system_key = 'petrol'), 180000, '${dMinus(1)}', 'cash', NULL, 'KL10CD5678', 20000, 82060, 8, '${SEED_AT}', 1, 'Owner', NULL, NULL, NULL, NULL);

INSERT INTO paperwork_jobs (id, uid, customer_name, phone, vehicle_no, kind, agreed_fee_paise, status, cancel_reason, received_on, note, created_at, created_by, created_by_name)
VALUES
  (1, 'PLK-job-1', 'Anil Kumar', '9847000101', 'KL10AA1111', 'OWNERSHIP', 150000, 'received', NULL, '${dMinus(1)}', NULL, '${SEED_AT}', 2, 'Priya'),
  (2, 'PLK-job-2', 'Beena Thomas', '9847000102', 'KL10BB2222', 'RC', 100000, 'submitted', NULL, '${dMinus(5)}', NULL, '${SEED_AT}', 2, 'Priya'),
  (3, 'PLK-job-3', 'Faisal K', '9847000103', 'KL10CC3333', 'HP', 100000, 'finished', NULL, '${dMinus(6)}', NULL, '${SEED_AT}', 2, 'Priya'),
  (4, 'PLK-job-4', 'Gopi Nair', '9847000104', NULL, 'LIC_RENEWAL', 80000, 'delivered', NULL, '${dMinus(8)}', NULL, '${SEED_AT}', 2, 'Priya'),
  (5, 'PLK-job-5', 'Hari Das', '9847000105', 'KL10DD4444', 'FITNESS', 100000, 'received', NULL, '${dMinus(3)}', NULL, '${SEED_AT}', 2, 'Priya'),
  (6, 'PLK-job-6', 'Jaya Menon', '9847000106', 'KL10EE5555', 'BRAKE', 50000, 'delivered', NULL, '${dMinus(4)}', NULL, '${SEED_AT}', 2, 'Priya');

INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, job_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
VALUES
  (6, 'PLK-txn-6', 'income', (SELECT id FROM expense_categories WHERE system_key = 'paperwork'), 50000, '${dMinus(5)}', 'cash', 2, '${SEED_AT}', 2, 'Priya', NULL, NULL, NULL, NULL),
  (7, 'PLK-txn-7', 'income', (SELECT id FROM expense_categories WHERE system_key = 'paperwork'), 100000, '${dMinus(4)}', 'upi', 3, '${SEED_AT}', 2, 'Priya', NULL, NULL, NULL, NULL),
  (8, 'PLK-txn-8', 'income', (SELECT id FROM expense_categories WHERE system_key = 'paperwork'), 80000, '${dMinus(6)}', 'cash', 4, '${SEED_AT}', 2, 'Priya', NULL, NULL, NULL, NULL),
  (9, 'PLK-txn-9', 'income', (SELECT id FROM expense_categories WHERE system_key = 'paperwork'), 20000, '${dMinus(3)}', 'cash', 5, '${SEED_AT}', 2, 'Priya', NULL, NULL, NULL, NULL),
  (10, 'PLK-txn-10', 'income', (SELECT id FROM expense_categories WHERE system_key = 'paperwork'), 30000, '${dMinus(2)}', 'cash', 6, '${SEED_AT}', 2, 'Priya', NULL, NULL, NULL, NULL),
  (11, 'PLK-txn-11', 'income', (SELECT id FROM expense_categories WHERE system_key = 'paperwork'), 20000, '${dMinus(2)}', 'upi', 6, '${SEED_AT}', 2, 'Priya', '${SEED_AT}', 2, 'Priya', 'Entered twice');

UPDATE paperwork_jobs SET status = 'cancelled', cancel_reason = 'Customer took the papers back', updated_at = '${SEED_AT}', updated_by = 2, updated_by_name = 'Priya' WHERE id = 5;
`,
);

console.log('Local E2E D1 databases migrated and seeded.');
