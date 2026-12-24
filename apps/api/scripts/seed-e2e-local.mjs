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

console.log('Local E2E D1 databases migrated and seeded.');
