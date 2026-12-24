import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 2 Bulk Import (EP-STU-09, EP-STU-10 · T-IMP-02..06, 08, 09, T-VAL-04, V-2)', () => {
  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });

  afterAll(() => {
    resetTestClock();
  });

  it('T-VAL-04 enforces max rows on validate (200) and commit (50)', async () => {
    const staff = await signInAs('staff.a@test');

    const tooManyVal = Array.from({ length: 201 }, (_, i) => ({
      row_no: i + 1,
      name: `Student ${i + 1}`,
      whatsapp: '9847100001',
    }));
    const valRes = await SELF.fetch('http://example.com/api/students/bulk/validate', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ category: 'learning', opening: false, rows: tooManyVal }),
    });
    expect(valRes.status).toBe(400);

    const tooManyCommit = tooManyVal.slice(0, 51);
    const comRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        import_uid: 'imp-too-many',
        file_name: 'big.csv',
        category: 'learning',
        opening: false,
        send_welcome: false,
        include_duplicates: false,
        total_rows: 51,
        rows: tooManyCommit,
      }),
    });
    expect(comRes.status).toBe(400);
  });

  it('T-IMP-02, T-IMP-03, T-IMP-06 validate defaults, dates, genders, instructors, duplicates, and opening guards', async () => {
    const staff = await signInAs('staff.a@test');

    const res = await SELF.fetch('http://example.com/api/students/bulk/validate', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        category: 'learning_licence',
        opening: true,
        rows: [
          {
            row_no: 1,
            name: 'Valid Defaults',
            whatsapp: '9847300001',
            gender: 'F',
            enrol_date: '14/12/2026',
          },
          {
            row_no: 2,
            name: 'Unknown Inst Warning',
            whatsapp: '9847300002',
            gender: 'girl',
            enrol_date: '14-12-2026',
            instructor: 'Ghost Instructor',
          },
          {
            row_no: 3,
            name: 'Duplicate Seed',
            whatsapp: '9847011201',
            gender: 'male',
          },
          {
            row_no: 4,
            name: 'Missing Gender Warning',
            whatsapp: '9847300004',
          },
          {
            row_no: 5,
            name: 'Repeat Source',
            whatsapp: '9847300005',
            gender: 'male',
          },
          {
            row_no: 6,
            name: 'Repeat Duplicate Only Second',
            whatsapp: '9847300005',
            gender: 'male',
          },
          {
            row_no: 7,
            name: 'A',
            whatsapp: '9847300007',
          },
          {
            row_no: 8,
            name: 'Bad Phone',
            whatsapp: '123456789',
          },
          {
            row_no: 9,
            name: 'Paid Above Fee',
            whatsapp: '9847300009',
            gender: 'male',
            total_fee: '5000',
            amount_paid: '6000',
          },
          {
            row_no: 10,
            name: 'Classes Above Total',
            whatsapp: '9847300010',
            gender: 'male',
            classes_done: '30',
          },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      rows: { row_no: number; status: string; normalised: Record<string, string | undefined> }[];
      summary: { valid: number; warning: number; duplicate: number; invalid: number };
    };
    const byRow = new Map(body.rows.map((r) => [r.row_no, r]));
    expect(byRow.get(1)!.status).toBe('valid');
    expect(byRow.get(1)!.normalised).toMatchObject({
      gender: 'female',
      enrol_date: '2026-12-14',
      licence_class: 'LMV',
    });
    expect(byRow.get(2)!.status).toBe('warning');
    expect(byRow.get(2)!.normalised.instructor).toBeUndefined();
    expect(byRow.get(3)!.status).toBe('duplicate');
    expect(byRow.get(4)!.status).toBe('warning');
    expect(byRow.get(5)!.status).toBe('valid');
    expect(byRow.get(6)!.status).toBe('duplicate');
    expect(byRow.get(7)!.status).toBe('invalid');
    expect(byRow.get(8)!.status).toBe('invalid');
    expect(byRow.get(9)!.status).toBe('invalid');
    expect(byRow.get(10)!.status).toBe('invalid');
    expect(body.summary).toEqual({ valid: 2, warning: 2, duplicate: 2, invalid: 4 });
  });

  it('T-IMP-04, T-IMP-05, T-IMP-08, T-IMP-09 commit 120 rows in 50/50/20 chunks (V-2), opening rows, skipped tracking, and include_duplicates', async () => {
    const staff = await signInAs('staff.a@test');

    // T-IMP-05: Opening mode student with fee, opening payment, opening classes, pass/test dates -> stage test_scheduled, triggers maintain balance & completed_classes
    const openRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        import_uid: 'imp-opening-5',
        file_name: 'opening.csv',
        category: 'learning_licence',
        opening: true,
        send_welcome: true,
        include_duplicates: false,
        total_rows: 1,
        rows: [
          {
            row_no: 1,
            name: 'Opening Student Five',
            whatsapp: '9847400001',
            gender: 'male',
            total_fee: '10000',
            amount_paid: '4000',
            classes_done: '10',
            enrol_date: '2026-11-10',
            learners_passed_on: '2026-11-25',
            test_date: '2026-12-28',
          },
        ],
      }),
    });
    expect(openRes.status).toBe(200);
    expect(await openRes.json()).toEqual({ imported: 1, skipped: [], queued: 0 });

    const openStu = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT id, stage, total_fee_paise, paid_paise, completed_classes, dob FROM students WHERE whatsapp = '9847400001'",
    ).first<{ id: number; stage: string; total_fee_paise: number; paid_paise: number; completed_classes: number; dob: string | null }>();
    expect(openStu).toMatchObject({
      stage: 'test_scheduled',
      total_fee_paise: 1000000,
      paid_paise: 400000,
      completed_classes: 10,
      dob: null,
    });

    const openPay = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT opening, method, note, paid_on FROM payments WHERE student_id = ?',
    )
      .bind(openStu!.id)
      .first<{ opening: number; method: string; note: string; paid_on: string }>();
    expect(openPay).toEqual({ opening: 1, method: 'other', note: 'Opening balance', paid_on: '2026-11-10' });

    const openCls = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT kind, delta FROM class_log WHERE student_id = ?',
    )
      .bind(openStu!.id)
      .first<{ kind: string; delta: number }>();
    expect(openCls).toEqual({ kind: 'opening', delta: 10 });

    // T-IMP-04 & V-2: 120 opening rows committed in chunks of 50, 50, 20; repeat chunk 2 imports 0
    const rows120 = Array.from({ length: 120 }, (_, i) => ({
      row_no: i + 1,
      name: `Chunk Student ${i + 1}`,
      whatsapp: String(9847500000 + i + 1),
      gender: 'male',
      amount_paid: '1000',
      classes_done: '2',
    }));
    const chunkUid = 'imp-120-v2';
    for (const [start, end] of [
      [0, 50],
      [50, 100],
      [100, 120],
    ] as const) {
      const cRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
        method: 'POST',
        headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          import_uid: chunkUid,
          file_name: '120-rows.xlsx',
          category: 'learning_licence',
          opening: true,
          send_welcome: false,
          include_duplicates: false,
          total_rows: 120,
          rows: rows120.slice(start, end),
        }),
      });
      expect(cRes.status).toBe(200);
      expect(((await cRes.json()) as { imported: number }).imported).toBe(end - start);
    }

    // Re-send chunk 2 -> imported: 0
    const repeatRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        import_uid: chunkUid,
        file_name: '120-rows.xlsx',
        category: 'learning_licence',
        opening: true,
        send_welcome: false,
        include_duplicates: false,
        total_rows: 120,
        rows: rows120.slice(50, 100),
      }),
    });
    expect(repeatRes.status).toBe(200);
    expect(await repeatRes.json()).toEqual({ imported: 0, skipped: [], queued: 0 });

    // T-IMP-08 & T-IMP-09: 8 valid + 2 bad rows, then duplicate phone with include_duplicates: true
    const mixRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        import_uid: 'imp-mix-8',
        file_name: 'mix.csv',
        category: 'learning',
        opening: false,
        send_welcome: false,
        include_duplicates: false,
        total_rows: 10,
        rows: [
          ...Array.from({ length: 8 }, (_, i) => ({
            row_no: i + 1,
            name: `Mix Ok ${i + 1}`,
            whatsapp: String(9847600000 + i + 1),
          })),
          { row_no: 9, name: 'X', whatsapp: '9847600009' },
          { row_no: 10, name: 'Dup A01', whatsapp: '9847011201' },
        ],
      }),
    });
    expect(mixRes.status).toBe(200);
    const mixBody = (await mixRes.json()) as {
      imported: number;
      skipped: { row_no: number; reason: string }[];
    };
    expect(mixBody.imported).toBe(8);
    expect(mixBody.skipped).toEqual([
      { row_no: 9, reason: 'invalid' },
      { row_no: 10, reason: 'duplicate' },
    ]);

    const biRow = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT total_rows, imported_rows, skipped_rows FROM bulk_imports WHERE uid = 'imp-mix-8'",
    ).first<{ total_rows: number; imported_rows: number; skipped_rows: number }>();
    expect(biRow).toEqual({ total_rows: 10, imported_rows: 8, skipped_rows: 2 });

    const inclDupRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        import_uid: 'imp-dup-true',
        file_name: 'dup.csv',
        category: 'learning',
        opening: false,
        send_welcome: false,
        include_duplicates: true,
        total_rows: 1,
        rows: [{ row_no: 1, name: 'Sibling Imported', whatsapp: '9847011201' }],
      }),
    });
    expect(inclDupRes.status).toBe(200);
    expect(((await inclDupRes.json()) as { imported: number }).imported).toBe(1);
  });
});
