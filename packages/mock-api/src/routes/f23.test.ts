import { beforeEach, describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  jobSchema,
  transactionSchema,
  vehicleLogSchema,
  type Job,
  type Transaction,
  type VehicleLog,
  type VehicleLogTotals,
} from '@pulikkal/shared';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';
import { ROUTES } from './index';

// Stage F23 (D-108 to D-110): the Vehicle In-charge, the vehicle log and paperwork jobs on the mock API.
// Lnn is the vehicle log entry with id nn and Jnn the job with id nn (docs/13 section 2).
//
// The mock is not a second backend (docs/17 section 2.3, rule 1). Of the rules of docs/04 sections 11
// and 12 it answers VEHICLE_LOG_EXISTS, the START_KM_MISMATCH question and LINKED_ENTRY itself; the
// two allowed days, the balance of a job, the fee against what is paid, the status moves and
// CATEGORY_NOT_ALLOWED come from the forms and from "fail next". The cases below say which is which.

// 2026-12-20 10:00 IST.
const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const TODAY = '2026-12-20';
const YESTERDAY = '2026-12-19';
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' };

function headers(email: string, branch = 'pulikkal') {
  return { Authorization: `Bearer mock.${email}`, 'X-Branch': branch };
}
const STAFF = headers('staff.a@test');
const OWNER = headers('owner@test');
const ARUN = headers('instructor.a@test');
const RAVI = headers('vehicle.a@test');
const STAFF_B = headers('staff.b@test', 'branch2');

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
type Options = { body?: unknown; query?: Record<string, string>; as?: Record<string, string> };

async function call(method: Method, path: string, options: Options = {}) {
  return handle({
    method,
    path,
    query: options.query ?? {},
    headers: options.as ?? STAFF,
    body: options.body,
  });
}

type ErrorBody = {
  error: {
    code: string;
    fields?: Record<string, string>;
    confirm?: { code: string; data?: Record<string, unknown> }[];
  };
};
const code = (res: { body?: unknown }) => (res.body as ErrorBody).error.code;

type LogList = {
  items: VehicleLog[];
  totals: VehicleLogTotals;
  by_vehicle: (VehicleLogTotals & { vehicle: { vehicle_no: string } })[] | null;
  by_driver: (VehicleLogTotals & { driver: { id: number; name: string } })[] | null;
};
type JobList = {
  items: Job[];
  totals: { count: number; agreed_paise: number; paid_paise: number; balance_paise: number };
};

const plk = () => getStore().branches.get('pulikkal')!;
const linkedTo = (kind: 'vehicle_log' | 'job', id: number) =>
  plk().transactions.filter((t) => t.link?.kind === kind && t.link.id === id);
const lastActivity = () => plk().activity[0];

/** Everything a refused request must leave alone. */
const rows = () =>
  JSON.stringify({
    logs: plk().vehicleLogs,
    jobs: plk().jobs,
    transactions: plk().transactions,
    students: plk().students.length,
    payments: plk().payments.length,
    outbox: plk().outbox.length,
    activity: plk().activity.length,
    settings: plk().settings,
  });

async function month(as = STAFF) {
  const res = await call('GET', '/api/dashboard', { query: { month: '2026-12' }, as });
  expect(res.status).toBe(200);
  return (res.body as { month: { expenses_paise: number; other_income_paise: number } }).month;
}

async function logs(query: Record<string, string> = DECEMBER, as = STAFF): Promise<LogList> {
  const res = await call('GET', '/api/vehicle-log', { query, as });
  expect(res.status).toBe(200);
  return res.body as LogList;
}

async function jobs(query: Record<string, string> = {}): Promise<JobList> {
  const res = await call('GET', '/api/jobs', { query });
  expect(res.status).toBe(200);
  return res.body as JobList;
}

async function job(id: number): Promise<{ job: Job; payments: Transaction[] }> {
  const res = await call('GET', `/api/jobs/${id}`);
  expect(res.status).toBe(200);
  return res.body as { job: Job; payments: Transaction[] };
}

