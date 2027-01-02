import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runBranchDailyReconcile } from '../../src/db/reconcile';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

type Session = Awaited<ReturnType<typeof signInAs>>;
type Progress = {
  total_classes: number;
  completed_classes: number;
  ground_total: number;
  ground_completed: number;
  class_status: string;
};

let keyNo = 0;
function send(session: Session, method: string, path: string, body?: unknown) {
  keyNo += 1;
  return SELF.fetch(`http://localhost${path}`, {
    method,
    headers: authHeaders(session, {
      'Content-Type': 'application/json',
      'Idempotency-Key': `d147-${keyNo}`,
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function mark(session: Session, studentId: number, body: Record<string, unknown>) {
  const res = await send(session, 'POST', `/api/students/${studentId}/classes`, {
    confirm: ['SAME_DAY_CLASS'],
    ...body,
  });
  return {
    status: res.status,
    body: (await res.json()) as {
      progress: Progress;
      completed_course: boolean;
      error?: { code: string };
    },
  };
}

/** A02 (id 2, 12 of 25 in the seed) given 5 ground classes: 30 in all. */
async function giveGround(session: Session, groundTotal = 5, total = 25 + groundTotal) {
  const res = await send(session, 'PATCH', '/api/students/2', {
    total_classes: total,
    ground_total: groundTotal,
    classes_change_reason: 'Adds the H and 8 classes',
  });
  expect(res.status).toBe(200);
}

const newStudent = (whatsapp: string, category = 'learning_licence') => ({
  category,
  name: `Road Ground ${whatsapp.slice(-3)}`,
  whatsapp,
  gender: 'male',
  dob: '2004-05-14',
  licence_class: 'LMV',
  enrol_date: '2026-12-20',
});

describe('Road and ground classes (D-147: T-CLS-17 to 21)', () => {
  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });
  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
  });
  afterAll(() => {
    resetTestClock();
  });

  it('T-CLS-17 keeps a cap for each kind, follows the ground cache, and counts all classes for completion', async () => {
    const staff = await signInAs('staff.a@test');
    await giveGround(staff);

    for (let i = 1; i <= 5; i += 1) {
      const r = await mark(staff, 2, {
        action: 'complete',
        class_type: 'ground',
        class_date: `2026-12-0${i}`,
      });
      expect(r.status).toBe(200);
    }
    const sixth = await mark(staff, 2, { action: 'complete', class_type: 'ground' });
    expect(sixth.status).toBe(422);
    expect(sixth.body.error?.code).toBe('CLASS_COUNT_OUT_OF_RANGE');

    const reduced = await mark(staff, 2, {
      action: 'reduce',
      class_type: 'ground',
      note: 'Marked by mistake',
    });
    expect(reduced.body.progress).toMatchObject({ completed_classes: 16, ground_completed: 4 });
    const roadDown = await mark(staff, 2, {
      action: 'correct',
      delta: -3,
      note: 'Three were counted twice',
    });
    expect(roadDown.body.progress).toMatchObject({ completed_classes: 13, ground_completed: 4 });
    const groundUp = await mark(staff, 2, {
      action: 'correct',
      class_type: 'ground',
      delta: 1,
      note: 'One was not marked',
    });
    expect(groundUp.body.progress).toMatchObject({ completed_classes: 14, ground_completed: 5 });

    // Road from 9 of 25 to 25 of 25, with no class_type (a road class); the 30th class completes the course.
    let last = groundUp;
    for (let i = 0; i < 16; i += 1) {
      last = await mark(staff, 2, { action: 'complete' });
      expect(last.status).toBe(200);
    }
    expect(last.body.completed_course).toBe(true);
    expect(last.body.progress).toMatchObject({
      completed_classes: 30,
      ground_completed: 5,
      class_status: 'completed',
    });
    const done = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT COUNT(*) AS c FROM audit_log WHERE student_id = 2 AND action = 'class.course_completed'",
    ).first<{ c: number }>();
    expect(done?.c).toBe(1);

    // The trigger refuses rows past either cap.
    for (const type of ['road', 'ground']) {
      await expect(
        env.DB_BRANCH_PULIKKAL.prepare(
          `INSERT INTO class_log (uid, student_id, kind, delta, class_date, created_at, created_by, created_by_name, class_type)
           VALUES (?1, 2, 'class', 1, '2026-12-20', '2026-12-20T00:00:00Z', 1, 'Owner', ?2)`,
        )
          .bind(`d147-over-${type}`, type)
          .run(),
      ).rejects.toThrow(/CLASS_COUNT_OUT_OF_RANGE/);
    }

    const list = (await (await send(staff, 'GET', '/api/students/2/classes')).json()) as {
      progress: Progress;
      items: { class_type: string; count_after: number }[];
    };
    expect(list.items[0]).toMatchObject({ class_type: 'road', count_after: 30 });
    expect(list.items.filter((i) => i.class_type === 'ground')).toHaveLength(7);
  });

  it('T-CLS-18 asks about a second class on one day only for the same kind', async () => {
    const staff = await signInAs('staff.a@test');
    await giveGround(staff);
    const road = await send(staff, 'POST', '/api/students/2/classes', { action: 'complete' });
    expect(road.status).toBe(200);
    const ground = await send(staff, 'POST', '/api/students/2/classes', {
      action: 'complete',
      class_type: 'ground',
    });
    expect(ground.status).toBe(200);
    const again = await send(staff, 'POST', '/api/students/2/classes', { action: 'complete' });
    expect(again.status).toBe(409);
    expect(
      ((await again.json()) as { error: { confirm?: { code: string }[] } }).error.confirm?.[0]
        ?.code,
    ).toBe('SAME_DAY_CLASS');
    const confirmed = await send(staff, 'POST', '/api/students/2/classes', {
      action: 'complete',
      confirm: ['SAME_DAY_CLASS'],
    });
    expect(confirmed.status).toBe(200);
  });

  it('T-CLS-19 changes road and ground numbers never below what is done, and type changes set both', async () => {
    const staff = await signInAs('staff.a@test');
    await giveGround(staff);
    await mark(staff, 2, { action: 'complete', class_type: 'ground' });
    await mark(staff, 2, { action: 'complete', class_type: 'ground' });

    const ok = await send(staff, 'PATCH', '/api/students/2', {
      total_classes: 35,
      ground_total: 10,
      classes_change_reason: 'More track practice',
    });
    expect(ok.status).toBe(200);
    const audit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT before_json, after_json FROM audit_log WHERE student_id = 2 AND action = 'student.classes_total_change' ORDER BY id DESC LIMIT 1",
    ).first<{ before_json: string; after_json: string }>();
    expect(JSON.parse(audit!.before_json)).toMatchObject({ total_classes: 30, ground_total: 5 });
    expect(JSON.parse(audit!.after_json)).toMatchObject({ total_classes: 35, ground_total: 10 });

    for (const change of [
      { ground_total: 1 }, // below the 2 ground classes done
      { total_classes: 13, ground_total: 2 }, // 11 road classes, 12 done
      { ground_total: 36 }, // above the total
    ]) {
      const res = await send(staff, 'PATCH', '/api/students/2', {
        ...change,
        classes_change_reason: 'Trying a change',
      });
      expect(res.status).toBe(422);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
        'CLASS_COUNT_OUT_OF_RANGE',
      );
    }
    const noReason = await send(staff, 'PATCH', '/api/students/2', { ground_total: 3 });
    expect(noReason.status).toBe(400);

    // A05 (Licence Only) to Learning + Licence: the branch defaults (the seed's old value reads as 25 + 5).
    const toClasses = (await (
      await send(staff, 'PATCH', '/api/students/5', { category: 'learning_licence' })
    ).json()) as { student: { classes: Progress } };
    expect(toClasses.student.classes).toMatchObject({
      total_classes: 30,
      ground_total: 5,
      completed_classes: 0,
    });

    const created = (await (
      await send(staff, 'POST', '/api/students', newStudent('9847091901'))
    ).json()) as {
      student: { id: number };
    };
    const toLicence = await send(staff, 'PATCH', `/api/students/${created.student.id}`, {
      category: 'licence_only',
    });
    expect(toLicence.status).toBe(200);
    const row = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT total_classes, ground_total, hours_per_class FROM students WHERE id = ?1',
    )
      .bind(created.student.id)
      .first();
    expect(row).toEqual({ total_classes: 0, ground_total: 0, hours_per_class: 0 });
  });

  it('T-CLS-20 reads an old class_defaults as 25 + 5, saves the new shape, imports road classes, and adds extra classes of each kind', async () => {
    // branch/0012 writes the new shape; put the old one back to read it as a server of before D-147 left it.
    await env.DB_BRANCH_PULIKKAL.prepare(
      `UPDATE settings SET value_json = '{"total_classes":25,"hours_per_class":4}' WHERE key = 'class_defaults'`,
    ).run();
    const staff = await signInAs('staff.a@test');
    const settings = (await (await send(staff, 'GET', '/api/settings')).json()) as {
      class_defaults: { road_classes: number; ground_classes: number; hours_per_class: number };
    };
    expect(settings.class_defaults).toEqual({
      road_classes: 25,
      ground_classes: 5,
      hours_per_class: 4,
    });

    const first = (await (
      await send(staff, 'POST', '/api/students', newStudent('9847092001'))
    ).json()) as {
      student: { id: number; classes: Progress };
    };
    expect(first.student.classes).toMatchObject({ total_classes: 30, ground_total: 5 });

    const tooMany = await send(staff, 'PUT', '/api/settings/class_defaults', {
      road_classes: 90,
      ground_classes: 20,
      hours_per_class: 4,
    });
    expect(tooMany.status).toBe(400);
    const saved = await send(staff, 'PUT', '/api/settings/class_defaults', {
      road_classes: 20,
      ground_classes: 6,
      hours_per_class: 4,
    });
    expect(saved.status).toBe(200);
    const second = (await (
      await send(staff, 'POST', '/api/students', newStudent('9847092002'))
    ).json()) as {
      student: { classes: Progress };
    };
    expect(second.student.classes).toMatchObject({ total_classes: 26, ground_total: 6 });

    const imported = await send(staff, 'POST', '/api/students/bulk/commit', {
      import_uid: 'd147-import',
      file_name: 'road.csv',
      category: 'learning_licence',
      opening: true,
      send_welcome: false,
      include_duplicates: false,
      total_rows: 1,
      rows: [
        {
          row_no: 1,
          name: 'Imported Road',
          whatsapp: '9847092003',
          gender: 'male',
          classes_done: '3',
          enrol_date: '2026-12-01',
        },
      ],
    });
    expect(imported.status).toBe(200);
    const imp = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT s.total_classes, s.ground_total, s.completed_classes, c.kind, c.class_type, c.delta FROM students s JOIN class_log c ON c.student_id = s.id WHERE s.whatsapp = '9847092003'",
    ).all();
    expect(imp.results).toEqual([
      {
        total_classes: 26,
        ground_total: 6,
        completed_classes: 3,
        kind: 'opening',
        class_type: 'road',
        delta: 3,
      },
    ]);

    const fee = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT total_fee_paise FROM students WHERE id = ?1',
    )
      .bind(first.student.id)
      .first<{ total_fee_paise: number }>();
    const extraGround = (await (
      await send(staff, 'POST', `/api/students/${first.student.id}/extra-classes`, {
        count: 2,
        class_type: 'ground',
        fee_per_class_paise: 50000,
      })
    ).json()) as { progress: Progress; total_fee_paise: number };
    expect(extraGround.progress).toMatchObject({ total_classes: 32, ground_total: 7 });
    expect(extraGround.total_fee_paise).toBe(fee!.total_fee_paise + 100000);
    const extraRoad = (await (
      await send(staff, 'POST', `/api/students/${first.student.id}/extra-classes`, {
        count: 1,
        fee_per_class_paise: 50000,
      })
    ).json()) as { progress: Progress };
    expect(extraRoad.progress).toMatchObject({ total_classes: 33, ground_total: 7 });
  });

  it('T-CLS-21 the nightly check names a wrong ground cache and corrects nothing', async () => {
    const staff = await signInAs('staff.a@test');
    await giveGround(staff);
    // No ground class was marked, so a ground cache of 1 is wrong (the column checks still hold).
    await env.DB_BRANCH_PULIKKAL.prepare(
      'UPDATE students SET ground_completed = 1 WHERE id = 2',
    ).run();

    await runBranchDailyReconcile(env.DB_BRANCH_PULIKKAL, 'pulikkal');
    const rows = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT summary FROM audit_log WHERE action = 'reconcile.mismatch' AND student_id = 2",
    ).all<{ summary: string }>();
    expect(rows.results).toHaveLength(1);
    expect(rows.results[0]!.summary).toMatch(
      /^Ground classes cache mismatch for PLK-\d+: cached 1, ledger 0$/,
    );
    const still = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT ground_completed FROM students WHERE id = 2',
    ).first<{
      ground_completed: number;
    }>();
    expect(still?.ground_completed).toBe(1);
  });
});
