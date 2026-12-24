import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

executeSql(
  'pulikkal-central',
  `
INSERT INTO wa_senders (id, label, phone, status, desired, connected_at, created_at)
VALUES (1, 'Test number', '919847000000', 'connected', 'idle', '${SEED_AT}', '${SEED_AT}');
UPDATE branches SET wa_sender_id = 1 WHERE id = 1;
INSERT INTO users (id, email, name, role, branch_id, staff_id, active, created_at)
VALUES
  (1, 'owner@test', 'Owner', 'super_admin', NULL, NULL, 1, '${SEED_AT}'),
  (2, 'staff.a@test', 'Priya', 'staff', 1, 3, 1, '${SEED_AT}'),
  (3, 'instructor.a@test', 'Arun', 'instructor', 1, 1, 1, '${SEED_AT}'),
  (4, 'staff.b@test', 'Staff B', 'staff', 2, 3, 1, '${SEED_AT}'),
  (5, 'instructor.b@test', 'Instructor B', 'instructor', 2, 1, 1, '${SEED_AT}'),
  (6, 'inactive@test', 'Inactive Staff', 'staff', 1, NULL, 0, '${SEED_AT}'),
  (7, 'vehicle.a@test', 'Ravi', 'vehicle_incharge', 1, 4, 1, '${SEED_AT}');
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

console.log('Local E2E D1 databases migrated and seeded.');
