// The requests the F23 Android screens send, run through the typed client against the mock API with
// the seed (docs/17 §2): what MOB-VEHICLE-LOG, the "Vehicle log" view of MOB-MONEY, MOB-JOBS and MOB-JOB
// build with the helpers of this folder is accepted, and the answers they show come back.
import { controls, installMockApi } from '@pulikkal/mock-api';
import { ApiError, addDays, createApiClient, todayIST, type ConfirmItem } from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  JOB_RULE_MESSAGES,
  activeKinds,
  buildJobBody,
  buildPaymentBody,
  emptyJobForm,
  feeTextOf,
  jobSteps,
  mayMoveJob,
} from './jobs';
import { LINK_BADGE, buildLogBody, confirmText, emptyLogForm } from './vehicle-log';

const TODAY = todayIST();

function clientOf(email: string) {
  return createApiClient({
    client: 'android',
    baseUrl: 'http://mock.test',
    getToken: () => `mock.${email}`,
    getBranch: () => 'pulikkal',
    validateResponses: true,
  });
}

async function errorOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof ApiError) return err;
    throw err;
  }
  throw new Error('The request was expected to fail.');
}

beforeEach(() => {
  installMockApi();
  controls.reset();
  controls.set({ data: 'seed', speed: 'instant' });
});

describe('MOB-VEHICLE-LOG against the mock (D-109, D-110)', () => {
  const ravi = clientOf('vehicle.a@test');

  it('saves the entry of the form, refuses a second one for the day, and asks about a wrong start km', async () => {
    const vehicles = (await ravi.epVeh01()).items;
    const swift = vehicles.find((v) => v.vehicle_no === 'KL10AB1234')!;
    expect(swift.last_end_km).toBe(45280);

    // The vehicle is chosen: start km is the last end km, so no question is asked.
    const built = buildLogBody(
      {
        ...emptyLogForm(TODAY),
        vehicleNo: swift.vehicle_no,
        startKm: String(swift.last_end_km),
        endKm: '45330',
        fuelOn: true,
        fuelAmount: '1000',
        litres: '10',
        expenses: [{ amount: '350', note: 'Puncture repair', method: 'cash' }],
      },
      TODAY,
    );
    if (!('body' in built)) throw new Error('The form should build a body.');
    const saved = await ravi.epVeh03(built.body, { idempotencyKey: 'f23-flow-1' });
    expect(saved.log).toMatchObject({ km: 50, total_paise: 135000, log_date: TODAY });

    const again = await errorOf(ravi.epVeh03(built.body, { idempotencyKey: 'f23-flow-2' }));
    expect(again.code).toBe('VEHICLE_LOG_EXISTS');

    // Another vehicle, a start km that is not its last end km: the soft rule, then the repeat with confirm.
    const other = vehicles.find((v) => v.vehicle_no === 'KL10CD5678')!;
    const wrong = { ...emptyLogForm(TODAY), vehicleNo: other.vehicle_no, startKm: '82000', endKm: '82100' };
    const first = buildLogBody(wrong, TODAY);
    if (!('body' in first)) throw new Error('The form should build a body.');
    const asked = await errorOf(ravi.epVeh03(first.body, { idempotencyKey: 'f23-flow-3' }));
    expect(asked.code).toBe('CONFIRM_REQUIRED');
    const items: ConfirmItem[] = asked.confirm ?? [];
    expect(items.map((item) => item.code)).toEqual(['START_KM_MISMATCH']);
    expect(confirmText(items[0]!)).toMatch(
      /^The start km is not the last end km of this vehicle \(82,060 km on \d{2} [A-Z][a-z]{2} \d{4}\)\. Save anyway\?$/,
    );
    const repeat = buildLogBody(wrong, TODAY, items.map((item) => item.code));
    if (!('body' in repeat)) throw new Error('The form should build a body.');
    expect((await ravi.epVeh03(repeat.body, { idempotencyKey: 'f23-flow-4' })).log.km).toBe(100);
  });

  it('reads own entries only, cancelled ones included, with no list by vehicle or by driver', async () => {
    const list = await ravi.epVeh02({ from: addDays(TODAY, -40), to: TODAY, voided: 'all', limit: '200' });
    expect(list.by_vehicle).toBeNull();
    expect(list.by_driver).toBeNull();
    expect(new Set(list.items.map((log) => log.driver.name))).toEqual(new Set(['Ravi']));
    expect(list.items.some((log) => log.voided_at !== null && log.void_reason === 'Entered twice')).toBe(true);
  });

  it('is refused everywhere else, so the screen calls nothing but the vehicle log (D-109)', async () => {
    expect((await errorOf(ravi.epSet01())).code).toBe('FORBIDDEN');
    expect((await errorOf(ravi.epJob01())).code).toBe('FORBIDDEN');
    expect((await errorOf(ravi.epVeh04(7, { reason: 'Entered twice' }))).code).toBe('FORBIDDEN');
  });
});