const ENTRY_TODAY = {
  log_date: TODAY,
  vehicle_no: 'KL10AB1234',
  start_km: 45280,
  end_km: 45330,
  fuel: { amount_paise: 100000, litres_milli: 10000, method: 'cash' },
  other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' }],
};
const addEntry = (body: unknown, as = RAVI) => call('POST', '/api/vehicle-log', { body, as });

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('seed of docs/13 section 2 for D-108 to D-110', () => {
  it('has the Vehicle In-charge vehicle.a@test, linked to Ravi, a staff row that is not an instructor', () => {
    const user = getStore().central.users.find((u) => u.email === 'vehicle.a@test')!;
    expect(user).toMatchObject({ name: 'Ravi', role: 'vehicle_incharge', branch_slug: 'pulikkal', active: true });
    const ravi = plk().staff.find((s) => s.id === user.staff_id)!;
    expect(ravi).toMatchObject({
      name: 'Ravi',
      is_instructor: false,
      monthly_salary_paise: 1500000,
      user_id: user.id,
      active: true,
    });
    // branch2 has no Vehicle In-charge.
    expect(getStore().central.users.filter((u) => u.role === 'vehicle_incharge')).toHaveLength(1);
    expect(getStore().branches.get('branch2')!.staff.some((s) => s.name === 'Ravi')).toBe(false);
  });

  it('has the three vehicles, and twelve categories of which four are system categories', () => {
    expect(plk().settings.vehicles).toEqual([
      { vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', active: true },
      { vehicle_no: 'KL10CD5678', label: 'Bolero', fuel: 'diesel', active: true },
      { vehicle_no: 'KL10EF9012', label: 'Old Alto', fuel: 'petrol', active: false },
    ]);
    expect(plk().settings.paperwork_kinds.map((k) => [k.code, k.fee_paise])).toEqual([
      ['OWNERSHIP', 150000],
      ['RC', 100000],
      ['HP', 100000],
      ['LIC_RENEWAL', 80000],
      ['BRAKE', 50000],
      ['FITNESS', 100000],
    ]);
    expect(plk().categories).toHaveLength(12);
    expect(
      plk()
        .categories.filter((c) => c.system_key !== null)
        .map((c) => [c.name, c.type, c.system_key]),
    ).toEqual([
      ['Salary', 'expense', 'salary'],
      ['Petrol', 'expense', 'petrol'],
      ['Vehicle maintenance', 'expense', 'vehicle'],
      ['Paperwork', 'income', 'paperwork'],
    ]);
  });

  it('has the entries L01 to L08, with L03 cancelled and L08 in Suresh\'s name', () => {
    const all = plk().vehicleLogs;
    for (const log of all) expect(() => vehicleLogSchema.parse(log)).not.toThrow();
    expect(
      all.map((l) => [l.id, l.log_date, l.vehicle.vehicle_no, l.driver.name, l.start_km, l.end_km, l.total_paise]),
    ).toEqual([
      [1, '2026-12-13', 'KL10AB1234', 'Ravi', 45000, 45040, 100000],
      [2, '2026-12-14', 'KL10AB1234', 'Ravi', 45040, 45080, 0],
      [3, '2026-12-15', 'KL10AB1234', 'Ravi', 45080, 45120, 50000],
      [4, '2026-12-16', 'KL10AB1234', 'Ravi', 45120, 45160, 105000],
      [5, '2026-12-17', 'KL10AB1234', 'Ravi', 45160, 45200, 0],
      [6, '2026-12-18', 'KL10AB1234', 'Ravi', 45200, 45240, 35000],
      [7, '2026-12-19', 'KL10AB1234', 'Ravi', 45240, 45280, 0],
      [8, '2026-12-19', 'KL10CD5678', 'Suresh', 82000, 82060, 180000],
    ]);
    expect(all.filter((l) => l.voided_at !== null).map((l) => [l.id, l.voided_by_name, l.void_reason])).toEqual([
      [3, 'Priya', 'Entered twice'],
    ]);
    expect(all[3].fuel_entry).toEqual({ amount_paise: 105000, litres_milli: 10500, method: 'upi', station: null });
    expect(all[5].other_expenses).toEqual([{ amount_paise: 35000, note: 'Puncture repair', method: 'cash' }]);
    expect(all[7].fuel).toBe('diesel');
    expect(all[7].created_by_name).toBe('Suresh');
    // No vehicle has an entry for today, so the in-charge can add one.
    expect(all.some((l) => l.log_date === TODAY)).toBe(false);
  });

  it('holds the money of the entries and of the jobs as linked rows, and no other transaction', () => {
    const all = plk().transactions;
    for (const t of all) expect(() => transactionSchema.parse(t)).not.toThrow();
    expect(all.every((t) => t.link !== null)).toBe(true);

    // Five linked expense rows, one of them cancelled with L03.
    const expenses = all.filter((t) => t.type === 'expense');
    expect(
      expenses.map((t) => [t.link!.id, t.category.name, t.amount_paise, t.method, t.litres_milli, t.odometer_km]),
    ).toEqual([
      [1, 'Petrol', 100000, 'cash', 10000, 45040],
      [3, 'Petrol', 50000, 'cash', 5000, 45120],
      [4, 'Petrol', 105000, 'upi', 10500, 45160],
      [6, 'Vehicle maintenance', 35000, 'cash', null, null],
      [8, 'Petrol', 180000, 'cash', 20000, 82060],
    ]);
    expect(expenses.every((t) => t.link!.kind === 'vehicle_log')).toBe(true);
    expect(expenses.filter((t) => t.voided_at !== null).map((t) => t.link!.id)).toEqual([3]);
    // Each row is dated as its entry and created in the driver's name.
    expect(expenses[0]).toMatchObject({ txn_date: '2026-12-13', vehicle_no: 'KL10AB1234', created_by_name: 'Ravi' });
    expect(expenses[3]).toMatchObject({ txn_date: '2026-12-18', note: 'Puncture repair', created_by_name: 'Ravi' });
    expect(expenses[4].created_by_name).toBe('Suresh');

    const income = all.filter((t) => t.type === 'income');
    expect(income.map((t) => [t.link!.id, t.amount_paise, t.method, t.txn_date, t.voided_at !== null])).toEqual([
      [2, 50000, 'cash', '2026-12-15', false],
      [3, 100000, 'upi', '2026-12-16', false],
      [4, 80000, 'cash', '2026-12-14', false],
      [5, 20000, 'cash', '2026-12-17', false],
      [6, 30000, 'cash', '2026-12-18', false],
      [6, 20000, 'upi', '2026-12-18', true],
    ]);
    expect(income.every((t) => t.link!.kind === 'job' && t.category.system_key === 'paperwork')).toBe(true);
    expect(income[5]).toMatchObject({ voided_by_name: 'Priya', void_reason: 'Entered twice' });
  });

  it('has the jobs J01 to J06', async () => {
    const all = (await jobs()).items.sort((a, b) => a.id - b.id);
    for (const j of all) expect(() => jobSchema.parse(j)).not.toThrow();
    expect(
      all.map((j) => [
        j.customer_name,
        j.phone,
        j.vehicle_no,
        j.kind,
        j.received_on,
        j.agreed_fee_paise,
        j.paid_paise,
        j.balance_paise,
        j.status,
      ]),
    ).toEqual([
      ['Anil Kumar', '9847000101', 'KL10AA1111', 'OWNERSHIP', '2026-12-19', 150000, 0, 150000, 'received'],
      ['Beena Thomas', '9847000102', 'KL10BB2222', 'RC', '2026-12-15', 100000, 50000, 50000, 'submitted'],
      ['Faisal K', '9847000103', 'KL10CC3333', 'HP', '2026-12-14', 100000, 100000, 0, 'finished'],
      ['Gopi Nair', '9847000104', null, 'LIC_RENEWAL', '2026-12-12', 80000, 80000, 0, 'delivered'],
      // A cancelled job keeps its payment, and its balance is 0.
      ['Hari Das', '9847000105', 'KL10DD4444', 'FITNESS', '2026-12-17', 100000, 20000, 0, 'cancelled'],
      ['Jaya Menon', '9847000106', 'KL10EE5555', 'BRAKE', '2026-12-16', 50000, 30000, 20000, 'delivered'],
    ]);
    expect(all[4].cancel_reason).toBe('Customer took the papers back');
    expect(all.filter((j) => j.status !== 'cancelled').every((j) => j.cancel_reason === null)).toBe(true);
  });

  it('gives the month figures of the seed: expenses 4,200 and other income 2,800', async () => {
    const figures = await month();
    expect(figures.expenses_paise).toBe(420000);
    expect(figures.other_income_paise).toBe(280000);
  });

  it('branch2 has no vehicle, no entry and no job; empty has none either; demo is the seed plus its rows', () => {
    const br2 = getStore().branches.get('branch2')!;
    expect(br2.settings.vehicles).toEqual([]);
    expect(br2.settings.paperwork_kinds).toHaveLength(6);
    expect(br2.vehicleLogs).toEqual([]);
    expect(br2.jobs).toEqual([]);
    expect(br2.transactions).toEqual([]);
    const seedLogs = JSON.stringify(plk().vehicleLogs);
    const seedJobs = JSON.stringify(plk().jobs);

    controls.set({ data: 'demo' });
    // Nothing beyond the seed for the vehicle log and paperwork (docs/17 section 2.5).
    expect(JSON.stringify(plk().vehicleLogs)).toBe(seedLogs);
    expect(JSON.stringify(plk().jobs)).toBe(seedJobs);
    expect(plk().settings.vehicles).toHaveLength(3);
    const ids = plk().transactions.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(plk().transactions.filter((t) => t.link !== null)).toHaveLength(11);
    expect(plk().transactions.filter((t) => t.link === null).length).toBeGreaterThan(0);
    expect(plk().nextTransactionId).toBe(Math.max(...ids) + 1);
    expect(getStore().branches.get('branch2')!.vehicleLogs).toEqual([]);

    controls.set({ data: 'empty' });
    // "No vehicles yet" for the in-charge, who can still sign in.
    expect(plk().settings.vehicles).toEqual([]);
    expect(plk().vehicleLogs).toEqual([]);
    expect(plk().jobs).toEqual([]);
    expect(getStore().central.users.some((u) => u.email === 'vehicle.a@test')).toBe(true);
    expect(plk().staff.some((s) => s.name === 'Ravi')).toBe(true);
  });
});

describe('T-MOCK-01 for the vehicle log and paperwork routes', () => {
  it('answers in the shared shapes in the seed, demo and empty data sets', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });
      controls.reset();
      // handle() parses every answer with the route's shared response schema.
      for (const as of [STAFF, OWNER, RAVI]) {
        expect((await call('GET', '/api/vehicle-log/vehicles', { as })).status, dataset).toBe(200);
        expect((await call('GET', '/api/vehicle-log', { as, query: { voided: 'all' } })).status, dataset).toBe(200);
      }
      for (const as of [STAFF, OWNER]) {
        expect((await call('GET', '/api/jobs', { as })).status, dataset).toBe(200);
        expect((await call('GET', '/api/transactions', { as, query: { voided: 'all' } })).status, dataset).toBe(200);
        expect((await call('GET', '/api/settings', { as })).status, dataset).toBe(200);
      }
      const made = await call('POST', '/api/jobs', {
        body: { customer_name: 'Kiran Raj', phone: '9847000107', kind: 'RC', payment: { amount_paise: 50000, method: 'cash' } },
      });
      expect(made.status, dataset).toBe(200);
      const id = (made.body as { job: Job }).job.id;
      expect((await call('GET', `/api/jobs/${id}`)).status, dataset).toBe(200);
      expect((await call('PATCH', `/api/jobs/${id}`, { body: { status: 'submitted' } })).status, dataset).toBe(200);
    }
    // In `empty` the in-charge reads "No vehicles yet": the picker is empty and an entry has no vehicle to name.
    expect((await call('GET', '/api/vehicle-log/vehicles', { as: RAVI })).body).toEqual({ items: [] });
    expect((await addEntry(ENTRY_TODAY)).status).toBe(400);
  });
});

