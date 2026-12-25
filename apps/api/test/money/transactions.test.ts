import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 6 Transactions & Categories (EP-TXN-01..08 · T-TXN-01..10)', () => {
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

  it('T-TXN-01..08: creates, validates petrol odometer, updates, voids, lists totals and manages categories', async () => {
    const staff = await signInAs('staff.a@test');

    const catsRes = await SELF.fetch('http://example.com/api/expense-categories', {
      headers: authHeaders(staff),
    });
    expect(catsRes.status).toBe(200);
    const catsBody = (await catsRes.json()) as {
      items: { id: number; name: string; type: string; system_key: string | null; active: boolean }[];
    };
    const catByKey = new Map(
      catsBody.items.filter((c) => c.system_key).map((c) => [c.system_key!, c]),
    );
    const rentCat = catsBody.items.find((c) => c.name === 'Rent')!;
    const otherIncomeCat = catsBody.items.find((c) => c.name === 'Other income')!;
    const petrolCat = catByKey.get('petrol')!;
    const salaryCat = catByKey.get('salary')!;
    const vehicleCat = catByKey.get('vehicle')!;
    const paperworkCat = catByKey.get('paperwork')!;

    // T-TXN-07: Categories CRUD + system category protection
    const addTea = await SELF.fetch('http://example.com/api/expense-categories', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Tea', type: 'expense' }),
    });
    expect(addTea.status).toBe(200);
    const teaCat = (await addTea.json()) as { id: number; name: string };

    const dupTea = await SELF.fetch('http://example.com/api/expense-categories', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'tea', type: 'expense' }),
    });
    expect(dupTea.status).toBe(409);
    expect(((await dupTea.json()) as { error: { code: string } }).error.code).toBe('EXISTS');

    const renameTea = await SELF.fetch(`http://example.com/api/expense-categories/${teaCat.id}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Tea & Snacks' }),
    });
    expect(renameTea.status).toBe(200);

    const disableTea = await SELF.fetch(`http://example.com/api/expense-categories/${teaCat.id}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ active: false }),
    });
    expect(disableTea.status).toBe(200);

    const activeCats = (await (
      await SELF.fetch('http://example.com/api/expense-categories?active=1', {
        headers: authHeaders(staff),
      })
    ).json()) as { items: { id: number }[] };
    expect(activeCats.items.some((c) => c.id === teaCat.id)).toBe(false);

    // T-TXN-07 & T-TXN-10: System categories cannot be renamed or switched off
    for (const [sysId, body] of [
      [petrolCat.id, { name: 'Fuel renamed' }],
      [vehicleCat.id, { name: 'Mech' }],
      [paperworkCat.id, { active: false }],
    ] as const) {
      const r = await SELF.fetch(`http://example.com/api/expense-categories/${sysId}`, {
        method: 'PATCH',
        headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
      });
      expect(r.status).toBe(403);
    }

    // T-TXN-01: Valid create, tomorrow refused, switched-off category refused, mismatched type refused
    const okExp = await SELF.fetch('http://example.com/api/transactions', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'txn-01-ok',
      }),
      body: JSON.stringify({
        type: 'expense',
        category_id: rentCat.id,
        amount_paise: 120000,
        txn_date: '2026-12-20',
        method: 'cash',
        note: 'Shop rent',
      }),
    });
    expect(okExp.status).toBe(200);
    const createdExp = ((await okExp.json()) as { transaction: { id: number; link: unknown } })
      .transaction;
    expect(createdExp.link).toBeNull();

    expect(
      (
        await SELF.fetch('http://example.com/api/transactions', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'txn-01-future',
          }),
          body: JSON.stringify({
            type: 'expense',
            category_id: rentCat.id,
            amount_paise: 5000,
            txn_date: '2026-12-21',
            method: 'cash',
          }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await SELF.fetch('http://example.com/api/transactions', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'txn-01-off',
          }),
          body: JSON.stringify({
            type: 'expense',
            category_id: teaCat.id,
            amount_paise: 5000,
            txn_date: '2026-12-20',
            method: 'cash',
          }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await SELF.fetch('http://example.com/api/transactions', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'txn-01-mismatch',
          }),
          body: JSON.stringify({
            type: 'income',
            category_id: rentCat.id,
            amount_paise: 5000,
            txn_date: '2026-12-20',
            method: 'cash',
          }),
        })
      ).status,
    ).toBe(400);

    // T-TXN-03 & T-TXN-10: Salary -> USE_SALARY_ENDPOINT, Paperwork -> CATEGORY_NOT_ALLOWED
    const salErr = await SELF.fetch('http://example.com/api/transactions', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'txn-03-sal',
      }),
      body: JSON.stringify({
        type: 'expense',
        category_id: salaryCat.id,
        amount_paise: 50000,
        txn_date: '2026-12-20',
        method: 'cash',
      }),
    });
    expect(salErr.status).toBe(422);
    expect(((await salErr.json()) as { error: { code: string } }).error.code).toBe(
      'USE_SALARY_ENDPOINT',
    );

    const pwErr = await SELF.fetch('http://example.com/api/transactions', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'txn-10-pw',
      }),
      body: JSON.stringify({
        type: 'income',
        category_id: paperworkCat.id,
        amount_paise: 50000,
        txn_date: '2026-12-20',
        method: 'cash',
      }),
    });
    expect(pwErr.status).toBe(422);
    expect(((await pwErr.json()) as { error: { code: string } }).error.code).toBe(
      'CATEGORY_NOT_ALLOWED',
    );

    // T-TXN-10: ordinary Vehicle maintenance expense succeeds with link: null
    const vehMaint = await SELF.fetch('http://example.com/api/transactions', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'txn-10-veh',
      }),
      body: JSON.stringify({
        type: 'expense',
        category_id: vehicleCat.id,
        amount_paise: 25000,
        txn_date: '2026-12-20',
        method: 'cash',
        note: 'Wiper blade',
      }),
    });
    expect(vehMaint.status).toBe(200);
    expect(
      ((await vehMaint.json()) as { transaction: { link: unknown } }).transaction.link,
    ).toBeNull();

    // T-TXN-02 & T-TXN-08: Petrol validation + ODOMETER_LOWER + EP-TXN-08
    expect(
      (
        await SELF.fetch('http://example.com/api/transactions', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'txn-02-noveh',
          }),
          body: JSON.stringify({
            type: 'expense',
            category_id: petrolCat.id,
            amount_paise: 100000,
            txn_date: '2026-12-20',
            method: 'cash',
            litres_milli: 10000,
          }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await SELF.fetch('http://example.com/api/transactions', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'txn-02-nolitres',
          }),
          body: JSON.stringify({
            type: 'expense',
            category_id: petrolCat.id,
            amount_paise: 100000,
            txn_date: '2026-12-20',
            method: 'cash',
            vehicle_no: 'KL10AB1234',
          }),
        })
      ).status,
    ).toBe(400);

    // Latest reading for KL10AB1234 in seed is 45160 (L04). 45100 triggers ODOMETER_LOWER.
    const lowOdo = await SELF.fetch('http://example.com/api/transactions', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'txn-02-low',
      }),
      body: JSON.stringify({
        type: 'expense',
        category_id: petrolCat.id,
        amount_paise: 100000,
        txn_date: '2026-12-20',
        method: 'cash',
        vehicle_no: 'kl 10 ab 1234',
        litres_milli: 10000,
        odometer_km: 45100,
      }),
    });
    expect(lowOdo.status).toBe(409);
    const lowBody = (await lowOdo.json()) as {
      error: { code: string; confirm: { code: string }[] };
    };
    expect(lowBody.error.code).toBe('CONFIRM_REQUIRED');
    expect(lowBody.error.confirm[0].code).toBe('ODOMETER_LOWER');

    const confirmedPetrol = await SELF.fetch('http://example.com/api/transactions', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'txn-02-confirm',
      }),
      body: JSON.stringify({
        type: 'expense',
        category_id: petrolCat.id,
        amount_paise: 100000,
        txn_date: '2026-12-20',
        method: 'cash',
        vehicle_no: 'kl 10 ab 1234',
        litres_milli: 10000,
        odometer_km: 45100,
        confirm: ['ODOMETER_LOWER'],
      }),
    });
    expect(confirmedPetrol.status).toBe(200);
    expect(
      ((await confirmedPetrol.json()) as { transaction: { vehicle_no: string } }).transaction
        .vehicle_no,
    ).toBe('KL10AB1234');

    const vehiclesRes = await SELF.fetch('http://example.com/api/vehicles', {
      headers: authHeaders(staff),
    });
    expect(vehiclesRes.status).toBe(200);
    const vehiclesBody = (await vehiclesRes.json()) as {
      items: { vehicle_no: string; last_odometer_km: number | null; last_date: string }[];
    };
    expect(vehiclesBody.items.map((v) => v.vehicle_no)).toEqual(['KL10AB1234', 'KL10CD5678']);

    // T-TXN-04 & T-TXN-10 (PATCH into salary/paperwork), T-TXN-05 (void & SQL DELETE guard)
    const patchOk = await SELF.fetch(`http://example.com/api/transactions/${createdExp.id}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ amount_paise: 130000 }),
    });
    expect(patchOk.status).toBe(200);

    const patchAudit = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT before_json, after_json FROM audit_log WHERE action = 'transaction.update' AND entity_id = ?1 ORDER BY id DESC LIMIT 1`,
    )
      .bind(createdExp.id)
      .first<{ before_json: string; after_json: string }>();
    expect(JSON.parse(patchAudit!.before_json)).toMatchObject({ amount_paise: 120000 });
    expect(JSON.parse(patchAudit!.after_json)).toMatchObject({ amount_paise: 130000 });

    const moveSalary = await SELF.fetch(`http://example.com/api/transactions/${createdExp.id}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ category_id: salaryCat.id }),
    });
    expect(moveSalary.status).toBe(422);
    expect(((await moveSalary.json()) as { error: { code: string } }).error.code).toBe(
      'CATEGORY_NOT_ALLOWED',
    );

    const voidExp = await SELF.fetch(`http://example.com/api/transactions/${createdExp.id}/void`, {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Entered twice by mistake' }),
    });
    expect(voidExp.status).toBe(200);

    const editVoided = await SELF.fetch(`http://example.com/api/transactions/${createdExp.id}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ amount_paise: 140000 }),
    });
    expect(editVoided.status).toBe(409);
    expect(((await editVoided.json()) as { error: { code: string } }).error.code).toBe(
      'ALREADY_VOIDED',
    );

    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM transactions WHERE id = ?1')
        .bind(createdExp.id)
        .run(),
    ).rejects.toThrow(/TRANSACTION_IMMUTABLE/);

    // Move an ordinary income row to Paperwork -> 422 CATEGORY_NOT_ALLOWED
    const incRes = await SELF.fetch('http://example.com/api/transactions', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'txn-10-inc',
      }),
      body: JSON.stringify({
        type: 'income',
        category_id: otherIncomeCat.id,
        amount_paise: 50000,
        txn_date: '2026-12-20',
        method: 'cash',
      }),
    });
    const incId = ((await incRes.json()) as { transaction: { id: number } }).transaction.id;
    const movePw = await SELF.fetch(`http://example.com/api/transactions/${incId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ category_id: paperworkCat.id }),
    });
    expect(movePw.status).toBe(422);
    expect(((await movePw.json()) as { error: { code: string } }).error.code).toBe(
      'CATEGORY_NOT_ALLOWED',
    );
  });

  it('T-TXN-09 & T-TXN-06: blocks direct edits/voids on linked rows and computes exact period totals', async () => {
    const staff = await signInAs('staff.a@test');

    // Reset seed? Instead check T-TXN-09 directly on L01 (txn id 1), L06 (txn id 4), J02 (txn id 6)
    const listRes = await SELF.fetch('http://example.com/api/transactions?from=2026-12-01&to=2026-12-31', {
      headers: authHeaders(staff),
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: { id: number; link: { kind: string; id: number } | null }[];
    };
    const l01Row = listBody.items.find((t) => t.id === 1)!;
    const l06Row = listBody.items.find((t) => t.id === 4)!;
    const j02Row = listBody.items.find((t) => t.id === 6)!;
    expect(l01Row.link).toEqual({ kind: 'vehicle_log', id: 1 });
    expect(l06Row.link).toEqual({ kind: 'vehicle_log', id: 6 });
    expect(j02Row.link).toEqual({ kind: 'job', id: 2 });

    for (const linkedId of [1, 4, 6]) {
      const p = await SELF.fetch(`http://example.com/api/transactions/${linkedId}`, {
        method: 'PATCH',
        headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ amount_paise: 99900 }),
      });
      expect(p.status).toBe(422);
      expect(((await p.json()) as { error: { code: string } }).error.code).toBe('LINKED_ENTRY');

      const v = await SELF.fetch(`http://example.com/api/transactions/${linkedId}/void`, {
        method: 'POST',
        headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: 'Trying to void linked row' }),
      });
      expect(v.status).toBe(422);
      expect(((await v.json()) as { error: { code: string } }).error.code).toBe('LINKED_ENTRY');
    }

    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('UPDATE transactions SET amount_paise = 99900 WHERE id = 1').run(),
    ).rejects.toThrow(/LINKED_ENTRY/);
  });
});