describe('MOB-MONEY, the vehicle log view and linked rows, against the mock (D-110)', () => {
  const priya = clientOf('staff.a@test');
  const range = { from: addDays(TODAY, -40), to: TODAY };

  it('shows totals, by vehicle and driver expense, and cancels an entry once', async () => {
    const log = await priya.epVeh02({ ...range, limit: '200' });
    expect(log.totals).toMatchObject({ entries: 7, km: 300, total_paise: 420000, cost_per_km_paise: 1400 });
    expect(log.by_vehicle).toHaveLength(2);
    expect(log.by_driver?.map((d) => d.driver.name).sort()).toEqual(['Ravi', 'Suresh']);

    const entry = log.items.find((item) => item.fuel_entry !== null)!;
    const cancelled = await priya.epVeh04(entry.id, { reason: 'Entered twice' });
    expect(cancelled.log.voided_at).not.toBeNull();
    expect((await priya.epVeh02({ ...range, limit: '200' })).totals.entries).toBe(6);
    // ALREADY_VOIDED is the server's answer; the mock gives it through "fail next" (docs/17 §2.3).
    controls.set({ failNext: { on: 'save', code: 'ALREADY_VOIDED' } });
    expect((await errorOf(priya.epVeh04(entry.id, { reason: 'Entered twice' }))).code).toBe('ALREADY_VOIDED');
  });

  it('marks the linked rows of the money list, which cannot be cancelled there', async () => {
    const rows = (await priya.epTxn01({ ...range, voided: 'no', limit: '200' })).items;
    const linked = rows.filter((row) => row.link !== null);
    expect(new Set(linked.map((row) => LINK_BADGE[row.link!.kind]))).toEqual(new Set(['Vehicle log', 'Paperwork']));
    const refused = await errorOf(priya.epTxn04(linked[0]!.id, { reason: 'Entered twice' }));
    expect(refused.code).toBe('LINKED_ENTRY');
  });
});

describe('MOB-JOBS and MOB-JOB against the mock (D-108)', () => {
  const priya = clientOf('staff.a@test');

  it('lists the six jobs with the totals of the strip, and filters by status', async () => {
    const all = await priya.epJob01({ limit: '50' });
    expect(all.items).toHaveLength(6);
    expect(all.totals).toMatchObject({ paid_paise: 280000, balance_paise: 220000 });
    const delivered = await priya.epJob01({ status: 'delivered', limit: '50' });
    expect(delivered.items.map((job) => job.status)).toEqual(['delivered', 'delivered']);
    expect((await priya.epJob01({ q: '9847000103', limit: '50' })).items).toHaveLength(1);
  });

  it('adds a job with a first payment, moves it on, takes the balance and no more, and cancels a payment', async () => {
    const kinds = activeKinds((await priya.epSet01()).paperwork_kinds);
    const rc = kinds.find((kind) => kind.code === 'RC')!;
    const built = buildJobBody(
      {
        ...emptyJobForm(TODAY),
        customerName: 'Latha S',
        phone: '9847000199',
        kind: rc.code,
        agreedFee: feeTextOf(rc),
        payAmount: '400',
      },
      TODAY,
      kinds,
    );
    if (!('body' in built)) throw new Error('The form should build a body.');
    const added = await priya.epJob02(built.body, { idempotencyKey: 'f23-flow-job' });
    expect(added.job).toMatchObject({ status: 'received', paid_paise: 40000, balance_paise: 60000 });
    const id = added.job.id;

    // The next step, then a later one from "More".
    const next = jobSteps(added.job.status).next!;
    expect(next).toBe('submitted');
    const moved = (await priya.epJob04(id, { status: next })).job;
    expect(mayMoveJob(moved, 'delivered')).toBe(true);
    expect(mayMoveJob(moved, 'received')).toBe(false);

    // ₹700 is above the balance of ₹600: the sheet refuses it and sends nothing. ₹600 is taken.
    const input = { method: 'cash' as const, date: TODAY };
    expect(buildPaymentBody({ ...input, amount: '700' }, moved, TODAY)).toHaveProperty('errors.amount');
    const pay = buildPaymentBody({ ...input, amount: '600' }, moved, TODAY);
    if (!('body' in pay)) throw new Error('The sheet should build a body.');
    const paid = await priya.epJob05(id, pay.body, { idempotencyKey: 'f23-flow-pay' });
    expect(paid.job).toMatchObject({ paid_paise: 100000, balance_paise: 0 });

    const voided = await priya.epJob06(id, paid.payment.id, { reason: 'Entered twice' });
    expect(voided.job).toMatchObject({ paid_paise: 40000, balance_paise: 60000 });
    // ALREADY_VOIDED and WRONG_STATUS are the server's answers; the mock gives them through "fail next".
    controls.set({ failNext: { on: 'save', code: 'ALREADY_VOIDED' } });
    const twice = await errorOf(priya.epJob06(id, paid.payment.id, { reason: 'Entered twice' }));
    expect(JOB_RULE_MESSAGES[twice.code]).toBe('This payment is already cancelled.');
    controls.set({ failNext: { on: 'save', code: 'WRONG_STATUS' } });
    const stale = await errorOf(priya.epJob04(id, { status: 'finished' }));
    expect(JOB_RULE_MESSAGES[stale.code]).toBe('This job has moved on. Pull to refresh.');

    const detail = await priya.epJob03(id);
    expect(detail.payments).toHaveLength(2);
    expect(detail.payments.every((payment) => payment.link?.kind === 'job')).toBe(true);

    // Cancel the job with a reason: its payments stay, its balance is 0, and nothing more is offered.
    const cancelled = (await priya.epJob04(id, { status: 'cancelled', cancel_reason: 'Customer took the papers back' })).job;
    expect(cancelled).toMatchObject({ status: 'cancelled', paid_paise: 40000, balance_paise: 0 });
    expect(jobSteps(cancelled.status)).toEqual({ next: null, later: [], canCancel: false });
  });
});