describe('the Vehicle In-charge reaches seven endpoints and nothing else (D-109, D-115)', () => {
  const FIVE = ['EP-AUTH-03', 'EP-AUTH-04', 'EP-AUTH-10', 'EP-AUTH-11', 'EP-PUSH-01', 'EP-PUSH-02', 'EP-VEH-01', 'EP-VEH-02', 'EP-VEH-03'];

  it('T-ROLE-18 walks every mock route as vehicle.a@test', async () => {
    const before = rows();
    const refused: string[] = [];
    const reached: string[] = [];
    for (const route of ROUTES) {
      if (route.public || route.ep === null) continue;
      const path = route.path
        .split('/')
        .map((part) => (part.startsWith(':') ? '1' : part.startsWith('*') ? 'x' : part))
        .join('/');
      const res = await call(route.method, path, { as: RAVI, body: route.method === 'GET' ? undefined : {} });
      if (res.status === 403) {
        expect(code(res), `${route.ep} ${route.method} ${route.path}`).toBe('FORBIDDEN');
        refused.push(route.ep);
      } else {
        reached.push(route.ep);
      }
    }
    expect(reached.sort()).toEqual(FIVE);
    // Every other endpoint of permissions.ts that has a mock route was refused, and nothing was written.
    const userEndpoints = Object.keys(PERMISSIONS).filter(
      (ep) => Array.isArray(PERMISSIONS[ep as keyof typeof PERMISSIONS]) && !FIVE.includes(ep),
    );
    expect([...new Set(refused)].sort()).toEqual(userEndpoints.sort());
    for (const ep of ['EP-SET-01', 'EP-DASH-03', 'EP-DASH-04', 'EP-STU-01', 'EP-TXN-01', 'EP-STF-01', 'EP-VEH-04', 'EP-JOB-01']) {
      expect(refused).toContain(ep);
    }
    expect(rows()).toBe(before);
  });

  it('signs in on the local test route and lands on the branch home, with no instructor switches', async () => {
    const session = await handle({
      method: 'POST',
      path: '/api/test/session',
      query: {},
      headers: {},
      body: { email: 'vehicle.a@test', client: 'android' },
    });
    expect(session.status).toBe(200);
    expect(session.body).toMatchObject({ token: 'mock.vehicle.a@test', home: '/b/pulikkal' });

    const me = await call('GET', '/api/me', { as: RAVI });
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({
      user: { email: 'vehicle.a@test', role: 'vehicle_incharge', branch_slug: 'pulikkal', staff_id: 3 },
      branches: [{ slug: 'pulikkal' }],
      instructor: null,
    });
    expect((await call('POST', '/api/auth/logout', { as: RAVI })).status).toBe(204);
    // The owner's sign-in page signs them in too, and places them in their own branch (D-145).
    const admin = await handle({
      method: 'POST',
      path: '/api/auth/google',
      query: {},
      headers: {},
      body: { credential: 'vehicle.a@test', login_slug: 'admin', client: 'web' },
    });
    expect(admin.status).toBe(200);
    expect(admin.body).toMatchObject({ home: '/b/pulikkal', user: { role: 'vehicle_incharge' } });
  });

  it('T-ROLE-19 reads only Ravi\'s entries, with no list by vehicle or by driver', async () => {
    for (const query of [DECEMBER, { ...DECEMBER, driver_staff_id: '2' }]) {
      const own = await logs(query, RAVI);
      // L01, L02, L04 to L07; never L08 (Suresh's), whatever driver_staff_id says.
      expect(own.items.map((l) => l.id)).toEqual([7, 6, 5, 4, 2, 1]);
      expect(own.items.every((l) => l.driver.name === 'Ravi')).toBe(true);
      expect(own.totals).toMatchObject({ entries: 6, km: 240, total_paise: 240000, cost_per_km_paise: 1000 });
      expect(own.by_vehicle).toBeNull();
      expect(own.by_driver).toBeNull();
    }
    // Their own cancelled entry is theirs to read too.
    expect((await logs({ ...DECEMBER, voided: 'all' }, RAVI)).items.map((l) => l.id)).toEqual([7, 6, 5, 4, 3, 2, 1]);

    const vehicles = await call('GET', '/api/vehicle-log/vehicles', { as: RAVI });
    expect(vehicles.body).toEqual({
      items: [
        { vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', last_end_km: 45280, last_date: YESTERDAY },
        // The last end km of a vehicle is its latest entry, whoever entered it.
        { vehicle_no: 'KL10CD5678', label: 'Bolero', fuel: 'diesel', last_end_km: 82060, last_date: YESTERDAY },
      ],
    });
  });

  it('T-ROLE-21 refuses the instructor on all ten, staff on adding an entry, and the in-charge on cancelling', async () => {
    const before = rows();
    const asInstructor: [Method, string][] = [
      ['GET', '/api/vehicle-log/vehicles'],
      ['GET', '/api/vehicle-log'],
      ['POST', '/api/vehicle-log'],
      ['POST', '/api/vehicle-log/7/void'],
      ['GET', '/api/jobs'],
      ['POST', '/api/jobs'],
      ['GET', '/api/jobs/1'],
      ['PATCH', '/api/jobs/1'],
      ['POST', '/api/jobs/1/payments'],
      ['POST', '/api/jobs/2/payments/6/void'],
    ];
    for (const [method, path] of asInstructor) {
      const res = await call(method, path, { as: ARUN, body: method === 'GET' ? undefined : {} });
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(code(res)).toBe('FORBIDDEN');
    }
    // Only the in-charge enters the log: not staff, not the owner.
    for (const as of [STAFF, OWNER]) {
      const res = await addEntry(ENTRY_TODAY, as);
      expect(res.status).toBe(403);
      expect(code(res)).toBe('FORBIDDEN');
    }
    const cancel = await call('POST', '/api/vehicle-log/7/void', { as: RAVI, body: { reason: 'Wrong entry' } });
    expect(cancel.status).toBe(403);
    expect((await call('GET', '/api/jobs', { as: RAVI })).status).toBe(403);
    expect(plk().vehicleLogs.find((l) => l.id === 7)!.voided_at).toBeNull();
    expect(rows()).toBe(before);
  });

  it('T-ISO-11 keeps the in-charge in their own branch, and branch2 reads nothing of pulikkal', async () => {
    const before = rows();
    const other = headers('vehicle.a@test', 'branch2');
    const refused = [
      await call('GET', '/api/vehicle-log/vehicles', { as: other }),
      await call('GET', '/api/vehicle-log', { as: other }),
      await addEntry(ENTRY_TODAY, other),
    ];
    for (const res of refused) {
      expect(res.status).toBe(403);
      expect(code(res)).toBe('BRANCH_FORBIDDEN');
    }
    expect(rows()).toBe(before);
    expect(getStore().branches.get('branch2')!.vehicleLogs).toEqual([]);

    const theirLogs = await call('GET', '/api/vehicle-log', { as: STAFF_B });
    expect(theirLogs.body).toEqual({
      items: [],
      next_cursor: null,
      totals: { entries: 0, km: 0, fuel_paise: 0, litres_milli: 0, other_paise: 0, total_paise: 0, cost_per_km_paise: null },
      by_vehicle: [],
      by_driver: [],
    });
    const theirJobs = await call('GET', '/api/jobs', { as: STAFF_B });
    expect(theirJobs.body).toEqual({
      items: [],
      next_cursor: null,
      totals: { count: 0, agreed_paise: 0, paid_paise: 0, balance_paise: 0 },
    });
    expect((await call('GET', '/api/vehicle-log/vehicles', { as: STAFF_B })).body).toEqual({ items: [] });
  });

  it('the settings go to the office only: an instructor gets no vehicles and no kinds', async () => {
    const office = (await call('GET', '/api/settings')).body as Record<string, unknown>;
    expect(office.vehicles).toHaveLength(3);
    expect(office.paperwork_kinds).toHaveLength(6);
    const instructor = (await call('GET', '/api/settings', { as: ARUN })).body as Record<string, unknown>;
    expect(instructor).not.toHaveProperty('vehicles');
    expect(instructor).not.toHaveProperty('paperwork_kinds');
    expect((await call('GET', '/api/settings', { as: RAVI })).status).toBe(403);
  });

  it('EP-ADM-05 links a new Vehicle In-charge to a staff record, and the schema asks for one', async () => {
    const base = { email: 'driver2@test', name: 'Suresh', role: 'vehicle_incharge', branch_id: 1 };
    const without = await call('POST', '/api/admin/users', { as: OWNER, body: base });
    expect(without.status).toBe(400);
    expect((without.body as ErrorBody).error.fields).toHaveProperty('staff_id');

    const created = await call('POST', '/api/admin/users', { as: OWNER, body: { ...base, staff_id: 2 } });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ role: 'vehicle_incharge', branch_slug: 'pulikkal', staff_id: 2 });
    // docs/05: sets staff.user_id, so Suresh is no longer a staff record with no login.
    expect(plk().staff.find((s) => s.id === 2)!.user_id).toBe((created.body as { id: number }).id);

    const listed = await call('GET', '/api/admin/users', { as: OWNER, query: { role: 'vehicle_incharge' } });
    expect((listed.body as { items: { email: string }[] }).items.map((u) => u.email)).toEqual([
      'vehicle.a@test',
      'driver2@test',
    ]);
    // The new user reads Suresh's entries, not Ravi's.
    const theirs = await logs(DECEMBER, headers('driver2@test'));
    expect(theirs.items.map((l) => l.id)).toEqual([8]);
  });
});

