import { applyD1Migrations, env } from 'cloudflare:test';
import { TEMPLATE_DEFAULTS } from '@pulikkal/shared/template-defaults';
import { beforeAll, describe, expect, it } from 'vitest';
import { BRANCH_TABLES } from '../../src/db/branch.schema';
import { CENTRAL_TABLES } from '../../src/db/central.schema';
import { createBranchDb, createCentralDb } from '../../src/db/client';

describe('Migrations, seeds, triggers, and Drizzle parity (P1-T02, P1-T03)', () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB_CENTRAL, env.CENTRAL_MIGRATIONS);
    await applyD1Migrations(env.DB_BRANCH_PULIKKAL, env.BRANCH_MIGRATIONS);
    await applyD1Migrations(env.DB_BRANCH_BRANCH2, env.BRANCH_MIGRATIONS);
  });

  it('T-OPS-01 applies central and branch migrations, passes Drizzle SELECT LIMIT 0 parity, and has exact seeds', async () => {
    const centralDb = createCentralDb(env.DB_CENTRAL);
    for (const table of Object.values(CENTRAL_TABLES)) {
      const rows = await centralDb.select().from(table).limit(0);
      expect(rows).toEqual([]);
    }

    const centralBranches = await centralDb.select().from(CENTRAL_TABLES.branches);
    expect(centralBranches.map((b) => b.slug)).toEqual(['pulikkal', 'branch2']);

    for (const branchBinding of [env.DB_BRANCH_PULIKKAL, env.DB_BRANCH_BRANCH2]) {
      const branchDb = createBranchDb(branchBinding);
      for (const table of Object.values(BRANCH_TABLES)) {
        const rows = await branchDb.select().from(table).limit(0);
        expect(rows).toEqual([]);
      }

      const counterRows = await branchDb.select().from(BRANCH_TABLES.counters);
      expect(counterRows.map((c) => c.name).sort()).toEqual(['receipt', 'student']);

      const settingRows = await branchDb.select().from(BRANCH_TABLES.settings);
      expect(settingRows.map((s) => s.key).sort()).toEqual([
        'class_defaults',
        'fee_reminder',
        'groups',
        'licence_classes',
        'paperwork_kinds',
        'payment_qr',
        'profile',
        'safety_class',
        'test_reminder',
        'vehicles',
        'welcome',
      ]);

      const categoryRows = await branchDb.select().from(BRANCH_TABLES.expenseCategories);
      expect(categoryRows).toHaveLength(12);
      expect(
        categoryRows
          .filter((c) => c.system_key !== null)
          .map((c) => c.system_key)
          .sort(),
      ).toEqual(['paperwork', 'petrol', 'salary', 'vehicle']);

      const templateRows = await branchDb.select().from(BRANCH_TABLES.waTemplates);
      expect(templateRows).toHaveLength(12);
      for (const row of templateRows) {
        // A Windows checkout reads the SQL seed with CRLF line ends; the comparison is on LF.
        expect(row.body.replace(/\r\n/g, '\n')).toBe(
          TEMPLATE_DEFAULTS[row.kind as keyof typeof TEMPLATE_DEFAULTS],
        );
        expect(row.enabled).toBe(1);
      }

      const groupsSetting = settingRows.find((s) => s.key === 'groups');
      expect(groupsSetting).toBeDefined();
      expect(JSON.parse(groupsSetting!.value_json)).toEqual({
        name_pattern: '{branch} {gender} {month} {year}',
      });
    }
  });

  it('central 0003 adds users.must_change_password: 0 by default, and only 0 or 1 (D-121)', async () => {
    const db = env.DB_CENTRAL;
    await db
      .prepare(
        `INSERT INTO users (email, name, role, branch_id, active, created_at)
         VALUES ('must.change@test', 'Must Change', 'staff', 1, 1, '2026-12-20T04:30:00Z')`,
      )
      .run();
    const row = await db
      .prepare("SELECT must_change_password FROM users WHERE email = 'must.change@test'")
      .first<{ must_change_password: number }>();
    expect(row?.must_change_password).toBe(0);

    await db.prepare("UPDATE users SET must_change_password = 1 WHERE email = 'must.change@test'").run();
    await expect(
      db.prepare("UPDATE users SET must_change_password = 2 WHERE email = 'must.change@test'").run(),
    ).rejects.toThrow();
    await expect(
      db.prepare("UPDATE users SET must_change_password = NULL WHERE email = 'must.change@test'").run(),
    ).rejects.toThrow();
  });

  it('central 0004 adds push_tokens with unique token and index push_tokens_user (D-119)', async () => {
    const db = env.DB_CENTRAL;
    await db
      .prepare(
        `INSERT INTO users (email, name, role, branch_id, active, created_at)
         VALUES ('push.u1@test', 'Push U1', 'staff', 1, 1, '2026-12-20T04:30:00Z'),
                ('push.u2@test', 'Push U2', 'staff', 1, 1, '2026-12-20T04:30:00Z')`,
      )
      .run();
    const u1 = await db
      .prepare("SELECT id FROM users WHERE email = 'push.u1@test'")
      .first<{ id: number }>();
    const u2 = await db
      .prepare("SELECT id FROM users WHERE email = 'push.u2@test'")
      .first<{ id: number }>();

    await db
      .prepare(
        `INSERT INTO push_tokens (user_id, token, device_label, created_at, last_seen_at)
         VALUES (?, 'ExponentPushToken[mig0004abc]', 'Pixel 8', '2026-12-20T04:30:00Z', '2026-12-20T04:30:00Z')`,
      )
      .bind(u1!.id)
      .run();

    await expect(
      db
        .prepare(
          `INSERT INTO push_tokens (user_id, token, device_label, created_at, last_seen_at)
           VALUES (?, 'ExponentPushToken[mig0004abc]', 'Other Phone', '2026-12-20T04:31:00Z', '2026-12-20T04:31:00Z')`,
        )
        .bind(u2!.id)
        .run(),
    ).rejects.toThrow(/UNIQUE constraint failed/);

    const idx = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'push_tokens_user'")
      .first<{ name: string }>();
    expect(idx?.name).toBe('push_tokens_user');
  });

  it('T-VAL-05 rejects unknown enum, negative amount, end_date < start_date, discount without reason, and classes on licence_only', async () => {
    const db = env.DB_BRANCH_PULIKKAL;

    await expect(
      db
        .prepare(
          `INSERT INTO students (uid, code, category, name, whatsapp, licence_class, enrol_date, total_fee_paise, created_at, created_by, created_by_name)
           VALUES ('u-enum', 'PLK-99001', 'invalid_cat', 'Test', '9847000001', 'LMV', '2026-12-20', 100000, '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .run(),
    ).rejects.toThrow();

    await expect(
      db
        .prepare(
          `INSERT INTO students (uid, code, category, name, whatsapp, licence_class, enrol_date, total_fee_paise, created_at, created_by, created_by_name)
           VALUES ('u-neg', 'PLK-99002', 'learning_licence', 'Test', '9847000002', 'LMV', '2026-12-20', -100, '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .run(),
    ).rejects.toThrow();

    await expect(
      db
        .prepare(
          `INSERT INTO groups (uid, name, gender, start_date, end_date, created_at, created_by, created_by_name)
           VALUES ('g-bad', 'Bad Group', 'male', '2026-12-20', '2026-12-10', '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .run(),
    ).rejects.toThrow();

    await expect(
      db
        .prepare(
          `INSERT INTO students (uid, code, category, name, whatsapp, licence_class, enrol_date, total_fee_paise, discount_paise, discount_reason, created_at, created_by, created_by_name)
           VALUES ('u-disc', 'PLK-99003', 'learning_licence', 'Test', '9847000003', 'LMV', '2026-12-20', 900000, 50000, NULL, '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .run(),
    ).rejects.toThrow();

    await expect(
      db
        .prepare(
          `INSERT INTO students (uid, code, category, name, whatsapp, licence_class, enrol_date, total_fee_paise, total_classes, created_at, created_by, created_by_name)
           VALUES ('u-lo', 'PLK-99004', 'licence_only', 'Test', '9847000004', 'LMV', '2026-12-20', 350000, 25, '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .run(),
    ).rejects.toThrow();
  });

  it('T-FEE-11 and T-CLS-11 enforce immutability on payments and class_log via triggers', async () => {
    const db = env.DB_BRANCH_PULIKKAL;

    await db
      .prepare(
        `INSERT INTO students (uid, code, category, name, whatsapp, licence_class, enrol_date, total_fee_paise, total_classes, hours_per_class, created_at, created_by, created_by_name)
         VALUES ('stu-trig-1', 'PLK-99010', 'learning_licence', 'Trigger Student', '9847000010', 'LMV', '2026-12-20', 950000, 25, 4, '2026-12-20T04:30:00Z', 1, 'Owner')`,
      )
      .run();

    const student = await db
      .prepare(`SELECT id FROM students WHERE uid = 'stu-trig-1'`)
      .first<{ id: number }>();
    const studentId = student!.id;

    await db
      .prepare(
        `INSERT INTO payments (uid, student_id, kind, receipt_no, amount_paise, method, paid_on, created_at, created_by, created_by_name)
         VALUES ('pay-trig-1', ?, 'payment', 'PLK-R-990001', 100000, 'cash', '2026-12-20', '2026-12-20T04:30:00Z', 1, 'Owner')`,
      )
      .bind(studentId)
      .run();

    await expect(
      db.prepare(`UPDATE payments SET amount_paise = 200000 WHERE uid = 'pay-trig-1'`).run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    await expect(
      db.prepare(`UPDATE payments SET paid_on = '2026-12-19' WHERE uid = 'pay-trig-1'`).run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    await expect(
      db.prepare(`UPDATE payments SET note = 'edited' WHERE uid = 'pay-trig-1'`).run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    await expect(
      db.prepare(`DELETE FROM payments WHERE uid = 'pay-trig-1'`).run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    // Void once is allowed; un-voiding is refused.
    await db
      .prepare(
        `UPDATE payments SET voided_at = '2026-12-20T05:00:00Z', voided_by = 1, voided_by_name = 'Owner', void_reason = 'Mistake entry' WHERE uid = 'pay-trig-1'`,
      )
      .run();

    await expect(
      db
        .prepare(`UPDATE payments SET voided_at = NULL, void_reason = NULL WHERE uid = 'pay-trig-1'`)
        .run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    // T-CLS-11: class_log immutability
    await db
      .prepare(
        `INSERT INTO class_log (uid, student_id, kind, delta, class_date, created_at, created_by, created_by_name)
         VALUES ('cls-trig-1', ?, 'class', 1, '2026-12-20', '2026-12-20T04:30:00Z', 1, 'Owner')`,
      )
      .bind(studentId)
      .run();

    await expect(
      db.prepare(`UPDATE class_log SET delta = 2 WHERE uid = 'cls-trig-1'`).run(),
    ).rejects.toThrow(/CLASS_LOG_IMMUTABLE/);

    await expect(
      db.prepare(`DELETE FROM class_log WHERE uid = 'cls-trig-1'`).run(),
    ).rejects.toThrow(/CLASS_LOG_IMMUTABLE/);
  });

  it('uses indexes in EXPLAIN QUERY PLAN for students list, payments by date, and outbox queue', async () => {
    const db = env.DB_BRANCH_PULIKKAL;

    const stuPlan = await db
      .prepare(`EXPLAIN QUERY PLAN SELECT id FROM students WHERE status = 'active' AND category = 'learning_licence' ORDER BY id`)
      .all<{ detail: string }>();
    expect(stuPlan.results.some((r) => /USING INDEX|USING COVERING INDEX/i.test(r.detail))).toBe(true);

    const payPlan = await db
      .prepare(`EXPLAIN QUERY PLAN SELECT id FROM payments WHERE paid_on = '2026-12-20' ORDER BY id`)
      .all<{ detail: string }>();
    expect(payPlan.results.some((r) => /USING INDEX|USING COVERING INDEX/i.test(r.detail))).toBe(true);

    const waPlan = await db
      .prepare(`EXPLAIN QUERY PLAN SELECT id FROM wa_outbox WHERE status = 'pending' AND send_after <= '2026-12-20T04:30:00Z' ORDER BY priority, send_after, id`)
      .all<{ detail: string }>();
    expect(waPlan.results.some((r) => /USING INDEX|USING COVERING INDEX/i.test(r.detail))).toBe(true);

    const learnersTestPlan = await db
      .prepare(
        `EXPLAIN QUERY PLAN SELECT id FROM students WHERE status = 'active' AND learners_test_date IS NOT NULL AND learners_test_date = '2026-12-20'`,
      )
      .all<{ detail: string }>();
    expect(learnersTestPlan.results.map((r) => r.detail).join(' | ')).toMatch(
      /students_learners_test_date/i,
    );

    await expect(
      db
        .prepare(
          `INSERT INTO wa_templates (kind, body, enabled, updated_at) VALUES ('unknown_kind', 'hi', 1, '2026-12-20T00:00:00Z')`,
        )
        .run(),
    ).rejects.toThrow();

    // T-VEH-04, T-VEH-06, T-TXN-09, T-JOB-04 SQL guards (P6-T18)
    await db
      .prepare(
        `INSERT INTO staff (id, uid, name, phone, designation, is_instructor, monthly_salary_paise, active, created_at, created_by, created_by_name)
         VALUES (99, 'stf-mig-99', 'Mig Driver', '9847999999', 'Driver', 0, 1500000, 1, '2026-12-20T00:00:00Z', 1, 'Owner')`,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO vehicle_logs (id, uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, created_at, created_by, created_by_name)
         VALUES (99, 'vlog-mig-99', '2026-12-20', 'KL10AB1234', 99, 100, 150, 'petrol', '2026-12-20T00:00:00Z', 1, 'Owner')`,
      )
      .run();

    await expect(
      db
        .prepare(
          `INSERT INTO vehicle_logs (uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, created_at, created_by, created_by_name)
           VALUES ('vlog-mig-dup', '2026-12-20', 'KL10AB1234', 99, 150, 160, 'petrol', '2026-12-20T00:00:00Z', 1, 'Owner')`,
        )
        .run(),
    ).rejects.toThrow(/UNIQUE constraint failed/);

    await expect(
      db.prepare(`UPDATE vehicle_logs SET end_km = 160 WHERE id = 99`).run(),
    ).rejects.toThrow(/VEHICLE_LOG_IMMUTABLE/);
    await expect(
      db.prepare(`DELETE FROM vehicle_logs WHERE id = 99`).run(),
    ).rejects.toThrow(/VEHICLE_LOG_IMMUTABLE/);

    await db
      .prepare(
        `INSERT INTO paperwork_jobs (id, uid, customer_name, phone, vehicle_no, kind, agreed_fee_paise, status, received_on, created_at, created_by, created_by_name)
         VALUES (99, 'job-mig-99', 'Mig Customer', '9847999998', 'KL10AB1234', 'RC', 100000, 'received', '2026-12-20', '2026-12-20T00:00:00Z', 1, 'Owner')`,
      )
      .run();

    const paperworkCat = await db
      .prepare(`SELECT id FROM expense_categories WHERE system_key = 'paperwork'`)
      .first<{ id: number }>();
    const petrolCat = await db
      .prepare(`SELECT id FROM expense_categories WHERE system_key = 'petrol'`)
      .first<{ id: number }>();

    await db
      .prepare(
        `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, job_id, created_at, created_by, created_by_name)
         VALUES (98, 'txn-mig-98', 'income', ?, 50000, '2026-12-20', 'cash', 99, '2026-12-20T00:00:00Z', 1, 'Owner')`,
      )
      .bind(paperworkCat!.id)
      .run();

    await db
      .prepare(
        `INSERT INTO transactions (id, uid, type, category_id, amount_paise, txn_date, method, vehicle_no, litres_milli, odometer_km, vehicle_log_id, created_at, created_by, created_by_name)
         VALUES (99, 'txn-mig-99', 'expense', ?, 50000, '2026-12-20', 'cash', 'KL10AB1234', 5000, 150, 99, '2026-12-20T00:00:00Z', 1, 'Owner')`,
      )
      .bind(petrolCat!.id)
      .run();

    await expect(
      db.prepare(`UPDATE transactions SET amount_paise = 60000 WHERE id = 99`).run(),
    ).rejects.toThrow(/LINKED_ENTRY/);

    await expect(
      db.prepare(`UPDATE paperwork_jobs SET agreed_fee_paise = 10000 WHERE id = 99`).run(),
    ).rejects.toThrow(/FEE_BELOW_PAID/);

    await expect(
      db.prepare(`DELETE FROM paperwork_jobs WHERE id = 99`).run(),
    ).rejects.toThrow(/JOB_IMMUTABLE/);
  });

  it('branch 0007 adds deleting column (0 default, 0/1 check) and scopes delete triggers strictly to deleting = 1 (D-120)', async () => {
    const emptyCol = await env.DB_BRANCH_BRANCH2
      .prepare("SELECT dflt_value FROM pragma_table_info('students') WHERE name = 'deleting'")
      .first<{ dflt_value: string }>();
    expect(emptyCol?.dflt_value).toBe('0');

    const db = env.DB_BRANCH_PULIKKAL;

    await db
      .prepare(
        `INSERT INTO staff (uid, name, phone, designation, is_instructor, created_at, created_by, created_by_name)
         VALUES ('stf-mig-0007', 'Mig Instructor', '9847099007', 'Instructor', 1, '2026-12-20T04:30:00Z', 1, 'Owner')`,
      )
      .run();
    const staffRow = await db
      .prepare(`SELECT id FROM staff WHERE uid = 'stf-mig-0007'`)
      .first<{ id: number }>();

    await db
      .prepare(
        `INSERT INTO students (uid, code, category, name, whatsapp, licence_class, enrol_date, total_fee_paise, total_classes, hours_per_class, created_at, created_by, created_by_name)
         VALUES ('stu-0007-a', 'PLK-99071', 'learning_licence', 'Del Student A', '9847099071', 'LMV', '2026-12-20', 950000, 25, 4, '2026-12-20T04:30:00Z', 1, 'Owner'),
                ('stu-0007-b', 'PLK-99072', 'learning_licence', 'Keep Student B', '9847099072', 'LMV', '2026-12-20', 950000, 25, 4, '2026-12-20T04:30:00Z', 1, 'Owner')`,
      )
      .run();

    const sA = await db
      .prepare(`SELECT id, deleting FROM students WHERE uid = 'stu-0007-a'`)
      .first<{ id: number; deleting: number }>();
    const sB = await db
      .prepare(`SELECT id, deleting FROM students WHERE uid = 'stu-0007-b'`)
      .first<{ id: number; deleting: number }>();

    expect(sA?.deleting).toBe(0);
    expect(sB?.deleting).toBe(0);

    await expect(
      db.prepare(`UPDATE students SET deleting = 2 WHERE id = ?`).bind(sA!.id).run(),
    ).rejects.toThrow();
    await expect(
      db.prepare(`UPDATE students SET deleting = NULL WHERE id = ?`).bind(sA!.id).run(),
    ).rejects.toThrow();

    await db.batch([
      db
        .prepare(
          `INSERT INTO payments (uid, student_id, kind, receipt_no, amount_paise, method, paid_on, collected_by_staff_id, created_at, created_by, created_by_name)
           VALUES ('pay-0007-a', ?, 'payment', 'PLK-R-990071', 50000, 'cash', '2026-12-20', ?, '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .bind(sA!.id, staffRow!.id),
      db
        .prepare(
          `INSERT INTO payments (uid, student_id, kind, receipt_no, amount_paise, method, paid_on, collected_by_staff_id, created_at, created_by, created_by_name)
           VALUES ('pay-0007-b', ?, 'payment', 'PLK-R-990072', 60000, 'cash', '2026-12-20', ?, '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .bind(sB!.id, staffRow!.id),
      db
        .prepare(
          `INSERT INTO class_log (uid, student_id, kind, delta, class_date, created_at, created_by, created_by_name)
           VALUES ('cls-0007-a', ?, 'class', 1, '2026-12-20', '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .bind(sA!.id),
      db
        .prepare(
          `INSERT INTO class_log (uid, student_id, kind, delta, class_date, created_at, created_by, created_by_name)
           VALUES ('cls-0007-b', ?, 'class', 1, '2026-12-20', '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .bind(sB!.id),
    ]);

    const pA = await db.prepare(`SELECT id FROM payments WHERE uid = 'pay-0007-a'`).first<{ id: number }>();
    const pB = await db.prepare(`SELECT id FROM payments WHERE uid = 'pay-0007-b'`).first<{ id: number }>();

    await db
      .prepare(
        `INSERT INTO cash_handovers (uid, instructor_staff_id, amount_paise, received_on, created_at, created_by, created_by_name)
         VALUES ('ho-0007', ?, 110000, '2026-12-20', '2026-12-20T04:30:00Z', 1, 'Owner')`,
      )
      .bind(staffRow!.id)
      .run();
    const ho = await db
      .prepare(`SELECT id FROM cash_handovers WHERE uid = 'ho-0007'`)
      .first<{ id: number }>();

    await db.batch([
      db
        .prepare(`INSERT INTO cash_handover_items (handover_id, payment_id) VALUES (?, ?)`)
        .bind(ho!.id, pA!.id),
      db
        .prepare(`INSERT INTO cash_handover_items (handover_id, payment_id) VALUES (?, ?)`)
        .bind(ho!.id, pB!.id),
    ]);

    // While deleting = 0 everywhere, direct deletes on all three tables fail.
    await expect(
      db.prepare(`DELETE FROM cash_handover_items WHERE payment_id = ?`).bind(pA!.id).run(),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      db.prepare(`DELETE FROM payments WHERE id = ?`).bind(pA!.id).run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);
    await expect(
      db.prepare(`DELETE FROM class_log WHERE student_id = ?`).bind(sA!.id).run(),
    ).rejects.toThrow(/CLASS_LOG_IMMUTABLE/);

    await db
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary)
         VALUES ('2026-12-20T04:30:00Z', 1, 'Owner', 'super_admin', 'student.create', 'students', ?, ?, 'Seeded audit row')`,
      )
      .bind(sB!.id, sB!.id)
      .run();

    // Even when student A has deleting = 1 in the same batch, student B's rows, cash_handovers, and audit_log remain protected.
    await expect(
      db.batch([
        db.prepare(`UPDATE students SET deleting = 1 WHERE id = ?`).bind(sA!.id),
        db.prepare(`DELETE FROM cash_handover_items WHERE payment_id = ?`).bind(pB!.id),
      ]),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      db.batch([
        db.prepare(`UPDATE students SET deleting = 1 WHERE id = ?`).bind(sA!.id),
        db.prepare(`DELETE FROM payments WHERE id = ?`).bind(pB!.id),
      ]),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);
    await expect(
      db.batch([
        db.prepare(`UPDATE students SET deleting = 1 WHERE id = ?`).bind(sA!.id),
        db.prepare(`DELETE FROM class_log WHERE student_id = ?`).bind(sB!.id),
      ]),
    ).rejects.toThrow(/CLASS_LOG_IMMUTABLE/);
    await expect(
      db.batch([
        db.prepare(`UPDATE students SET deleting = 1 WHERE id = ?`).bind(sA!.id),
        db.prepare(`DELETE FROM cash_handovers WHERE id = ?`).bind(ho!.id),
      ]),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      db.batch([
        db.prepare(`UPDATE students SET deleting = 1 WHERE id = ?`).bind(sA!.id),
        db.prepare(`DELETE FROM audit_log WHERE id = (SELECT MIN(id) FROM audit_log)`),
      ]),
    ).rejects.toThrow(/AUDIT_IMMUTABLE/);

    // Confirm rollbacks left student A with deleting = 0 and all rows intact.
    const sAAfterRollback = await db
      .prepare(`SELECT deleting FROM students WHERE id = ?`)
      .bind(sA!.id)
      .first<{ deleting: number }>();
    expect(sAAfterRollback?.deleting).toBe(0);

    // Other immutability triggers remain intact.
    await expect(
      db.prepare(`DELETE FROM cash_handovers WHERE id = ?`).bind(ho!.id).run(),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      db.prepare(`UPDATE cash_handovers SET amount_paise = 0 WHERE id = ?`).bind(ho!.id).run(),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      db.prepare(`UPDATE cash_handover_items SET payment_id = ? WHERE payment_id = ?`).bind(pB!.id, pA!.id).run(),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      db.prepare(`UPDATE audit_log SET summary = 'edited' WHERE id = (SELECT MIN(id) FROM audit_log)`).run(),
    ).rejects.toThrow(/AUDIT_IMMUTABLE/);
    await expect(
      db.prepare(`DELETE FROM audit_log WHERE id = (SELECT MIN(id) FROM audit_log)`).run(),
    ).rejects.toThrow(/AUDIT_IMMUTABLE/);

    // Deleting student A alone when deleting = 1 succeeds while student B stays untouched.
    await db.batch([
      db.prepare(`UPDATE students SET deleting = 1 WHERE id = ?`).bind(sA!.id),
      db.prepare(`DELETE FROM cash_handover_items WHERE payment_id = ?`).bind(pA!.id),
      db.prepare(`DELETE FROM payments WHERE student_id = ?`).bind(sA!.id),
      db.prepare(`DELETE FROM class_log WHERE student_id = ?`).bind(sA!.id),
      db.prepare(`DELETE FROM students WHERE id = ? AND deleting = 1`).bind(sA!.id),
    ]);

    const bStillThere = await db
      .prepare(`SELECT COUNT(*) AS c FROM payments WHERE student_id = ?`)
      .bind(sB!.id)
      .first<{ c: number }>();
    expect(bStillThere?.c).toBe(1);
    const anyDeletingLeft = await db
      .prepare(`SELECT COUNT(*) AS c FROM students WHERE deleting <> 0`)
      .first<{ c: number }>();
    expect(anyDeletingLeft?.c).toBe(0);
  });

  it('T-SAF-17: branch 0011 adds safety_class_groups, turns the three Road Safety texts into group texts, trims only the untouched default reminders and cancels unsent personal Road Safety rows (D-143)', async () => {
    const db = env.DB_BRANCH_PULIKKAL;
    const other = env.DB_BRANCH_BRANCH2;
    const step = (needle: string) =>
      env.BRANCH_MIGRATIONS.find((m) => m.name.startsWith('0011'))!.queries.find((q) => q.includes(needle))!;

    const table = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'safety_class_groups'")
      .first<{ name: string }>();
    expect(table?.name).toBe('safety_class_groups');

    // Put both databases back as file 0010 left them, with one text edited and one setting changed by hand.
    const oldGreeting = 'നമസ്കാരം {student_name},';
    const newGreeting = 'എല്ലാവർക്കും നമസ്കാരം,';
    const editedLine = 'വിളിക്കുക: {branch_phone}';
    const oldReminders = '[{"days_before":1,"time":"18:00"},{"days_before":0,"time":"07:00"}]';
    const changedReminders = '[{"days_before":2,"time":"09:00"},{"days_before":0,"time":"07:00"}]';
    await db.batch([
      db
        .prepare("UPDATE wa_templates SET body = replace(body, ?1, ?2) WHERE kind LIKE 'safety_class_%'")
        .bind(newGreeting, oldGreeting),
      db
        .prepare("UPDATE wa_templates SET body = body || char(10) || ?1 WHERE kind = 'safety_class_changed'")
        .bind(editedLine),
      db
        .prepare("UPDATE settings SET value_json = json_set(value_json, '$.reminders', json(?1)) WHERE key = 'safety_class'")
        .bind(oldReminders),
      db.prepare(
        `INSERT INTO wa_outbox (uid, job, template_kind, target_type, target, body, priority, send_after, expires_at, status, dedupe_key, created_at)
         VALUES ('saf17-pending', 'message', 'safety_class_reminder', 'phone', '919847011201', 'hi', 3, '2026-12-20T04:00:00Z', '2026-12-22T04:00:00Z', 'pending', 'safety:9:0:0:1', '2026-12-20T04:00:00Z'),
                ('saf17-sent', 'message', 'safety_class_reminder', 'phone', '919847011201', 'hi', 3, '2026-12-20T04:00:00Z', '2026-12-22T04:00:00Z', 'sent', 'safety:9:0:0:2', '2026-12-20T04:00:00Z'),
                ('saf17-fee', 'message', 'fee_reminder', 'phone', '919847011201', 'hi', 4, '2026-12-20T04:00:00Z', '2026-12-22T04:00:00Z', 'pending', 'fee:1:2026-12-20', '2026-12-20T04:00:00Z')`,
      ),
    ]);
    await other
      .prepare("UPDATE settings SET value_json = json_set(value_json, '$.reminders', json(?1)) WHERE key = 'safety_class'")
      .bind(changedReminders)
      .run();
    const before = await db
      .prepare("SELECT body FROM wa_templates WHERE kind = 'safety_class_cancelled'")
      .first<{ body: string }>();
    expect(before!.body.startsWith(oldGreeting)).toBe(true);

    // The three row changes of file 0011, run again on that state.
    for (const needle of ['UPDATE wa_templates', 'UPDATE settings', 'UPDATE wa_outbox']) {
      await db.prepare(step(needle)).run();
      await other.prepare(step(needle)).run();
    }

    const templates = await db
      .prepare("SELECT kind, body FROM wa_templates WHERE kind LIKE 'safety_class_%'")
      .all<{ kind: string; body: string }>();
    expect(templates.results).toHaveLength(3);
    for (const row of templates.results) {
      expect(row.body.startsWith(newGreeting), row.kind).toBe(true);
      expect(row.body).not.toContain('{student_name}');
    }
    const byKind = new Map(templates.results.map((r) => [r.kind, r.body.replace(/\r\n/g, '\n')]));
    expect(byKind.get('safety_class_reminder')).toBe(TEMPLATE_DEFAULTS.safety_class_reminder);
    // The edited text keeps the line the Super Admin added.
    expect(byKind.get('safety_class_changed')).toBe(`${TEMPLATE_DEFAULTS.safety_class_changed}\n${editedLine}`);

    const mine = await db
      .prepare("SELECT value_json FROM settings WHERE key = 'safety_class'")
      .first<{ value_json: string }>();
    expect(JSON.parse(mine!.value_json)).toEqual({
      default_name: 'Road Safety Class',
      default_place: '',
      reminders: [{ days_before: 1, time: '18:00' }],
    });
    const theirs = await other
      .prepare("SELECT value_json FROM settings WHERE key = 'safety_class'")
      .first<{ value_json: string }>();
    expect(JSON.parse(theirs!.value_json).reminders).toEqual(JSON.parse(changedReminders));

    const rows = await db
      .prepare("SELECT uid, status, last_error FROM wa_outbox WHERE uid LIKE 'saf17-%' ORDER BY uid")
      .all<{ uid: string; status: string; last_error: string | null }>();
    expect(rows.results).toEqual([
      { uid: 'saf17-fee', status: 'pending', last_error: null },
      {
        uid: 'saf17-pending',
        status: 'cancelled',
        last_error: 'Road Safety Class messages go to the groups (D-143)',
      },
      { uid: 'saf17-sent', status: 'sent', last_error: null },
    ]);
  });
});
