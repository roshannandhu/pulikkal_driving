import { applyD1Migrations, env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

// T-CLS-16 (docs/13): migration branch/0012 (D-147) on a database that is still at 0011.
describe('Migration 0012, road and ground classes (D-147, T-CLS-16)', () => {
  it('T-CLS-16 adds 5 ground classes to current class students (a total of 30 keeps 30), writes the new class defaults, changes no entry, and guards the new columns', async () => {
    const db = env.DB_BRANCH_PULIKKAL;
    await applyD1Migrations(
      db,
      env.BRANCH_MIGRATIONS.filter((m) => m.name < '0012'),
    );

    const at = '2026-12-20T00:00:00Z';
    const student = (
      id: number,
      category: string,
      stage: string,
      total: number,
      status = 'active',
    ) =>
      db
        .prepare(
          `INSERT INTO students (id, uid, code, category, name, whatsapp, licence_class, stage, enrol_date,
             total_fee_paise, total_classes, hours_per_class, status, archived_at, archived_reason,
             licence_no, licence_issued_on, created_at, created_by, created_by_name)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'LMV', ?7, '2026-12-01', 900000, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, 1, 'Owner')`,
        )
        .bind(
          id,
          `mig-${id}`,
          `PLK-9000${id}`,
          category,
          `Student ${id}`,
          `98470900${10 + id}`,
          stage,
          total,
          total > 0 ? 4 : 0,
          status,
          status === 'archived' ? at : null,
          status === 'archived' ? 'Left the school' : null,
          stage === 'licence_issued' ? 'KL10 2026000001' : null,
          stage === 'licence_issued' ? '2026-12-15' : null,
          at,
        );
    const opening = (id: number, studentId: number, delta: number) =>
      db
        .prepare(
          `INSERT INTO class_log (id, uid, student_id, kind, delta, class_date, created_at, created_by, created_by_name)
           VALUES (?1, ?2, ?3, 'opening', ?4, '2026-12-01', ?5, 1, 'Owner')`,
        )
        .bind(id, `mig-cls-${id}`, studentId, delta, at);

    await db.batch([
      student(1, 'learning_licence', 'enrolled', 25),
      student(2, 'learning_licence', 'enrolled', 26),
      student(3, 'learning', 'enrolled', 25),
      student(4, 'learning_licence', 'licence_issued', 25),
      student(5, 'licence_only', 'enrolled', 0),
      student(6, 'learning_licence', 'enrolled', 25, 'archived'),
      // A total of 30 already holds the 5 ground classes (owner, 2027-01-02).
      student(7, 'learning_licence', 'enrolled', 30),
      student(8, 'learning_licence', 'enrolled', 30),
      opening(1, 1, 3),
      opening(2, 2, 1),
      opening(3, 3, 25),
      opening(4, 4, 10),
      opening(5, 7, 2),
      opening(6, 8, 27),
      db.prepare(
        `UPDATE settings SET value_json = '{"total_classes":30,"hours_per_class":1}' WHERE key = 'class_defaults'`,
      ),
      db
        .prepare(
          `INSERT INTO payments (id, uid, student_id, kind, receipt_no, amount_paise, method, paid_on, created_at, created_by, created_by_name)
           VALUES (1, 'mig-pay-1', 1, 'payment', 'PLK-R-900001', 100000, 'cash', '2026-12-01', ?1, 1, 'Owner')`,
        )
        .bind(at),
    ]);

    const snapshot = async () => ({
      classLog: (
        await db
          .prepare('SELECT id, student_id, kind, delta, class_date FROM class_log ORDER BY id')
          .all()
      ).results,
      payments: (
        await db.prepare('SELECT id, student_id, amount_paise FROM payments ORDER BY id').all()
      ).results,
      audit: (await db.prepare('SELECT COUNT(*) AS c FROM audit_log').first<{ c: number }>())?.c,
      settings: (
        await db
          .prepare("SELECT key, value_json FROM settings WHERE key <> 'class_defaults' ORDER BY key")
          .all()
      ).results,
      done: (await db.prepare('SELECT id, completed_classes FROM students ORDER BY id').all())
        .results,
    });
    const before = await snapshot();

    await applyD1Migrations(db, env.BRANCH_MIGRATIONS);

    const after = await snapshot();
    expect(after).toEqual(before);
    const defaults = await db
      .prepare("SELECT value_json FROM settings WHERE key = 'class_defaults'")
      .first<{ value_json: string }>();
    expect(JSON.parse(defaults!.value_json)).toEqual({
      road_classes: 25,
      ground_classes: 5,
      hours_per_class: 1,
    });
    const types = await db
      .prepare('SELECT DISTINCT class_type FROM class_log')
      .all<{ class_type: string }>();
    expect(types.results).toEqual([{ class_type: 'road' }]);

    const rows = async () =>
      (
        await db
          .prepare(
            'SELECT id, total_classes, ground_total, ground_completed, completed_classes FROM students ORDER BY id',
          )
          .all<{
            id: number;
            total_classes: number;
            ground_total: number;
            ground_completed: number;
            completed_classes: number;
          }>()
      ).results;
    expect(await rows()).toEqual([
      { id: 1, total_classes: 30, ground_total: 5, ground_completed: 0, completed_classes: 3 },
      { id: 2, total_classes: 31, ground_total: 5, ground_completed: 0, completed_classes: 1 },
      { id: 3, total_classes: 25, ground_total: 0, ground_completed: 0, completed_classes: 25 },
      { id: 4, total_classes: 25, ground_total: 0, ground_completed: 0, completed_classes: 10 },
      { id: 5, total_classes: 0, ground_total: 0, ground_completed: 0, completed_classes: 0 },
      { id: 6, total_classes: 30, ground_total: 5, ground_completed: 0, completed_classes: 0 },
      { id: 7, total_classes: 30, ground_total: 5, ground_completed: 0, completed_classes: 2 },
      { id: 8, total_classes: 30, ground_total: 3, ground_completed: 0, completed_classes: 27 },
    ]);

    // A second run of the migration's student and settings UPDATEs changes nothing.
    const migration = env.BRANCH_MIGRATIONS.find((m) => m.name.startsWith('0012'))!;
    const updates = ['SET ground_total = MIN(', 'SET total_classes = total_classes + 5', 'SET value_json = json_object(']
      .map((part) => migration.queries.find((q) => q.includes(part)))
      .filter((q): q is string => q !== undefined);
    expect(updates).toHaveLength(3);
    for (const update of updates) {
      const again = await db.prepare(update).run();
      expect(again.meta.changes).toBe(0);
    }
    const unchanged = await rows();
    expect(unchanged[0]).toMatchObject({ total_classes: 30, ground_total: 5 });

    // The new checks refuse what breaks them.
    const refused = async (sql: string) => {
      await expect(db.prepare(sql).run()).rejects.toThrow();
    };
    await refused('UPDATE students SET ground_total = 31 WHERE id = 1'); // above total_classes
    await refused('UPDATE students SET ground_completed = 6 WHERE id = 1'); // above ground_total
    await refused('UPDATE students SET ground_total = 28 WHERE id = 1'); // 3 road done, 2 road classes left
    await refused(
      `INSERT INTO class_log (uid, student_id, kind, delta, class_date, created_at, created_by, created_by_name, class_type)
       VALUES ('mig-bad', 1, 'class', 1, '2026-12-02', '${at}', 1, 'Owner', 'air')`,
    );
  });
});
