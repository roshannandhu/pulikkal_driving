import { REPORT_KINDS, type EpRep01Response } from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock report route EP-REP-01 (F12-S05)', () => {
  it('answers T-MOCK-01 for all fifteen report kinds across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });
      controls.reset();

      for (const kind of REPORT_KINDS) {
        const res = await handle({
          method: 'GET',
          path: `/api/reports/${kind}`,
          query: kind === 'dues' ? {} : { from: '2026-12-01', to: '2026-12-31' },
          headers: STAFF_HEADERS,
        });
        expect(res.status, `${dataset}:${kind}`).toBe(200);
        expect((res.body as EpRep01Response).kind).toBe(kind);
      }
    }
  });

  it('matches collections totals, dues students with EP-PAY-06, and rejects unknown kind or inverted range', async () => {
    const col = await handle({
      method: 'GET',
      path: '/api/reports/collections',
      query: { from: '2026-12-01', to: '2026-12-31' },
      headers: STAFF_HEADERS,
    });
    const colBody = col.body as EpRep01Response;
    const sum = colBody.rows.reduce((acc, r) => acc + Number(r.amount_paise ?? 0), 0);
    expect(Number(colBody.totals?.amount_paise ?? 0)).toBe(sum);

    const duesRep = await handle({
      method: 'GET',
      path: '/api/reports/dues',
      query: {},
      headers: STAFF_HEADERS,
    });
    const duesApi = await handle({
      method: 'GET',
      path: '/api/dues',
      query: {},
      headers: STAFF_HEADERS,
    });
    expect((duesRep.body as EpRep01Response).rows.length).toBe(
      (duesApi.body as { items: unknown[] }).items.length,
    );

    const unknown = await handle({
      method: 'GET',
      path: '/api/reports/not-a-report',
      query: { from: '2026-12-01', to: '2026-12-31' },
      headers: STAFF_HEADERS,
    });
    expect(unknown.status).toBe(404);

    const inverted = await handle({
      method: 'GET',
      path: '/api/reports/expenses',
      query: { from: '2026-12-20', to: '2026-12-10' },
      headers: STAFF_HEADERS,
    });
    expect(inverted.status).toBe(400);
  });
});
