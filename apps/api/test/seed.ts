import { applyD1Migrations, SELF } from 'cloudflare:test';
import { addDays, todayIST } from '@pulikkal/shared/dates';
import type { ProvidedEnv } from 'cloudflare:test';
import { hashPassword } from '../src/lib/password';
import { DEFAULT_TEST_CLOCK } from '../src/lib/time';

const SEED_AT = '2026-12-20T04:30:00Z';
export const SAMPLE_PASSWORD = 'pulikkal123';

let cachedSampleHashes: string[] | null = null;
async function getSamplePasswordHashes(): Promise<string[]> {
  if (!cachedSampleHashes) {
    cachedSampleHashes = await Promise.all(Array.from({ length: 7 }, () => hashPassword(SAMPLE_PASSWORD)));
  }
  return cachedSampleHashes;
}

async function seedBranchData(
  db: D1Database,
  prefix: 'PLK' | 'PM2',
  staffUserId: number,
  instructorUserId: number,
  vehicleInchargeUserId: number | null,
): Promise<void> {
  const existingStaff = await db.prepare('SELECT COUNT(*) AS c FROM staff').first<{ c: number }>();
  if ((existingStaff?.c ?? 0) > 0) {
    return;
  }

  const today = todayIST(new Date(DEFAULT_TEST_CLOCK)); // 2026-12-20
  const todayPlus1 = addDays(today, 1);
  const todayPlus3 = addDays(today, 3);
  const todayPlus5 = addDays(today, 5);
  const todayPlus7 = addDays(today, 7);

  // Staff 1: Arun (instructor, all 5 switches ON), Staff 2: Suresh (instructor, all OFF), Staff 3: Priya (office staff)
  await db.batch([
    db
      .prepare(
        `INSERT INTO staff (id, uid, name, phone, designation, is_instructor,
          can_collect_fees, can_add_extra_classes, can_add_learning_licence, can_add_learning, can_add_licence_only,
          monthly_salary_paise, user_id, active, created_at, created_by, created_by_name)
         VALUES (1, ?, 'Arun', '9847010001', 'Instructor', 1, 1, 1, 1, 1, 1, 1800000, ?, 1, ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-stf-1`, instructorUserId, SEED_AT),
    db
      .prepare(
        `INSERT INTO staff (id, uid, name, phone, designation, is_instructor,
          can_collect_fees, can_add_extra_classes, can_add_learning_licence, can_add_learning, can_add_licence_only,
          monthly_salary_paise, user_id, active, created_at, created_by, created_by_name)
         VALUES (2, ?, 'Suresh', '9847010002', 'Instructor', 1, 0, 0, 0, 0, 0, 1600000, NULL, 1, ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-stf-2`, SEED_AT),
    db
      .prepare(
        `INSERT INTO staff (id, uid, name, phone, designation, is_instructor,
          monthly_salary_paise, user_id, active, created_at, created_by, created_by_name)
         VALUES (3, ?, 'Priya', '9847010003', 'Office staff', 0, 1500000, ?, 1, ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-stf-3`, staffUserId, SEED_AT),
  ]);

  // Staff 4: Ravi, driver; a staff row that is not an instructor, linked to the Vehicle In-charge
  // `vehicle.a@test` (D-109, docs/13 section 2). `pulikkal` only.
  if (vehicleInchargeUserId !== null) {
    await db
      .prepare(
        `INSERT INTO staff (id, uid, name, phone, designation, is_instructor,
          monthly_salary_paise, user_id, active, created_at, created_by, created_by_name)
         VALUES (4, ?, 'Ravi', '9847010004', 'Driver', 0, 1500000, ?, 1, ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-stf-4`, vehicleInchargeUserId, SEED_AT)
      .run();
  }

  const studentsSeed = [
    // id, code, cat, name, phone, gender, dob, cls, appNo, stage, enrol, learnersTestDate, pass, test, inst, fee, disc, discReason, totalCls, hrs, blocked, invalid, status, licNo, licIssued
    [1, `${prefix}-00001`, 'learning_licence', 'Rahul Kumar', '9847011201', 'male', '2001-04-12', 'LMV', `${prefix}-APP-0001`, 'enrolled', '2026-12-01', null, null, null, 1, 1000000, 0, null, 25, 4, 0, 0, 'active', null, null],
    [2, `${prefix}-00002`, 'learning_licence', 'Arjun Nair', '9847011202', 'male', '2000-08-22', 'LMV', `${prefix}-APP-0002`, 'learners_passed', '2026-11-20', null, '2026-12-05', null, 1, 1000000, 0, null, 25, 4, 0, 0, 'active', null, null],
    [3, `${prefix}-00003`, 'learning_licence', 'Meera Nair', '9847011203', 'female', '2002-01-19', 'LMV', `${prefix}-APP-0003`, 'test_scheduled', '2026-11-15', null, '2026-12-03', todayPlus3, 1, 950000, 0, null, 25, 4, 0, 0, 'active', null, null],
    [4, `${prefix}-00004`, 'learning_licence', 'Anjali Menon', '9847011204', 'female', '1999-11-05', 'LMV', `${prefix}-APP-0004`, 'test_scheduled', '2026-11-01', null, '2026-11-10', todayPlus7, 1, 950000, 0, null, 25, 4, 0, 0, 'active', null, null],
    [5, `${prefix}-00005`, 'licence_only', 'Kiran Das', '9847011205', 'male', '1998-06-18', 'LMV', `${prefix}-APP-0005`, 'test_scheduled', '2026-11-05', null, '2026-11-12', todayPlus1, null, 350000, 0, null, 0, 0, 0, 0, 'active', null, null],
    [6, `${prefix}-00006`, 'licence_only', 'Divya Raj', '9847011206', 'female', '2001-09-14', 'LMV', `${prefix}-APP-0006`, 'enrolled', '2026-12-02', null, null, null, null, 350000, 0, null, 0, 0, 0, 0, 'active', null, null],
    [7, `${prefix}-00007`, 'learning_licence', 'Vishnu P', '9847011207', 'male', '2003-02-27', 'LMV_MCWG', `${prefix}-APP-0007`, 'learners_applied', '2026-12-03', todayPlus5, null, null, 2, 1050000, 0, null, 25, 4, 0, 0, 'active', null, null],
    [8, `${prefix}-00008`, 'learning_licence', 'Sam Thomas', '9847011208', null, null, 'LMV', `${prefix}-APP-0008`, 'enrolled', '2026-12-04', null, null, null, null, 950000, 0, null, 25, 4, 0, 0, 'active', null, null],
    [9, `${prefix}-00009`, 'licence_only', 'Nikhil V', '9847011209', 'male', '1997-12-03', 'LMV', `${prefix}-APP-0009`, 'enrolled', '2026-11-18', null, null, null, null, 350000, 0, null, 0, 0, 0, 0, 'active', null, null],
    [10, `${prefix}-00010`, 'learning_licence', 'Sneha Jose', '9847011210', 'female', '2000-05-09', 'LMV', `${prefix}-APP-0010`, 'test_scheduled', '2026-11-25', null, '2026-12-04', todayPlus3, 1, 950000, 0, null, 25, 4, 1, 0, 'active', null, null],
    [11, `${prefix}-00011`, 'licence_only', 'Manoj K', '9847011211', 'male', '1996-07-30', 'MCWG', null, 'enrolled', '2026-12-06', null, null, null, null, 280000, 0, null, 0, 0, 0, 1, 'active', null, null],
    [12, `${prefix}-00012`, 'learning_licence', 'Deepak S', '9847011212', 'male', '2002-03-11', 'LMV', `${prefix}-APP-0012`, 'learners_applied', '2026-12-07', todayPlus1, null, null, 1, 1000000, 0, null, 25, 4, 0, 0, 'active', null, null],
    [13, `${prefix}-00013`, 'learning', 'Fathima K', '9847011213', 'female', '2001-10-21', 'LMV', null, 'enrolled', '2026-12-08', null, null, null, 1, 650000, 50000, 'Family discount', 25, 4, 0, 0, 'active', null, null],
    [14, `${prefix}-00014`, 'learning_licence', 'Rohan Lal', '9847011214', 'male', '1999-03-15', 'LMV', `${prefix}-APP-0014`, 'licence_issued', '2026-07-15', null, '2026-08-02', '2026-09-20', 1, 950000, 0, null, 25, 4, 0, 0, 'active', 'KL1020260001234', '2026-10-05'],
    [15, `${prefix}-00015`, 'licence_only', 'Lakshmi R', '9847011215', 'female', '1995-08-19', 'LMV', `${prefix}-APP-0015`, 'licence_issued', '2026-05-15', null, '2026-06-01', '2026-07-15', null, 350000, 0, null, 0, 0, 0, 0, 'active', 'KL1020260000777', '2026-08-01'],
    [16, `${prefix}-00016`, 'learning', 'Nithin M', '9847011216', 'male', '1998-01-25', 'LMV', null, 'enrolled', '2026-10-01', null, null, null, 1, 700000, 0, null, 25, 4, 0, 0, 'active', null, null],
  ] as const;

  const studentStmts = studentsSeed.map((s) =>
    db
      .prepare(
        `INSERT INTO students (
          id, uid, code, category, name, whatsapp, gender, dob, licence_class, licence_app_no, stage,
          enrol_date, learners_test_date, learners_passed_on, test_date, instructor_staff_id,
          total_fee_paise, discount_paise, discount_reason,
          total_classes, hours_per_class, wa_blocked, wa_invalid, status,
          archived_at, archived_reason, licence_no, licence_issued_on,
          created_at, created_by, created_by_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
      .bind(
        s[0],
        `${prefix}-stu-${s[0]}`,
        s[1],
        s[2],
        s[3],
        s[4],
        s[5],
        s[6],
        s[7],
        s[8],
        s[9],
        s[10],
        s[11],
        s[12],
        s[13],
        s[14],
        s[15],
        s[16],
        s[17],
        s[18],
        s[19],
        s[20],
        s[21],
        s[22],
        null,
        null,
        s[23],
        s[24],
        SEED_AT,
        s[0] === 13 ? 'Priya' : 'Owner',
      ),
  );
  await db.batch(studentStmts);

  // Seed payments (triggers maintain students.paid_paise)
  const paymentsSeed = [
    [1, 2, 'payment', `${prefix}-R-000001`, 300000, 'cash', '2026-11-20', null],
    [2, 2, 'payment', `${prefix}-R-000002`, 200000, 'upi', '2026-12-01', null],
    [3, 3, 'payment', `${prefix}-R-000003`, 950000, 'bank', '2026-11-15', null],
    [4, 4, 'payment', `${prefix}-R-000004`, 400000, 'cash', '2026-11-01', null],
    [5, 6, 'payment', `${prefix}-R-000005`, 350000, 'upi', '2026-12-02', null],
    [6, 7, 'payment', `${prefix}-R-000006`, 200000, 'cash', '2026-12-03', null],
    [7, 9, 'payment', `${prefix}-R-000007`, 200000, 'cash', '2026-11-18', null],
    [8, 10, 'payment', `${prefix}-R-000008`, 100000, 'cash', '2026-11-25', null],
    [9, 12, 'payment', `${prefix}-R-000009`, 800000, 'cash', '2026-12-07', null],
    [10, 12, 'refund', `${prefix}-R-000010`, 200000, 'cash', '2026-12-08', 'Overpaid fee refund'],
    [11, 14, 'payment', `${prefix}-R-000011`, 950000, 'cash', '2026-07-15', null],
    [12, 15, 'payment', `${prefix}-R-000012`, 350000, 'cash', '2026-05-15', null],
    [13, 16, 'payment', `${prefix}-R-000013`, 700000, 'cash', '2026-10-01', null],
  ] as const;

  await db.batch(
    paymentsSeed.map((p) =>
      db
        .prepare(
          `INSERT INTO payments (id, uid, student_id, kind, receipt_no, amount_paise, method, paid_on, note, created_at, created_by, created_by_name)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Owner')`,
        )
        .bind(p[0], `${prefix}-pay-${p[0]}`, p[1], p[2], p[3], p[4], p[5], p[6], p[7], SEED_AT),
    ),
  );

  // Archive A09 after its payment was recorded while active (real lifecycle, satisfies payments_guard_insert trigger)
  await db
    .prepare(
      `UPDATE students SET status = 'archived', archived_at = ?, archived_reason = 'Moved away' WHERE id = 9`,
    )
    .bind(SEED_AT)
    .run();

  // Seed class_log rows (triggers maintain students.completed_classes)
  const classCounts: Array<[number, number, number]> = [
    [2, 12, 1],
    [3, 24, 1],
    [4, 25, 1],
    [7, 5, 2],
    [10, 3, 1],
    [14, 25, 1],
    [16, 25, 1],
  ];
  const classStmts: D1PreparedStatement[] = [];
  let classId = 1;
  for (const [stuId, count, instId] of classCounts) {
    for (let i = 0; i < count; i += 1) {
      classStmts.push(
        db
          .prepare(
            `INSERT INTO class_log (id, uid, student_id, kind, delta, class_date, instructor_staff_id, created_at, created_by, created_by_name)
             VALUES (?, ?, ?, 'class', 1, '2026-12-10', ?, ?, 1, 'Owner')`,
          )
          .bind(classId, `${prefix}-cls-${classId}`, stuId, instId, SEED_AT),
      );
      classId += 1;
    }
  }
  await db.batch(classStmts);

  // Groups & Road Safety Classes
  const branchLabel = prefix === 'PLK' ? 'Pulikkal' : 'Branch 2';
  await db.batch([
    db.prepare(`UPDATE counters SET value = 16 WHERE name = 'student'`),
    db.prepare(`UPDATE counters SET value = 13 WHERE name = 'receipt'`),
    db
      .prepare(
        `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, wa_group_jid, invite_link, created_at, created_by, created_by_name)
         VALUES (1, ?, ?, 'male', '2026-12-01', '2026-12-31', 'ready', ?, 'https://chat.whatsapp.com/boysdec2026', ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-grp-1`, `${branchLabel} Boys Dec 2026`, `${prefix}boys@g.us`, SEED_AT),
    db
      .prepare(
        `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, wa_group_jid, invite_link, created_at, created_by, created_by_name)
         VALUES (2, ?, ?, 'female', '2026-12-01', '2026-12-31', 'ready', ?, 'https://chat.whatsapp.com/girlsdec2026', ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-grp-2`, `${branchLabel} Girls Dec 2026`, `${prefix}girls@g.us`, SEED_AT),
    db
      .prepare(
        `INSERT INTO group_members (id, group_id, student_id, source, added_at, added_by, added_by_name, invite_sent_at, wa_added_at)
         VALUES (1, 1, 2, 'learners_passed', ?, 1, 'Owner', ?, ?)`,
      )
      .bind(SEED_AT, SEED_AT, SEED_AT),
    db
      .prepare(
        `INSERT INTO group_members (id, group_id, student_id, source, added_at, added_by, added_by_name, invite_sent_at, wa_added_at)
         VALUES (2, 2, 3, 'learners_passed', ?, 1, 'Owner', ?, ?)`,
      )
      .bind(SEED_AT, SEED_AT, SEED_AT),
    db
      .prepare(
        // A04 (docs/13 section 2): sent the link, not joined. The link went out yesterday (D-129), so "Bring in" on
        // the test clock's day can send it again: `already_today` is for a link sent today (BR-GRP-16).
        `INSERT INTO group_members (id, group_id, student_id, source, added_at, added_by, added_by_name, invite_sent_at, wa_added_at)
         VALUES (3, 2, 4, 'learners_passed', ?, 1, 'Owner', ?, NULL)`,
      )
      .bind(SEED_AT, `${addDays(today, -1)}T04:30:00Z`),
    db
      .prepare(
        `INSERT INTO safety_classes (id, uid, name, class_date, start_time, place, reminders_json, status, created_at, created_by, created_by_name)
         VALUES (1, ?, 'Road Safety Class', '2026-12-13', '09:00', 'Main Hall', '[{"days_before":1,"time":"18:00"},{"days_before":0,"time":"07:00"}]', 'done', ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-saf-1`, SEED_AT),
    db
      .prepare(
        `INSERT INTO safety_classes (id, uid, name, class_date, start_time, place, reminders_json, status, created_at, created_by, created_by_name)
         VALUES (2, ?, 'Road Safety Class', ?, '09:00', 'Main Hall', '[{"days_before":1,"time":"18:00"},{"days_before":0,"time":"07:00"}]', 'scheduled', ?, 1, 'Owner')`,
      )
      .bind(`${prefix}-saf-2`, todayPlus1, SEED_AT),
    db
      .prepare(
        `INSERT INTO safety_class_attendance (safety_class_id, student_id, status, marked_at, marked_by, marked_by_name)
         VALUES (1, 4, 'present', '2026-12-13T04:00:00Z', 1, 'Owner')`,
      ),
    db
      .prepare(
        `INSERT INTO safety_class_attendance (safety_class_id, student_id, status, marked_at, marked_by, marked_by_name)
         VALUES (1, 3, 'absent', '2026-12-13T04:00:00Z', 1, 'Owner')`,
      ),
    db.prepare(`INSERT INTO safety_class_attendance (safety_class_id, student_id, status) VALUES (2, 2, 'invited')`),
    db.prepare(`INSERT INTO safety_class_attendance (safety_class_id, student_id, status) VALUES (2, 3, 'invited')`),
  ]);

  if (prefix === 'PLK') {
    const vehiclesJson = JSON.stringify([
      { vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', active: true },
      { vehicle_no: 'KL10CD5678', label: 'Bolero', fuel: 'diesel', active: true },
      { vehicle_no: 'KL10EF9012', label: 'Old Alto', fuel: 'petrol', active: false },
    ]);
    await db
      .prepare(`UPDATE settings SET value_json = ?1, updated_at = ?2, updated_by_name = 'System' WHERE key = 'vehicles'`)
      .bind(vehiclesJson, SEED_AT)
      .run();

    const cats = await db
      .prepare(`SELECT id, system_key FROM expense_categories WHERE system_key IN ('petrol','vehicle','paperwork')`)
      .all<{ id: number; system_key: string }>();
    const catByKey = new Map(cats.results.map((c) => [c.system_key, c.id]));
    const petrolCatId = catByKey.get('petrol')!;
    const vehicleCatId = catByKey.get('vehicle')!;
    const paperworkCatId = catByKey.get('paperwork')!;

    const dMinus = (n: number) => addDays(today, -n);

    // L01 to L08 (docs/13 §2)
    await db.batch([
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (1, 'PLK-vlog-1', ?, 'KL10AB1234', 4, 45000, 45040, 'petrol', NULL, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(dMinus(7), SEED_AT),
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (2, 'PLK-vlog-2', ?, 'KL10AB1234', 4, 45040, 45080, 'petrol', NULL, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(dMinus(6), SEED_AT),
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (3, 'PLK-vlog-3', ?, 'KL10AB1234', 4, 45080, 45120, 'petrol', NULL, ?, 7, 'Ravi', ?, 2, 'Priya', 'Entered twice')`,
        )
        .bind(dMinus(5), SEED_AT, SEED_AT),
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (4, 'PLK-vlog-4', ?, 'KL10AB1234', 4, 45120, 45160, 'petrol', NULL, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(dMinus(4), SEED_AT),
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (5, 'PLK-vlog-5', ?, 'KL10AB1234', 4, 45160, 45200, 'petrol', NULL, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(dMinus(3), SEED_AT),
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (6, 'PLK-vlog-6', ?, 'KL10AB1234', 4, 45200, 45240, 'petrol', NULL, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(dMinus(2), SEED_AT),
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (7, 'PLK-vlog-7', ?, 'KL10AB1234', 4, 45240, 45280, 'petrol', NULL, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(dMinus(1), SEED_AT),
      db
        .prepare(
          `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (8, 'PLK-vlog-8', ?, 'KL10CD5678', 2, 82000, 82060, 'diesel', NULL, ?, 1, 'Owner', NULL, NULL, NULL, NULL)`,
        )
        .bind(dMinus(1), SEED_AT),
      // Linked vehicle log transactions (ids 1..5)
      db
        .prepare(
          `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, note, vehicle_no, litres_milli, odometer_km, vehicle_log_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (1, 'PLK-txn-1', 'expense', ?, 100000, ?, 'cash', NULL, 'KL10AB1234', 10000, 45040, 1, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(petrolCatId, dMinus(7), SEED_AT),
      db
        .prepare(
          `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, note, vehicle_no, litres_milli, odometer_km, vehicle_log_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (2, 'PLK-txn-2', 'expense', ?, 50000, ?, 'cash', NULL, 'KL10AB1234', 5000, 45120, 3, ?, 7, 'Ravi', ?, 2, 'Priya', 'Entered twice')`,
        )
        .bind(petrolCatId, dMinus(5), SEED_AT, SEED_AT),
      db
        .prepare(
          `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, note, vehicle_no, litres_milli, odometer_km, vehicle_log_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (3, 'PLK-txn-3', 'expense', ?, 105000, ?, 'upi', NULL, 'KL10AB1234', 10500, 45160, 4, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(petrolCatId, dMinus(4), SEED_AT),
      db
        .prepare(
          `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, note, vehicle_no, litres_milli, odometer_km, vehicle_log_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (4, 'PLK-txn-4', 'expense', ?, 35000, ?, 'cash', 'Puncture repair', NULL, NULL, NULL, 6, ?, 7, 'Ravi', NULL, NULL, NULL, NULL)`,
        )
        .bind(vehicleCatId, dMinus(2), SEED_AT),
      db
        .prepare(
          `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, note, vehicle_no, litres_milli, odometer_km, vehicle_log_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES (5, 'PLK-txn-5', 'expense', ?, 180000, ?, 'cash', NULL, 'KL10CD5678', 20000, 82060, 8, ?, 1, 'Owner', NULL, NULL, NULL, NULL)`,
        )
        .bind(petrolCatId, dMinus(1), SEED_AT),
      // J01 to J06 (J05 inserted as 'received' first so transactions_job_guard permits its payment)
      db
        .prepare(
          `INSERT INTO paperwork_jobs (id, uid, customer_name, phone, vehicle_no, kind, agreed_fee_paise, status, cancel_reason, received_on, note, created_at, created_by, created_by_name)
           VALUES
             (1, 'PLK-job-1', 'Anil Kumar', '9847000101', 'KL10AA1111', 'OWNERSHIP', 150000, 'received', NULL, ?, NULL, ?, 2, 'Priya'),
             (2, 'PLK-job-2', 'Beena Thomas', '9847000102', 'KL10BB2222', 'RC', 100000, 'submitted', NULL, ?, NULL, ?, 2, 'Priya'),
             (3, 'PLK-job-3', 'Faisal K', '9847000103', 'KL10CC3333', 'HP', 100000, 'finished', NULL, ?, NULL, ?, 2, 'Priya'),
             (4, 'PLK-job-4', 'Gopi Nair', '9847000104', NULL, 'LIC_RENEWAL', 80000, 'delivered', NULL, ?, NULL, ?, 2, 'Priya'),
             (5, 'PLK-job-5', 'Hari Das', '9847000105', 'KL10DD4444', 'FITNESS', 100000, 'received', NULL, ?, NULL, ?, 2, 'Priya'),
             (6, 'PLK-job-6', 'Jaya Menon', '9847000106', 'KL10EE5555', 'BRAKE', 50000, 'delivered', NULL, ?, NULL, ?, 2, 'Priya')`,
        )
        .bind(
          dMinus(1), SEED_AT,
          dMinus(5), SEED_AT,
          dMinus(6), SEED_AT,
          dMinus(8), SEED_AT,
          dMinus(3), SEED_AT,
          dMinus(4), SEED_AT,
        ),
      // Linked paperwork payments (ids 6..11)
      db
        .prepare(
          `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, job_id, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
           VALUES
             (6, 'PLK-txn-6', 'income', ?, 50000, ?, 'cash', 2, ?, 2, 'Priya', NULL, NULL, NULL, NULL),
             (7, 'PLK-txn-7', 'income', ?, 100000, ?, 'upi', 3, ?, 2, 'Priya', NULL, NULL, NULL, NULL),
             (8, 'PLK-txn-8', 'income', ?, 80000, ?, 'cash', 4, ?, 2, 'Priya', NULL, NULL, NULL, NULL),
             (9, 'PLK-txn-9', 'income', ?, 20000, ?, 'cash', 5, ?, 2, 'Priya', NULL, NULL, NULL, NULL),
             (10, 'PLK-txn-10', 'income', ?, 30000, ?, 'cash', 6, ?, 2, 'Priya', NULL, NULL, NULL, NULL),
             (11, 'PLK-txn-11', 'income', ?, 20000, ?, 'upi', 6, ?, 2, 'Priya', ?, 2, 'Priya', 'Entered twice')`,
        )
        .bind(
          paperworkCatId, dMinus(5), SEED_AT,
          paperworkCatId, dMinus(4), SEED_AT,
          paperworkCatId, dMinus(6), SEED_AT,
          paperworkCatId, dMinus(3), SEED_AT,
          paperworkCatId, dMinus(2), SEED_AT,
          paperworkCatId, dMinus(2), SEED_AT, SEED_AT,
        ),
      // Cancel J05 after its payment was recorded
      db
        .prepare(
          `UPDATE paperwork_jobs SET status = 'cancelled', cancel_reason = 'Customer took the papers back', updated_at = ?, updated_by = 2, updated_by_name = 'Priya' WHERE id = 5`,
        )
        .bind(SEED_AT),
    ]);
  }
}

export async function seedTestDatabases(env: ProvidedEnv): Promise<void> {
  await applyD1Migrations(env.DB_CENTRAL, env.CENTRAL_MIGRATIONS);
  await applyD1Migrations(env.DB_BRANCH_PULIKKAL, env.BRANCH_MIGRATIONS);
  await applyD1Migrations(env.DB_BRANCH_BRANCH2, env.BRANCH_MIGRATIONS);

  const existingUsers = await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM users').first<{ c: number }>();
  if ((existingUsers?.c ?? 0) === 0) {
    const hashes = await getSamplePasswordHashes();
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare(
        `INSERT INTO wa_senders (id, label, phone, status, desired, connected_at, created_at)
         VALUES (1, 'Test number', '919847000000', 'connected', 'idle', ?, ?)`,
      ).bind(SEED_AT, SEED_AT),
      env.DB_CENTRAL.prepare('UPDATE branches SET wa_sender_id = 1 WHERE id = 1'),
      env.DB_CENTRAL.prepare(
        `INSERT INTO users (id, email, name, role, branch_id, staff_id, active, created_at, username, password_hash, password_set_at)
         VALUES
           (1, 'owner@test', 'Owner', 'super_admin', NULL, NULL, 1, ?, 'owner', ?, ?),
           (2, 'staff.a@test', 'Priya', 'staff', 1, 3, 1, ?, 'staff.a', ?, ?),
           (3, 'instructor.a@test', 'Arun', 'instructor', 1, 1, 1, ?, 'instructor.a', ?, ?),
           (4, 'staff.b@test', 'Staff B', 'staff', 2, 3, 1, ?, 'staff.b', ?, ?),
           (5, 'instructor.b@test', 'Instructor B', 'instructor', 2, 1, 1, ?, 'instructor.b', ?, ?),
           (6, 'inactive@test', 'Inactive Staff', 'staff', 1, NULL, 0, ?, 'inactive', ?, ?),
           (7, 'vehicle.a@test', 'Ravi', 'vehicle_incharge', 1, 4, 1, ?, 'vehicle.a', ?, ?)`,
      ).bind(
        SEED_AT, hashes[0], SEED_AT,
        SEED_AT, hashes[1], SEED_AT,
        SEED_AT, hashes[2], SEED_AT,
        SEED_AT, hashes[3], SEED_AT,
        SEED_AT, hashes[4], SEED_AT,
        SEED_AT, hashes[5], SEED_AT,
        SEED_AT, hashes[6], SEED_AT,
      ),
    ]);
  }

  await seedBranchData(env.DB_BRANCH_PULIKKAL, 'PLK', 2, 3, 7);
  // branch2 has no Vehicle In-charge.
  await seedBranchData(env.DB_BRANCH_BRANCH2, 'PM2', 4, 5, null);
}

export async function signInAs(
  email: string,
  client: 'web' | 'android' = 'web',
): Promise<{ cookie?: string; token?: string }> {
  const res = await SELF.fetch('http://example.com/api/test/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client': client,
      ...(client === 'web' ? { 'X-Requested-With': 'pulikkal' } : {}),
    },
    body: JSON.stringify({ email, client }),
  });

  if (!res.ok) {
    throw new Error(`signInAs(${email}) failed with ${res.status}: ${await res.text()}`);
  }

  if (client === 'android') {
    const body = (await res.json()) as { token: string };
    return { token: body.token };
  }

  const setCookie = res.headers.get('Set-Cookie') ?? '';
  const match = /(sid=[^;]+)/.exec(setCookie);
  return { cookie: match ? match[1] : undefined };
}

export function authHeaders(
  session: { cookie?: string; token?: string },
  extra: Record<string, string> = {},
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (session.token) {
    headers['Authorization'] = `Bearer ${session.token}`;
    headers['X-Client'] = 'android';
  } else if (session.cookie) {
    headers['Cookie'] = session.cookie;
    headers['Origin'] = 'http://localhost:5173';
    headers['X-Requested-With'] = 'pulikkal';
    headers['X-Client'] = 'web';
  }
  return headers;
}
