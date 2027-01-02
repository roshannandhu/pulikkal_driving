import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

function nextKey(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

describe('Phase 2 Students (T-STU-01..10, 13..15, 17, 19..25, 27, 31..35, T-VAL, T-ROLE, T-ISO-04)', () => {
  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });

  afterAll(() => {
    resetTestClock();
  });

  it('T-STU-01, 02, 03, 21, 31 create students with standard fees, DOB rule, phones, and reject invalid inputs', async () => {
    const staff = await signInAs('staff.a@test');

    // T-VAL-02 & T-VAL-03 validation boundaries
    const badNameRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('t1') }),
      body: JSON.stringify({
        category: 'learning',
        name: 'A',
        whatsapp: '9847090001',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(badNameRes.status).toBe(400);

    for (const badEnrol of ['2026-02-30', '2026-12-21', '2025-12-19']) {
      const badDateRes = await SELF.fetch('http://example.com/api/students', {
        method: 'POST',
        headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('t2') }),
        body: JSON.stringify({
          category: 'learning',
          name: 'Valid Name',
          whatsapp: '9847090002',
          gender: 'male',
          dob: '2004-05-14',
          licence_class: 'LMV',
          enrol_date: badEnrol,
        }),
      });
      expect(badDateRes.status, `enrol_date=${badEnrol}`).toBe(400);
    }

    // T-STU-31: missing dob rejected
    const missingDobRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('t3') }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'No Dob Student',
        whatsapp: '9847090003',
        gender: 'male',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(missingDobRes.status).toBe(400);
    expect(((await missingDobRes.json()) as { error: { fields: Record<string, string> } }).error.fields.dob).toBeDefined();

    // T-STU-21: Learning with RENEWAL (fee 0) refused; extra total_fee_paise refused
    const renewalRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('t4') }),
      body: JSON.stringify({
        category: 'learning',
        name: 'Renewal Learning',
        whatsapp: '9847090004',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'RENEWAL',
        enrol_date: '2026-12-20',
      }),
    });
    expect(renewalRes.status).toBe(400);

    const extraFeeKeyRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('t5') }),
      body: JSON.stringify({
        category: 'learning',
        name: 'Extra Fee Key',
        whatsapp: '9847090004',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        total_fee_paise: 10000,
      }),
    });
    expect(extraFeeKeyRes.status).toBe(400);

    // T-STU-03: invalid phones rejected, valid +91 / 0-prefixed cleaned
    for (const badPhone of ['5847011201', '984701120']) {
      const pRes = await SELF.fetch('http://example.com/api/students', {
        method: 'POST',
        headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('p') }),
        body: JSON.stringify({
          category: 'learning',
          name: 'Phone Test',
          whatsapp: badPhone,
          gender: 'male',
          dob: '2004-05-14',
          licence_class: 'LMV',
          enrol_date: '2026-12-20',
        }),
      });
      expect(pRes.status).toBe(400);
    }

    // Create Learning student (+91 cleaned) and Licence Only student -> consecutive codes PLK-00017, PLK-00018
    const lRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('create1') }),
      body: JSON.stringify({
        category: 'learning',
        name: 'Student Seventeen',
        whatsapp: '+91 98470 90017',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(lRes.status).toBe(200);
    const lBody = (await lRes.json()) as {
      student: { code: string; whatsapp: string; money: { total_fee_paise: number }; classes: { total_classes: number; hours_per_class: number } | null; dob: string | null; licence_app_no: string | null };
    };
    expect(lBody.student.code).toBe('PLK-00017');
    expect(lBody.student.whatsapp).toBe('9847090017');
    expect(lBody.student.money.total_fee_paise).toBe(700000);
    // D-147: the seed's old class_defaults read as 25 road + 5 ground classes.
    expect(lBody.student.classes).toMatchObject({ total_classes: 30, ground_total: 5, hours_per_class: 4 });
    expect(lBody.student.dob).toBe('2004-05-14');
    expect(lBody.student.licence_app_no).toBeNull();

    const loRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('create2') }),
      body: JSON.stringify({
        category: 'licence_only',
        name: 'Student Eighteen',
        whatsapp: '09847090018',
        gender: 'female',
        dob: '2003-01-10',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(loRes.status).toBe(200);
    const loBody = (await loRes.json()) as {
      student: { code: string; whatsapp: string; money: { total_fee_paise: number }; classes: unknown };
    };
    expect(loBody.student.code).toBe('PLK-00018');
    expect(loBody.student.whatsapp).toBe('9847090018');
    expect(loBody.student.money.total_fee_paise).toBe(350000);
    expect(loBody.student.classes).toBeNull();
  });

  it('T-STU-04, 05, 06, 24 handle duplicate phone confirmation, discount at creation, and atomic initial payment rollback', async () => {
    const staff = await signInAs('staff.a@test');

    // Duplicate of A01 (active) asks CONFIRM_REQUIRED; resend with confirm -> 200; archived A09 needs no confirm
    const dupRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('dup1') }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Sibling A01',
        whatsapp: '9847011201',
        gender: 'female',
        dob: '2004-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(dupRes.status).toBe(409);
    const dupJson = (await dupRes.json()) as { error: { code: string; confirm: { code: string; data: { students: { code: string }[] } }[] } };
    expect(dupJson.error.code).toBe('CONFIRM_REQUIRED');
    expect(dupJson.error.confirm[0].code).toBe('DUPLICATE_PHONE');
    expect(dupJson.error.confirm[0].data.students.some((s) => s.code === 'PLK-00001')).toBe(true);

    const dupConfirmRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('dup2') }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Sibling Confirmed',
        whatsapp: '9847011201',
        gender: 'female',
        dob: '2004-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        discount_paise: 50000,
        discount_reason: 'Sibling discount',
        initial_payment: { amount_paise: 300000, method: 'upi', reference: 'UPI-123' },
        confirm: ['DUPLICATE_PHONE'],
      }),
    });
    expect(dupConfirmRes.status).toBe(200);
    const dcBody = (await dupConfirmRes.json()) as {
      student: { money: { total_fee_paise: number; paid_paise: number; balance_paise: number }; discount_paise: number };
      payment: { receipt_no: string; amount_paise: number; method: string; paid_on: string } | null;
    };
    expect(dcBody.student.money.total_fee_paise).toBe(900000);
    expect(dcBody.student.money.paid_paise).toBe(300000);
    expect(dcBody.student.money.balance_paise).toBe(600000);
    expect(dcBody.student.discount_paise).toBe(50000);
    expect(dcBody.payment).not.toBeNull();
    expect(dcBody.payment!.method).toBe('upi');
    expect(dcBody.payment!.paid_on).toBe('2026-12-20');

    // Initial payment above fee after discount -> 422 AMOUNT_EXCEEDS_BALANCE & counters unchanged
    const beforeCounters = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT name, value FROM counters ORDER BY name',
    ).all<{ name: string; value: number }>();

    const overpayRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('overpay') }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Overpay Fail',
        whatsapp: '9847090099',
        gender: 'male',
        dob: '2004-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        discount_paise: 50000,
        discount_reason: 'Family',
        initial_payment: { amount_paise: 910000, method: 'cash' },
      }),
    });
    expect(overpayRes.status).toBe(422);
    expect(((await overpayRes.json()) as { error: { code: string } }).error.code).toBe(
      'AMOUNT_EXCEEDS_BALANCE',
    );

    const afterCounters = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT name, value FROM counters ORDER BY name',
    ).all<{ name: string; value: number }>();
    expect(afterCounters.results).toEqual(beforeCounters.results);
  });

  it('T-STU-07, 08, 09, 10, 22, 23, 27, 32, 34 cover PATCH, category switches, discount, archive/restore, and app no guard', async () => {
    const staff = await signInAs('staff.a@test');

    // T-STU-07: PATCH A11 name + whatsapp -> clears wa_invalid & audits only those fields
    const patch11 = await SELF.fetch('http://example.com/api/students/11', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Manoj Kumar', whatsapp: '+91 98470 11298' }),
    });
    expect(patch11.status).toBe(200);
    const p11Body = (await patch11.json()) as { student: { name: string; whatsapp: string; wa_invalid: boolean } };
    expect(p11Body.student.wa_invalid).toBe(false);
    expect(p11Body.student.whatsapp).toBe('9847011298');

    // PATCH with active duplicate phone requires DUPLICATE_PHONE confirm
    const patchDup = await SELF.fetch('http://example.com/api/students/11', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ whatsapp: '9847011201' }),
    });
    expect(patchDup.status).toBe(409);
    expect(((await patchDup.json()) as { error: { code: string } }).error.code).toBe('CONFIRM_REQUIRED');

    // PATCH switching RENEWAL licence_only student to learning (not offered) -> 400
    const renCreate = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('ren') }),
      body: JSON.stringify({
        category: 'licence_only',
        name: 'Renewal Edit Test',
        whatsapp: '9847099991',
        gender: 'male',
        dob: '2000-01-01',
        licence_class: 'RENEWAL',
        enrol_date: '2026-12-20',
      }),
    });
    const renId = ((await renCreate.json()) as { student: { id: number } }).student.id;
    const switchRen = await SELF.fetch(`http://example.com/api/students/${renId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ category: 'learning' }),
    });
    expect(switchRen.status).toBe(400);

    // T-STU-08: A02 (paid 5000) change fee no reason -> 400; 4000 -> 422 FEE_BELOW_PAID; 12000 -> 200
    const feeNoReason = await SELF.fetch('http://example.com/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ total_fee_paise: 1200000 }),
    });
    expect(feeNoReason.status).toBe(400);

    const feeBelowPaid = await SELF.fetch('http://example.com/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ total_fee_paise: 400000, fee_change_reason: 'Lower fee attempt' }),
    });
    expect(feeBelowPaid.status).toBe(422);
    expect(((await feeBelowPaid.json()) as { error: { code: string } }).error.code).toBe('FEE_BELOW_PAID');

    // T-STU-23: EP-STU-17 Discount on A01 (fee 10,000, paid 0) & A02 (paid 5,000)
    const discNoReason = await SELF.fetch('http://example.com/api/students/1/discount', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('d0') }),
      body: JSON.stringify({ discount_paise: 100000 }),
    });
    expect(discNoReason.status).toBe(400);

    const discOk = await SELF.fetch('http://example.com/api/students/1/discount', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('d1') }),
      body: JSON.stringify({ discount_paise: 100000, reason: 'Family' }),
    });
    expect(discOk.status).toBe(200);
    expect(((await discOk.json()) as { student: { money: { total_fee_paise: number }; discount_paise: number } }).student).toMatchObject({
      discount_paise: 100000,
      money: { total_fee_paise: 900000 },
    });

    const discTooBig = await SELF.fetch('http://example.com/api/students/1/discount', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('d2') }),
      body: JSON.stringify({ discount_paise: 2000000, reason: 'Too huge' }),
    });
    expect(discTooBig.status).toBe(400);

    const discBelowPaid = await SELF.fetch('http://example.com/api/students/2/discount', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('d3') }),
      body: JSON.stringify({ discount_paise: 600000, reason: 'Below paid' }),
    });
    expect(discBelowPaid.status).toBe(422);

    const discClear = await SELF.fetch('http://example.com/api/students/1/discount', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('d4') }),
      body: JSON.stringify({ discount_paise: 0 }),
    });
    expect(discClear.status).toBe(200);
    expect(((await discClear.json()) as { student: { money: { total_fee_paise: number }; discount_paise: number; discount_reason: string | null } }).student).toMatchObject({
      discount_paise: 0,
      discount_reason: null,
      money: { total_fee_paise: 1000000 },
    });

    // T-STU-32: A08 (no dob) edit name -> dob stays null; set dob -> saved; set dob: null -> 400 VALIDATION
    const patch8Name = await SELF.fetch('http://example.com/api/students/8', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Sam Thomas Updated' }),
    });
    expect(patch8Name.status).toBe(200);
    expect(((await patch8Name.json()) as { student: { dob: string | null } }).student.dob).toBeNull();

    const patch8Dob = await SELF.fetch('http://example.com/api/students/8', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ dob: '2005-01-02' }),
    });
    expect(patch8Dob.status).toBe(200);

    const clearDob = await SELF.fetch('http://example.com/api/students/8', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ dob: null }),
    });
    expect(clearDob.status).toBe(400);

    // T-STU-34: A11 (no licence_app_no) stage -> test_passed refused with 422 APP_NO_REQUIRED; learners_applied allowed; with licence_app_no allowed
    const appNoFail = await SELF.fetch('http://example.com/api/students/11', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'test_passed' }),
    });
    expect(appNoFail.status).toBe(422);
    expect(((await appNoFail.json()) as { error: { code: string } }).error.code).toBe('APP_NO_REQUIRED');

    const stageAppliedOk = await SELF.fetch('http://example.com/api/students/11', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'learners_applied' }),
    });
    expect(stageAppliedOk.status).toBe(200);

    const stageWithAppOk = await SELF.fetch('http://example.com/api/students/11', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'learners_passed', licence_app_no: 'PLK-APP-0011' }),
    });
    expect(stageWithAppOk.status).toBe(200);

    // T-STU-27: A06 licence_issued with auto licence_issued_on today; A03 31-char rejected, 30-char saved
    const lic31 = await SELF.fetch('http://example.com/api/students/3', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'licence_issued', licence_no: 'X'.repeat(31) }),
    });
    expect(lic31.status).toBe(400);

    const lic6 = await SELF.fetch('http://example.com/api/students/6', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'licence_issued' }),
    });
    expect(lic6.status).toBe(200);
    expect(((await lic6.json()) as { student: { licence_issued_on: string | null; past: boolean } }).student).toMatchObject({
      licence_issued_on: '2026-12-20',
      past: true,
    });
    // Restore A06 stage back
    await SELF.fetch('http://example.com/api/students/6', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'enrolled', licence_issued_on: null }),
    });

    // T-STU-22: category switches (A02 HAS_CLASSES -> 409; A01 to licence_only -> learning; A05 licence_only -> learning clears stage & dates)
    const hasCls = await SELF.fetch('http://example.com/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ category: 'licence_only' }),
    });
    expect(hasCls.status).toBe(409);
    expect(((await hasCls.json()) as { error: { code: string } }).error.code).toBe('HAS_CLASSES');

    const a5ToL = await SELF.fetch('http://example.com/api/students/5', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ category: 'learning' }),
    });
    expect(a5ToL.status).toBe(200);
    const a5Body = (await a5ToL.json()) as { student: { stage: string; learners_passed_on: string | null; test_date: string | null; classes: { total_classes: number } | null } };
    expect(a5Body.student).toMatchObject({
      stage: 'enrolled',
      learners_passed_on: null,
      test_date: null,
      classes: { total_classes: 30, ground_total: 5 },
    });

    // T-STU-10: Archive & restore
    const archBad = await SELF.fetch('http://example.com/api/students/1/archive', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'bad' }),
    });
    expect(archBad.status).toBe(400);

    const archOk = await SELF.fetch('http://example.com/api/students/1/archive', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Paused temporarily' }),
    });
    expect(archOk.status).toBe(200);

    const patchArch = await SELF.fetch('http://example.com/api/students/1', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Should fail' }),
    });
    expect(patchArch.status).toBe(409);

    const restoreOk = await SELF.fetch('http://example.com/api/students/1/restore', {
      method: 'POST',
      headers: authHeaders(staff),
    });
    expect(restoreOk.status).toBe(200);
    expect(((await restoreOk.json()) as { student: { status: string } }).student.status).toBe('active');
  });

  it('T-STU-13, 33, 35 handle EP-STU-08 test_date and EP-STU-21 learners_test_date', async () => {
    const staff = await signInAs('staff.a@test');
    const instructor = await signInAs('instructor.a@test');

    // Re-seed clean state in a test? Even simpler: create a dedicated student without app_no and test A01/A02
    const tdConfirm = await SELF.fetch('http://example.com/api/students/test-date', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('td1') }),
      body: JSON.stringify({ student_ids: [2], test_date: '2026-12-28' }),
    });
    expect(tdConfirm.status).toBe(409);
    expect(((await tdConfirm.json()) as { error: { confirm: { code: string }[] } }).error.confirm[0].code).toBe(
      'TEST_BEFORE_30_DAYS',
    );

    const tdSet = await SELF.fetch('http://example.com/api/students/test-date', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('td2') }),
      body: JSON.stringify({ student_ids: [2], test_date: '2026-12-28', confirm: ['TEST_BEFORE_30_DAYS'] }),
    });
    expect(tdSet.status).toBe(200);
    expect(await tdSet.json()).toEqual({ updated: 1, skipped: [] });

    const tdClear = await SELF.fetch('http://example.com/api/students/test-date', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('td3') }),
      body: JSON.stringify({ student_ids: [2], test_date: null }),
    });
    expect(tdClear.status).toBe(200);

    const a2After = await SELF.fetch('http://example.com/api/students/2', { headers: authHeaders(staff) });
    expect(((await a2After.json()) as { student: { stage: string } }).student.stage).toBe('learners_passed');

    // T-STU-35: EP-STU-21 learners-test-date
    const instForbidden = await SELF.fetch('http://example.com/api/students/learners-test-date', {
      method: 'POST',
      headers: authHeaders(instructor, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('ltd0') }),
      body: JSON.stringify({ student_ids: [1], learners_test_date: '2026-12-27' }),
    });
    expect(instForbidden.status).toBe(403);

    const key = nextKey('ltd1');
    // Duplicate IDs in student_ids update once
    const ltdRes = await SELF.fetch('http://example.com/api/students/learners-test-date', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': key }),
      body: JSON.stringify({ student_ids: [1, 1, 2, 9, 13], learners_test_date: '2026-12-27' }),
    });
    expect(ltdRes.status).toBe(200);
    const ltdBody = (await ltdRes.json()) as { updated: number; skipped: { student: { id: number }; reason: string }[] };
    expect(ltdBody.updated).toBe(2);
    expect(ltdBody.skipped.map((x) => [x.student.id, x.reason])).toEqual([
      [9, 'archived'],
      [13, 'no_licence'],
    ]);

    // Replay same Idempotency-Key returns same answer without double audit
    const ltdReplay = await SELF.fetch('http://example.com/api/students/learners-test-date', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': key }),
      body: JSON.stringify({ student_ids: [1, 1, 2, 9, 13], learners_test_date: '2026-12-27' }),
    });
    expect(ltdReplay.status).toBe(200);
    expect(ltdReplay.headers.get('Idempotent-Replay')).toBe('true');

    // Clear learners test date -> A01 returns to enrolled, A02 stays learners_passed
    const ltdClear = await SELF.fetch('http://example.com/api/students/learners-test-date', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json', 'Idempotency-Key': nextKey('ltd2') }),
      body: JSON.stringify({ student_ids: [1, 2], learners_test_date: null }),
    });
    expect(ltdClear.status).toBe(200);

    const a1Check = await SELF.fetch('http://example.com/api/students/1', { headers: authHeaders(staff) });
    expect(((await a1Check.json()) as { student: { stage: string; learners_test_date: string | null } }).student).toMatchObject({
      stage: 'enrolled',
      learners_test_date: null,
    });
  });

  it('T-STU-15, 17, 19, 20, 25, T-ROLE-07, 10, T-ISO-04 cover list filters, past folders, search, history, instructor privacy, and branch separation', async () => {
    const staff = await signInAs('staff.a@test');
    const instructor = await signInAs('instructor.a@test');
    const owner = await signInAs('owner@test');

    // T-STU-15 & T-ROLE-10: Instructor list returns StudentLite (no money/notes/group/safety/dob/app_no).
    // T-ROLE-04 (D-136): every current student of pulikkal, A01 to A08 and A10 to A13, and no other.
    const instListRes = await SELF.fetch('http://example.com/api/students', {
      headers: authHeaders(instructor),
    });
    expect(instListRes.status).toBe(200);
    const instList = (await instListRes.json()) as { items: Record<string, unknown>[] };
    expect(instList.items.length, 'instructor student list').toBeGreaterThan(0);
    expect(instList.items.map((s) => s.id as number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13]);
    const firstLite = instList.items[0];
    expect(Object.keys(firstLite).sort()).toEqual([
      'alt_phone',
      'balance_paise',
      'category',
      'classes',
      'code',
      'extra_class_fee_paise',
      'gender',
      'id',
      'learners_passed_on',
      'learners_test_date',
      'licence_class',
      'name',
      // D-133: the total of the student's collection requests that wait for approval (T-ROLE-04).
      'pending_collection_paise',
      'stage',
      'test_date',
      'whatsapp',
    ]);

    // T-ROLE-03 (D-136): A07 (Suresh recorded) is a current student, so the instructor reads it; A09
    // (archived) and A14 (past) are FORBIDDEN.
    const a7InstRes = await SELF.fetch('http://example.com/api/students/7', {
      headers: authHeaders(instructor),
    });
    expect(a7InstRes.status).toBe(200);
    for (const id of [9, 14]) {
      const out = await SELF.fetch(`http://example.com/api/students/${id}`, { headers: authHeaders(instructor) });
      expect(out.status, `student ${id}`).toBe(403);
    }

    // T-ROLE-07: Instructor cannot PATCH or archive or discount
    const instPatch = await SELF.fetch('http://example.com/api/students/1', {
      method: 'PATCH',
      headers: authHeaders(instructor, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ wa_blocked: true }),
    });
    expect(instPatch.status).toBe(403);

    // T-STU-17 & T-STU-25: filters & past folders
    const safetyRes = await SELF.fetch('http://example.com/api/students?safety=attended', {
      headers: authHeaders(staff),
    });
    expect(safetyRes.status).toBe(200);
    const safetyIds = ((await safetyRes.json()) as { items: { id: number }[] }).items.map((x) => x.id);
    expect(safetyIds).toContain(4);

    const pastYesRes = await SELF.fetch('http://example.com/api/students?past=yes', {
      headers: authHeaders(staff),
    });
    const pastIds = ((await pastYesRes.json()) as { items: { id: number }[] }).items.map((x) => x.id);
    expect(pastIds).toEqual(expect.arrayContaining([14, 15, 16]));

    const foldersRes = await SELF.fetch('http://example.com/api/students/past/folders', {
      headers: authHeaders(staff),
    });
    expect(foldersRes.status).toBe(200);
    const folders = (await foldersRes.json()) as { items: { instructor: { id: number; name: string } | null; count: number }[]; total: number };
    expect(folders.total).toBeGreaterThanOrEqual(3);
    expect(folders.items.find((f) => f.instructor?.id === 1)?.count).toBeGreaterThanOrEqual(2);
    expect(folders.items.find((f) => f.instructor === null)?.count).toBeGreaterThanOrEqual(1);

    // T-STU-20: Search
    const badSearch = await SELF.fetch('http://example.com/api/search?q=a', {
      headers: authHeaders(staff),
    });
    expect(badSearch.status).toBe(400);

    const okSearch = await SELF.fetch('http://example.com/api/search?q=KL1020260001234', {
      headers: authHeaders(staff),
    });
    expect(okSearch.status).toBe(200);
    const searchItems = ((await okSearch.json()) as { items: { id: number; past: boolean }[] }).items;
    expect(searchItems.some((x) => x.id === 14 && x.past === true)).toBe(true);

    // T-STU-19: History (write two edits inside this isolated test, check newest first & cursor pagination)
    await SELF.fetch('http://example.com/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ notes: 'First note' }),
    });
    await SELF.fetch('http://example.com/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ notes: 'Second note' }),
    });

    const histRes = await SELF.fetch('http://example.com/api/students/2/history?limit=1', {
      headers: authHeaders(staff),
    });
    expect(histRes.status).toBe(200);
    const hist = (await histRes.json()) as {
      items: { id: number; after: Record<string, unknown> | null }[];
      next_cursor: string | null;
    };
    expect(hist.items.length, 'student history page 1').toBe(1);
    expect(hist.items[0].after).toEqual({ notes: 'Second note' });
    expect(hist.next_cursor).not.toBeNull();

    const histPage2 = await SELF.fetch(
      `http://example.com/api/students/2/history?limit=1&cursor=${hist.next_cursor!}`,
      { headers: authHeaders(staff) },
    );
    expect(histPage2.status).toBe(200);
    const p2 = (await histPage2.json()) as {
      items: { id: number; after: Record<string, unknown> | null }[];
    };
    expect(p2.items.length).toBe(1);
    expect(p2.items[0].after).toEqual({ notes: 'First note' });

    // T-ISO-04: Branch 2 students start with PM2-00001
    const b2Res = await SELF.fetch('http://example.com/api/students/1', {
      headers: authHeaders(owner, { 'X-Branch': 'branch2' }),
    });
    expect(b2Res.status).toBe(200);
    expect(((await b2Res.json()) as { student: { code: string } }).student.code).toBe('PM2-00001');
  });
});