describe('vehicle log (BR-VEH-01 to 08)', () => {
  it('T-VEH-01 saves the vehicles as the schema cleans them, and refuses a number used twice', async () => {
    const three = plk().settings.vehicles;
    const saved = await call('PUT', '/api/settings/vehicles', {
      body: [...three, { vehicle_no: 'kl 10 gh 3456', label: 'Tempo', fuel: 'diesel', active: true }],
    });
    expect(saved.status).toBe(200);
    expect(plk().settings.vehicles[3]).toEqual({ vehicle_no: 'KL10GH3456', label: 'Tempo', fuel: 'diesel', active: true });
    expect(lastActivity()).toMatchObject({ action: 'settings.update', actor_name: 'Priya' });

    const twice = await call('PUT', '/api/settings/vehicles', { body: [...three, three[0]] });
    expect(twice.status).toBe(400);
    expect(code(twice)).toBe('VALIDATION');
    expect(plk().settings.vehicles).toHaveLength(4);

    // Staff and the owner edit the list; an instructor and the in-charge do not.
    expect((await call('PUT', '/api/settings/vehicles', { as: OWNER, body: three })).status).toBe(200);
    for (const as of [ARUN, RAVI]) {
      expect((await call('PUT', '/api/settings/vehicles', { as, body: [] })).status).toBe(403);
    }
    expect(plk().settings.vehicles).toHaveLength(3);
  });

  it('a number in use that is changed or left out is the server\'s rule: VALIDATION through "fail next"', async () => {
    controls.set({ failNext: { on: 'save', code: 'VALIDATION' } });
    const res = await call('PUT', '/api/settings/vehicles', { body: plk().settings.vehicles.slice(1) });
    expect(res.status).toBe(400);
    expect(plk().settings.vehicles).toHaveLength(3);
  });

  it('T-VEH-02 writes the entry and its money rows together, and the expenses rise at once', async () => {
    const outbox = plk().outbox.length;
    const res = await addEntry(ENTRY_TODAY);
    expect(res.status).toBe(200);
    const log = (res.body as { log: VehicleLog }).log;
    expect(log).toMatchObject({
      log_date: TODAY,
      vehicle: { vehicle_no: 'KL10AB1234', label: 'Swift' },
      // The driver is the staff row of the in-charge; the fuel type is copied from the vehicle.
      driver: { id: 3, name: 'Ravi' },
      fuel: 'petrol',
      start_km: 45280,
      end_km: 45330,
      km: 50,
      fuel_entry: { amount_paise: 100000, litres_milli: 10000, method: 'cash', station: null },
      other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' }],
      total_paise: 115000,
      created_by_name: 'Ravi',
      voided_at: null,
    });

    const money = linkedTo('vehicle_log', log.id);
    expect(money).toHaveLength(2);
    const petrol = money.find((t) => t.category.system_key === 'petrol')!;
    const other = money.find((t) => t.category.system_key === 'vehicle')!;
    expect(petrol).toMatchObject({
      type: 'expense',
      amount_paise: 100000,
      txn_date: TODAY,
      method: 'cash',
      vehicle_no: 'KL10AB1234',
      litres_milli: 10000,
      odometer_km: 45330,
      created_by_name: 'Ravi',
      voided_at: null,
    });
    expect(other).toMatchObject({
      type: 'expense',
      category: { name: 'Vehicle maintenance' },
      amount_paise: 15000,
      txn_date: TODAY,
      note: 'Air and wash',
      created_by_name: 'Ravi',
    });

    expect(lastActivity()).toMatchObject({
      action: 'vehicle_log.create',
      actor_name: 'Ravi',
      actor_role: 'vehicle_incharge',
      entity: 'vehicle_logs',
      entity_id: log.id,
    });
    // 4,200 + 1,000 + 150.
    expect((await month()).expenses_paise).toBe(535000);
    // No message is sent.
    expect(plk().outbox).toHaveLength(outbox);

    // The entry heads the in-charge's list, and the vehicle's last end km is the new one.
    expect((await logs(DECEMBER, RAVI)).items[0].id).toBe(log.id);
    const vehicles = (await call('GET', '/api/vehicle-log/vehicles', { as: RAVI })).body as {
      items: { vehicle_no: string; last_end_km: number; last_date: string }[];
    };
    expect(vehicles.items[0]).toMatchObject({ vehicle_no: 'KL10AB1234', last_end_km: 45330, last_date: TODAY });
  });

  it('an entry with no fuel and no expense writes no money row', async () => {
    const before = plk().transactions.length;
    const res = await addEntry({ log_date: TODAY, vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45280 });
    expect(res.status).toBe(200);
    expect((res.body as { log: VehicleLog }).log).toMatchObject({ km: 0, fuel_entry: null, other_expenses: [], total_paise: 0 });
    expect(plk().transactions).toHaveLength(before);
    expect((await month()).expenses_paise).toBe(420000);
  });

  it('T-VEH-03 refuses what the request schema and the vehicle look-up refuse, with no row', async () => {
    const before = rows();
    const expense = { amount_paise: 15000, note: 'Air and wash', method: 'cash' };
    const base = { log_date: TODAY, vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45330 };
    const bad: [string, unknown, string][] = [
      ['a vehicle that is switched off', { ...base, vehicle_no: 'KL10EF9012' }, 'vehicle_no'],
      ['an unknown number', { ...base, vehicle_no: 'KL10ZZ0000' }, 'vehicle_no'],
      ['an end km below the start km', { ...base, end_km: 45279 }, 'end_km'],
      ['fuel with no litres', { ...base, fuel: { amount_paise: 100000, method: 'cash' } }, 'fuel.litres_milli'],
      ['an expense with no note', { ...base, other_expenses: [{ amount_paise: 15000, method: 'cash' }] }, 'other_expenses.0.note'],
      ['11 expenses', { ...base, other_expenses: Array(11).fill(expense) }, 'other_expenses'],
    ];
    for (const [what, body, field] of bad) {
      const res = await addEntry(body);
      expect(res.status, what).toBe(400);
      expect(code(res)).toBe('VALIDATION');
      expect((res.body as ErrorBody).error.fields, what).toHaveProperty(field);
    }
    expect(rows()).toBe(before);
  });

  it('the two allowed days are the forms\' rule: the mock answers them only through "fail next"', async () => {
    const before = rows();
    controls.set({ failNext: { on: 'save', code: 'VALIDATION' } });
    const res = await addEntry({ ...ENTRY_TODAY, log_date: '2026-12-21' });
    expect(res.status).toBe(400);
    expect(code(res)).toBe('VALIDATION');
    expect(rows()).toBe(before);
  });

  it('T-VEH-04 takes one entry for a vehicle and day, until the first is cancelled', async () => {
    const before = rows();
    const first = { log_date: YESTERDAY, vehicle_no: 'KL10AB1234', start_km: 45240, end_km: 45290 };
    const mine = await addEntry(first);
    expect(mine.status).toBe(409);
    expect(code(mine)).toBe('VEHICLE_LOG_EXISTS');
    // Whoever entered the first: L08 is Suresh's.
    const theirs = await addEntry({ log_date: YESTERDAY, vehicle_no: 'KL10CD5678', start_km: 82000, end_km: 82050 });
    expect(theirs.status).toBe(409);
    expect(code(theirs)).toBe('VEHICLE_LOG_EXISTS');
    expect(rows()).toBe(before);

    expect((await call('POST', '/api/vehicle-log/7/void', { body: { reason: 'Wrong end km' } })).status).toBe(200);
    const again = await addEntry(first);
    expect(again.status).toBe(200);
    expect((again.body as { log: VehicleLog }).log).toMatchObject({ log_date: YESTERDAY, start_km: 45240, end_km: 45290 });
  });

  it('T-VEH-05 asks when the start km is not the last end km, and saves on the repeat', async () => {
    const before = rows();
    const body = { log_date: TODAY, vehicle_no: 'KL10AB1234', start_km: 45300, end_km: 45340 };
    const ask = await addEntry(body);
    expect(ask.status).toBe(409);
    expect(code(ask)).toBe('CONFIRM_REQUIRED');
    expect((ask.body as ErrorBody).error.confirm).toMatchObject([
      { code: 'START_KM_MISMATCH', data: { last_end_km: 45280, last_date: YESTERDAY } },
    ]);
    expect(rows()).toBe(before);

    const saved = await addEntry({ ...body, confirm: ['START_KM_MISMATCH'] });
    expect(saved.status).toBe(200);
    expect((saved.body as { log: VehicleLog }).log.start_km).toBe(45300);

    // A vehicle with no earlier entry is not asked.
    await call('PUT', '/api/settings/vehicles', {
      body: [...plk().settings.vehicles, { vehicle_no: 'KL10GH3456', label: 'Tempo', fuel: 'diesel', active: true }],
    });
    const firstEver = await addEntry({ log_date: TODAY, vehicle_no: 'KL10GH3456', start_km: 12000, end_km: 12030 });
    expect(firstEver.status).toBe(200);
    expect((firstEver.body as { log: VehicleLog }).log.fuel).toBe('diesel');
  });

  it('the last end km is that of the entry before the date, not of a later one', async () => {
    // L07 (yesterday) is cancelled: an entry for yesterday is measured against L06, 45,240.
    await call('POST', '/api/vehicle-log/7/void', { body: { reason: 'Wrong end km' } });
    const ask = await addEntry({ log_date: YESTERDAY, vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45300 });
    expect((ask.body as ErrorBody).error.confirm).toMatchObject([
      { code: 'START_KM_MISMATCH', data: { last_end_km: 45240, last_date: '2026-12-18' } },
    ]);
  });

  it('T-VEH-06 cancels an entry with its money rows, and the expenses fall', async () => {
    const short = await call('POST', '/api/vehicle-log/1/void', { body: { reason: 'abc' } });
    expect(short.status).toBe(400);
    expect(plk().vehicleLogs.find((l) => l.id === 1)!.voided_at).toBeNull();

    const res = await call('POST', '/api/vehicle-log/1/void', { body: { reason: 'Wrong vehicle' } });
    expect(res.status).toBe(200);
    expect((res.body as { log: VehicleLog }).log).toMatchObject({
      id: 1,
      voided_by_name: 'Priya',
      void_reason: 'Wrong vehicle',
      // The row stays as it was.
      fuel_entry: { amount_paise: 100000 },
      total_paise: 100000,
    });
    const [petrol] = linkedTo('vehicle_log', 1);
    expect(petrol).toMatchObject({ voided_by_name: 'Priya', void_reason: 'Wrong vehicle' });
    expect(petrol.voided_at).toBe((res.body as { log: VehicleLog }).log.voided_at);
    expect(lastActivity()).toMatchObject({ action: 'vehicle_log.void', entity_id: 1, actor_name: 'Priya' });
    // From 4,200 to 3,200.
    expect((await month()).expenses_paise).toBe(320000);
    expect((await logs()).totals).toMatchObject({ entries: 6, km: 260, fuel_paise: 285000, total_paise: 320000 });

    // A second cancellation changes nothing. ALREADY_VOIDED is the server's answer ("fail next" here).
    const again = await call('POST', '/api/vehicle-log/1/void', { as: OWNER, body: { reason: 'Second reason' } });
    expect((again.body as { log: VehicleLog }).log).toMatchObject({ voided_by_name: 'Priya', void_reason: 'Wrong vehicle' });
    expect((await call('POST', '/api/vehicle-log/999/void', { body: { reason: 'Wrong vehicle' } })).status).toBe(404);
  });

  it('T-VEH-07 gives staff every entry with totals, by vehicle and by driver', async () => {
    const all = await logs();
    // Newest first, without L03.
    expect(all.items.map((l) => l.id)).toEqual([8, 7, 6, 5, 4, 2, 1]);
    const whole = {
      entries: 7,
      km: 300,
      fuel_paise: 385000,
      litres_milli: 40500,
      other_paise: 35000,
      total_paise: 420000,
      cost_per_km_paise: 1400,
    };
    const swift = {
      entries: 6,
      km: 240,
      fuel_paise: 205000,
      litres_milli: 20500,
      other_paise: 35000,
      total_paise: 240000,
      cost_per_km_paise: 1000,
    };
    const bolero = {
      entries: 1,
      km: 60,
      fuel_paise: 180000,
      litres_milli: 20000,
      other_paise: 0,
      total_paise: 180000,
      cost_per_km_paise: 3000,
    };
    expect(all.totals).toEqual(whole);
    expect(all.by_vehicle).toEqual([
      { vehicle: { vehicle_no: 'KL10AB1234', label: 'Swift' }, ...swift },
      { vehicle: { vehicle_no: 'KL10CD5678', label: 'Bolero' }, ...bolero },
    ]);
    expect(all.by_driver).toEqual([
      { driver: { id: 3, name: 'Ravi' }, ...swift },
      { driver: { id: 2, name: 'Suresh' }, ...bolero },
    ]);

    // With the cancelled entry shown, the totals are the same.
    const withCancelled = await logs({ ...DECEMBER, voided: 'all' });
    expect(withCancelled.items.map((l) => l.id)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    expect(withCancelled.items.find((l) => l.id === 3)!.void_reason).toBe('Entered twice');
    expect(withCancelled.totals).toEqual(whole);
    expect((await logs({ ...DECEMBER, voided: 'yes' })).items.map((l) => l.id)).toEqual([3]);

    const oneVehicle = await logs({ ...DECEMBER, vehicle_no: 'kl10 cd5678' });
    expect(oneVehicle.items.map((l) => l.id)).toEqual([8]);
    expect(oneVehicle.totals).toEqual(bolero);
    expect((await logs({ ...DECEMBER, driver_staff_id: '3' })).totals).toEqual(swift);
    // The totals are for the filter, not for the page.
    const page = await call('GET', '/api/vehicle-log', { query: { ...DECEMBER, limit: '2' } });
    expect(page.body).toMatchObject({ next_cursor: '2', totals: whole });
    expect((page.body as LogList).items.map((l) => l.id)).toEqual([8, 7]);
    expect((await logs({ from: '2026-12-18', to: '2026-12-18' })).items.map((l) => l.id)).toEqual([6]);

    // The owner reads the same; the picker lists the two active vehicles only.
    expect((await logs(DECEMBER, OWNER)).totals).toEqual(whole);
    const vehicles = (await call('GET', '/api/vehicle-log/vehicles')).body as { items: { vehicle_no: string }[] };
    expect(vehicles.items.map((v) => v.vehicle_no)).toEqual(['KL10AB1234', 'KL10CD5678']);
  });

  it('T-VEH-08 counts the entries in the dashboard, the petrol report and the income statement, with no new shape', async () => {
    const dash = (await call('GET', '/api/dashboard', { query: { month: '2026-12' } })).body as {
      month: { expenses_paise: number };
      expense_breakdown: { category: string; amount_paise: number }[];
    };
    expect(dash.month.expenses_paise).toBe(420000);
    expect(dash.expense_breakdown).toEqual([
      { category: 'Petrol', amount_paise: 385000 },
      { category: 'Vehicle maintenance', amount_paise: 35000 },
    ]);

    const petrol = (await call('GET', '/api/reports/petrol', { query: DECEMBER })).body as {
      rows: Record<string, unknown>[];
    };
    expect(petrol.rows).toContainEqual({
      vehicle_no: 'KL10AB1234',
      entries: 2,
      litres: 20.5,
      amount_paise: 205000,
      // 45,040 to 45,160.
      distance_km: 120,
      cost_per_km_paise: 1708,
    });
    expect(petrol.rows.find((r) => r.vehicle_no === 'KL10CD5678')).toMatchObject({ entries: 1, amount_paise: 180000 });

    const statement = (await call('GET', '/api/reports/income-statement', { query: DECEMBER })).body as {
      rows: Record<string, unknown>[];
    };
    expect(statement.rows.find((r) => r.month === '2026-12')).toMatchObject({
      expenses_paise: 420000,
      other_income_paise: 280000,
    });
  });
});

describe('linked money rows (BR-VEH-07, BR-JOB-06, BR-TXN-07)', () => {
  it('T-TXN-09 refuses to edit or cancel a linked row from the Money endpoints', async () => {
    const [petrolOfL01] = linkedTo('vehicle_log', 1);
    const [maintenanceOfL06] = linkedTo('vehicle_log', 6);
    const [paymentOfJ02] = linkedTo('job', 2);
    const added = await call('POST', '/api/transactions', {
      body: { type: 'expense', category_id: 4, amount_paise: 400000, txn_date: TODAY, method: 'bank', note: 'Rent' },
    });
    const ordinary = (added.body as { transaction: Transaction }).transaction;
    expect(ordinary.link).toBeNull();

    const before = rows();
    for (const row of [petrolOfL01, maintenanceOfL06, paymentOfJ02]) {
      const edit = await call('PATCH', `/api/transactions/${row.id}`, { body: { amount_paise: 1 } });
      expect(edit.status).toBe(422);
      expect(code(edit)).toBe('LINKED_ENTRY');
      const cancel = await call('POST', `/api/transactions/${row.id}/void`, { body: { reason: 'Entered twice' } });
      expect(cancel.status).toBe(422);
      expect(code(cancel)).toBe('LINKED_ENTRY');
    }
    expect(rows()).toBe(before);

    // In the list each row carries its link; linked rows are listed and counted like any other.
    const list = (await call('GET', '/api/transactions', { query: DECEMBER })).body as {
      items: Transaction[];
      totals: { expense_paise: number; income_paise: number; count: number };
    };
    const linkOf = (id: number) => list.items.find((t) => t.id === id)!.link;
    expect(linkOf(petrolOfL01.id)).toEqual({ kind: 'vehicle_log', id: 1 });
    expect(linkOf(maintenanceOfL06.id)).toEqual({ kind: 'vehicle_log', id: 6 });
    expect(linkOf(paymentOfJ02.id)).toEqual({ kind: 'job', id: 2 });
    expect(linkOf(ordinary.id)).toBeNull();
    expect(list.totals).toEqual({ expense_paise: 820000, income_paise: 280000, count: 10 });

    // The ordinary expense is still edited and cancelled here.
    expect((await call('PATCH', `/api/transactions/${ordinary.id}`, { body: { amount_paise: 410000 } })).status).toBe(200);
    expect((await call('POST', `/api/transactions/${ordinary.id}/void`, { body: { reason: 'Entered twice' } })).status).toBe(200);
  });

  it('T-TXN-10 protects the two new system categories; an ordinary Vehicle maintenance expense is still saved', async () => {
    const maintenance = plk().categories.find((c) => c.system_key === 'vehicle')!;
    const paperwork = plk().categories.find((c) => c.system_key === 'paperwork')!;
    const rename = await call('PATCH', `/api/expense-categories/${maintenance.id}`, { body: { name: 'Repairs' } });
    expect(rename.status).toBe(403);
    const off = await call('PATCH', `/api/expense-categories/${paperwork.id}`, { body: { active: false } });
    expect(off.status).toBe(403);
    expect(plk().categories.find((c) => c.id === maintenance.id)!.name).toBe('Vehicle maintenance');
    expect(plk().categories.find((c) => c.id === paperwork.id)!.active).toBe(true);

    const saved = await call('POST', '/api/transactions', {
      body: { type: 'expense', category_id: maintenance.id, amount_paise: 240000, txn_date: TODAY, method: 'cash', note: 'Brake pads' },
    });
    expect(saved.status).toBe(200);
    expect((saved.body as { transaction: Transaction }).transaction.link).toBeNull();

    // CATEGORY_NOT_ALLOWED for the Paperwork category is the server's rule (BR-TXN-03).
    controls.set({ failNext: { on: 'save', code: 'CATEGORY_NOT_ALLOWED' } });
    const refused = await call('POST', '/api/transactions', {
      body: { type: 'income', category_id: paperwork.id, amount_paise: 50000, txn_date: TODAY, method: 'cash' },
    });
    expect(refused.status).toBe(422);
    expect(code(refused)).toBe('CATEGORY_NOT_ALLOWED');
  });
});

describe('paperwork jobs (BR-JOB-01 to 08)', () => {
  it('T-JOB-01 saves the kinds, and refuses a code used twice and a fee below 0', async () => {
    const six = plk().settings.paperwork_kinds;
    const saved = await call('PUT', '/api/settings/paperwork_kinds', {
      body: [...six, { code: 'NOC', label: 'NOC', fee_paise: 70000, active: true }],
    });
    expect(saved.status).toBe(200);
    expect(plk().settings.paperwork_kinds).toHaveLength(7);
    expect(lastActivity()).toMatchObject({ action: 'settings.update' });

    expect((await call('PUT', '/api/settings/paperwork_kinds', { body: [...six, six[1]] })).status).toBe(400);
    expect(
      (await call('PUT', '/api/settings/paperwork_kinds', { body: [{ ...six[0], fee_paise: -1 }, ...six.slice(1)] })).status,
    ).toBe(400);
    expect(plk().settings.paperwork_kinds).toHaveLength(7);
    expect((await call('PUT', '/api/settings/paperwork_kinds', { as: ARUN, body: six })).status).toBe(403);
  });

  it('T-JOB-02 adds a job at the kind\'s fee, and one with a first payment', async () => {
    const outbox = plk().outbox.length;
    const plain = await call('POST', '/api/jobs', {
      body: { customer_name: 'Kiran Raj', phone: '09847 000 107', kind: 'RC' },
    });
    expect(plain.status).toBe(200);
    expect((plain.body as { job: Job; payments: Transaction[] }).job).toMatchObject({
      status: 'received',
      phone: '9847000107',
      vehicle_no: null,
      agreed_fee_paise: 100000,
      paid_paise: 0,
      balance_paise: 100000,
      received_on: TODAY,
      created_by_name: 'Priya',
    });
    expect((plain.body as { payments: Transaction[] }).payments).toEqual([]);
    expect(lastActivity()).toMatchObject({ action: 'job.create', entity: 'paperwork_jobs' });

    const paid = await call('POST', '/api/jobs', {
      body: {
        customer_name: 'Latha S',
        phone: '9847000108',
        kind: 'RC',
        vehicle_no: 'kl10 ff 6666',
        agreed_fee_paise: 120000,
        received_on: YESTERDAY,
        payment: { amount_paise: 50000, method: 'cash' },
      },
    });
    expect(paid.status).toBe(200);
    const made = paid.body as { job: Job; payments: Transaction[] };
    expect(made.job).toMatchObject({ vehicle_no: 'KL10FF6666', agreed_fee_paise: 120000, paid_paise: 50000, balance_paise: 70000 });
    // One income row in the Paperwork category, carrying the job, dated received_on.
    expect(made.payments).toHaveLength(1);
    expect(made.payments[0]).toMatchObject({
      type: 'income',
      category: { name: 'Paperwork', system_key: 'paperwork' },
      amount_paise: 50000,
      method: 'cash',
      txn_date: YESTERDAY,
      link: { kind: 'job', id: made.job.id },
    });
    expect((await month()).other_income_paise).toBe(330000);

    const before = rows();
    const kinds = plk().settings.paperwork_kinds;
    await call('PUT', '/api/settings/paperwork_kinds', {
      body: kinds.map((k) => (k.code === 'BRAKE' ? { ...k, active: false } : k)),
    });
    const afterSwitch = rows();
    expect(afterSwitch).not.toBe(before);
    const base = { customer_name: 'Mini K', phone: '9847000109', kind: 'RC' };
    const bad: [string, unknown][] = [
      ['an unknown kind', { ...base, kind: 'XYZ' }],
      ['a kind that is switched off', { ...base, kind: 'BRAKE' }],
      ['a 9-digit phone', { ...base, phone: '984700010' }],
      ['a name of one letter', { ...base, customer_name: 'M' }],
    ];
    for (const [what, body] of bad) {
      const res = await call('POST', '/api/jobs', { body });
      expect(res.status, what).toBe(400);
      expect(code(res)).toBe('VALIDATION');
    }
    expect(rows()).toBe(afterSwitch);
    // BR-JOB-07: no job endpoint queues a message.
    expect(plk().outbox).toHaveLength(outbox);
  });

  it('T-JOB-03 takes a payment: paid and balance are added up, and other income rises', async () => {
    const res = await call('POST', '/api/jobs/2/payments', { body: { amount_paise: 50000, method: 'upi', note: 'Balance' } });
    expect(res.status).toBe(200);
    const body = res.body as { job: Job; payment: Transaction };
    expect(body.job).toMatchObject({ id: 2, paid_paise: 100000, balance_paise: 0, status: 'submitted' });
    expect(body.payment).toMatchObject({
      type: 'income',
      amount_paise: 50000,
      method: 'upi',
      note: 'Balance',
      // Today when not sent.
      txn_date: TODAY,
      link: { kind: 'job', id: 2 },
    });
    expect(lastActivity()).toMatchObject({ action: 'job.payment', entity_id: body.payment.id });
    expect((await month()).other_income_paise).toBe(330000);
    expect((await call('POST', '/api/jobs/999/payments', { body: { amount_paise: 100, method: 'cash' } })).status).toBe(404);
    expect((await call('POST', '/api/jobs/2/payments', { body: { amount_paise: 0, method: 'cash' } })).status).toBe(400);
  });

  it('T-JOB-04 changes a job, with the old and new values in the activity', async () => {
    const res = await call('PATCH', '/api/jobs/2', { body: { agreed_fee_paise: 120000, phone: '98470 00199' } });
    expect(res.status).toBe(200);
    expect((res.body as { job: Job }).job).toMatchObject({
      agreed_fee_paise: 120000,
      phone: '9847000199',
      paid_paise: 50000,
      balance_paise: 70000,
      status: 'submitted',
    });
    expect((res.body as { job: Job }).job.updated_at).not.toBeNull();
    expect(lastActivity()).toMatchObject({
      action: 'job.update',
      before: { agreed_fee_paise: 100000, phone: '9847000102' },
      after: { agreed_fee_paise: 120000, phone: '9847000199' },
    });
    const cleared = await call('PATCH', '/api/jobs/2', { body: { vehicle_no: null, note: 'Papers in the blue file', kind: 'HP' } });
    expect((cleared.body as { job: Job }).job).toMatchObject({ vehicle_no: null, note: 'Papers in the blue file', kind: 'HP' });
    expect((await call('PATCH', '/api/jobs/2', { body: { kind: 'XYZ' } })).status).toBe(400);
    expect((await call('PATCH', '/api/jobs/999', { body: { note: 'x' } })).status).toBe(404);
  });

  it('T-JOB-05 moves the status, and a cancellation needs its reason and leaves the payments', async () => {
    const twoSteps = await call('PATCH', '/api/jobs/1', { body: { status: 'finished' } });
    expect((twoSteps.body as { job: Job }).job.status).toBe('finished');
    expect(lastActivity()).toMatchObject({ action: 'job.status', before: { status: 'received' }, after: { status: 'finished' } });

    const noReason = await call('PATCH', '/api/jobs/2', { body: { status: 'cancelled' } });
    expect(noReason.status).toBe(400);
    expect((noReason.body as ErrorBody).error.fields).toHaveProperty('cancel_reason');

    const cancelled = await call('PATCH', '/api/jobs/2', {
      body: { status: 'cancelled', cancel_reason: 'Customer took the papers back' },
    });
    expect((cancelled.body as { job: Job }).job).toMatchObject({
      status: 'cancelled',
      cancel_reason: 'Customer took the papers back',
      // Its payment of 500 is still there; the balance of a cancelled job is 0.
      paid_paise: 50000,
      balance_paise: 0,
    });
    expect(linkedTo('job', 2)[0].voided_at).toBeNull();
    expect((await month()).other_income_paise).toBe(280000);

    const delivered = await call('PATCH', '/api/jobs/3', { body: { status: 'delivered' } });
    expect((delivered.body as { job: Job }).job.status).toBe('delivered');
  });

  it('T-JOB-06 cancels a payment through its job', async () => {
    const [payment] = linkedTo('job', 2);
    const res = await call('POST', `/api/jobs/2/payments/${payment.id}/void`, { body: { reason: 'Money given back' } });
    expect(res.status).toBe(200);
    const body = res.body as { job: Job; payment: Transaction };
    expect(body.payment).toMatchObject({ id: payment.id, voided_by_name: 'Priya', void_reason: 'Money given back' });
    expect(body.job).toMatchObject({ paid_paise: 0, balance_paise: 100000 });
    expect(lastActivity()).toMatchObject({ action: 'job.payment_void', entity_id: payment.id });
    expect((await month()).other_income_paise).toBe(230000);

    // A payment of another job is not found through this one.
    const [ofJ03] = linkedTo('job', 3);
    const wrongJob = await call('POST', `/api/jobs/2/payments/${ofJ03.id}/void`, { body: { reason: 'Money given back' } });
    expect(wrongJob.status).toBe(404);
    expect(plk().transactions.find((t) => t.id === ofJ03.id)!.voided_at).toBeNull();
    // Nor is a row of a vehicle log entry.
    const [ofL01] = linkedTo('vehicle_log', 1);
    expect((await call('POST', `/api/jobs/2/payments/${ofL01.id}/void`, { body: { reason: 'Money given back' } })).status).toBe(404);

    // Allowed in every status of the job: J05 is cancelled.
    const [ofJ05] = linkedTo('job', 5);
    const onCancelled = await call('POST', `/api/jobs/5/payments/${ofJ05.id}/void`, { body: { reason: 'Money given back' } });
    expect(onCancelled.status).toBe(200);
    expect((onCancelled.body as { job: Job }).job).toMatchObject({ status: 'cancelled', paid_paise: 0, balance_paise: 0 });
    expect((await call('POST', `/api/jobs/5/payments/${ofJ05.id}/void`, { body: { reason: 'abc' } })).status).toBe(400);
  });

  it('the rules of the job are the forms\' and the server\'s: here they come through "fail next"', async () => {
    const cases: [string, number, () => Promise<{ status: number; body?: unknown }>][] = [
      ['AMOUNT_EXCEEDS_BALANCE', 422, () => call('POST', '/api/jobs/2/payments', { body: { amount_paise: 60000, method: 'cash' } })],
      ['WRONG_STATUS', 409, () => call('PATCH', '/api/jobs/5', { body: { note: 'A new note' } })],
      ['FEE_BELOW_PAID', 422, () => call('PATCH', '/api/jobs/2', { body: { agreed_fee_paise: 40000 } })],
      ['ALREADY_VOIDED', 409, () => call('POST', '/api/vehicle-log/3/void', { body: { reason: 'Entered twice' } })],
    ];
    for (const [errorCode, status, request] of cases) {
      const before = rows();
      controls.set({ failNext: { on: 'save', code: errorCode as 'WRONG_STATUS' } });
      const res = await request();
      expect(res.status, errorCode).toBe(status);
      expect(code(res)).toBe(errorCode);
      expect(rows()).toBe(before);
    }
  });

  it('T-JOB-07 lists and filters the jobs, with totals for the filter', async () => {
    const all = await jobs();
    // Newest received_on first.
    expect(all.items.map((j) => j.id)).toEqual([1, 5, 6, 2, 3, 4]);
    expect(all.totals).toEqual({ count: 6, agreed_paise: 480000, paid_paise: 280000, balance_paise: 220000 });

    const ids = async (query: Record<string, string>) => (await jobs(query)).items.map((j) => j.id).sort();
    expect(await ids({ status: 'delivered' })).toEqual([4, 6]);
    expect(await ids({ kind: 'HP' })).toEqual([3]);
    expect(await ids({ q: '9847000103' })).toEqual([3]);
    expect(await ids({ q: 'kl10bb' })).toEqual([2]);
    expect(await ids({ q: 'jaya' })).toEqual([6]);
    expect(await ids({ from: YESTERDAY, to: YESTERDAY })).toEqual([1]);
    expect(await ids({ q: 'nobody' })).toEqual([]);
    // Agreed and balance leave out the cancelled job; paid counts it.
    expect((await jobs({ status: 'cancelled' })).totals).toEqual({ count: 1, agreed_paise: 0, paid_paise: 20000, balance_paise: 0 });
    const page = await call('GET', '/api/jobs', { query: { limit: '2' } });
    expect(page.body).toMatchObject({ next_cursor: '2', totals: { count: 6, agreed_paise: 480000 } });

    // J06: two payments, one of them cancelled.
    const six = await job(6);
    expect(six.job).toMatchObject({ paid_paise: 30000, balance_paise: 20000, status: 'delivered' });
    expect(six.payments).toHaveLength(2);
    expect(six.payments.every((t) => t.link?.kind === 'job' && t.link.id === 6)).toBe(true);
    expect(six.payments.filter((t) => t.voided_at !== null)).toHaveLength(1);
    expect((await call('GET', '/api/jobs/999')).status).toBe(404);
  });

  it('T-JOB-08 counts the payments as other income everywhere, with no new shape', async () => {
    expect((await month()).other_income_paise).toBe(280000);
    const overview = (await call('GET', '/api/admin/overview', { as: OWNER, query: { month: '2026-12' } })).body as {
      branches: { branch: { slug: string }; month: { other_income_paise: number; expenses_paise: number } }[];
      combined: { month: { other_income_paise: number; expenses_paise: number } };
    };
    const byBranch = Object.fromEntries(overview.branches.map((b) => [b.branch.slug, b.month]));
    expect(byBranch.pulikkal).toMatchObject({ other_income_paise: 280000, expenses_paise: 420000 });
    expect(byBranch.branch2).toMatchObject({ other_income_paise: 0, expenses_paise: 0 });
    expect(overview.combined.month).toMatchObject({ other_income_paise: 280000, expenses_paise: 420000 });
  });
});

describe('T-MOCK-05 (docs/13 section 15)', () => {
  it('refuses the in-charge everywhere else, keeps the three answers, and moves the expenses', async () => {
    // 403 FORBIDDEN four times.
    for (const path of ['/api/students', '/api/settings', '/api/alerts', '/api/jobs']) {
      const res = await call('GET', path, { as: RAVI });
      expect(res.status, path).toBe(403);
      expect(code(res)).toBe('FORBIDDEN');
    }

    // Only Ravi's entries, with by_vehicle and by_driver null.
    const own = await logs({}, RAVI);
    expect(own.items.length).toBeGreaterThan(0);
    expect(own.items.every((l) => l.driver.name === 'Ravi')).toBe(true);
    expect(own.by_vehicle).toBeNull();
    expect(own.by_driver).toBeNull();

    const yesterday = await addEntry({ log_date: YESTERDAY, vehicle_no: 'KL10AB1234', start_km: 45240, end_km: 45280 });
    expect(yesterday.status).toBe(409);
    expect(code(yesterday)).toBe('VEHICLE_LOG_EXISTS');

    const body = {
      log_date: TODAY,
      vehicle_no: 'KL10AB1234',
      start_km: 45300,
      end_km: 45340,
      fuel: { amount_paise: 100000, litres_milli: 10000, method: 'cash' },
    };
    const ask = await addEntry(body);
    expect(ask.status).toBe(409);
    expect(code(ask)).toBe('CONFIRM_REQUIRED');
    expect((ask.body as ErrorBody).error.confirm![0].code).toBe('START_KM_MISMATCH');

    const saved = await addEntry({ ...body, confirm: ['START_KM_MISMATCH'] });
    expect(saved.status).toBe(200);
    const entry = (saved.body as { log: VehicleLog }).log;
    expect((await month()).expenses_paise).toBe(520000);

    // 422 LINKED_ENTRY four times.
    const [petrolOfEntry] = linkedTo('vehicle_log', entry.id);
    const [paymentOfJ02] = linkedTo('job', 2);
    for (const row of [petrolOfEntry, paymentOfJ02]) {
      const edit = await call('PATCH', `/api/transactions/${row.id}`, { body: { amount_paise: 1 } });
      expect(edit.status).toBe(422);
      expect(code(edit)).toBe('LINKED_ENTRY');
      const cancel = await call('POST', `/api/transactions/${row.id}/void`, { body: { reason: 'Entered twice' } });
      expect(cancel.status).toBe(422);
      expect(code(cancel)).toBe('LINKED_ENTRY');
    }

    // The entry and its rows are cancelled and the expenses fall.
    const cancelled = await call('POST', `/api/vehicle-log/${entry.id}/void`, { body: { reason: 'Wrong start km' } });
    expect(cancelled.status).toBe(200);
    expect((cancelled.body as { log: VehicleLog }).log.voided_at).not.toBeNull();
    expect(linkedTo('vehicle_log', entry.id).every((t) => t.voided_at !== null)).toBe(true);
    expect((await month()).expenses_paise).toBe(420000);
  });
});
