import type { EpAdm10Response, Sender } from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const OWNER = { Authorization: 'Bearer mock.owner@test' };
let nowMs = Date.parse('2026-12-20T04:30:00Z');

beforeEach(() => {
  nowMs = Date.parse('2026-12-20T04:30:00Z');
  setStoreClock(() => new Date(nowMs));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('wa-admin mock routes (F10-S04)', () => {
  it('T-MOCK-01: validates EP-ADM-10 to EP-ADM-17 across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });

      const list = await handle({
        method: 'GET',
        path: '/api/admin/wa/senders',
        query: {},
        headers: OWNER,
      });
      expect(list.status).toBe(200);
      expect((list.body as EpAdm10Response).gateway.online).toBe(true);

      const created = await handle({
        method: 'POST',
        path: '/api/admin/wa/senders',
        query: {},
        headers: OWNER,
        body: { label: 'Desk SIM' },
      });
      expect(created.status).toBe(200);
      const id = (created.body as Sender).id;

      const got = await handle({
        method: 'GET',
        path: `/api/admin/wa/senders/${id}`,
        query: {},
        headers: OWNER,
      });
      expect(got.status).toBe(200);

      const patched = await handle({
        method: 'PATCH',
        path: `/api/admin/wa/senders/${id}`,
        query: {},
        headers: OWNER,
        body: { label: 'Office SIM', per_hour: 40, per_day: 200 },
      });
      expect(patched.status).toBe(200);

      const linked = await handle({
        method: 'POST',
        path: `/api/admin/wa/senders/${id}/link`,
        query: {},
        headers: OWNER,
        body: { method: 'code', phone: '919847012345' },
      });
      expect(linked.status).toBe(200);
      expect((linked.body as Sender).pairing_code).toHaveLength(8);

      const loggedOut = await handle({
        method: 'POST',
        path: `/api/admin/wa/senders/${id}/logout`,
        query: {},
        headers: OWNER,
      });
      expect(loggedOut.status).toBe(200);

      const pausedAll = await handle({
        method: 'POST',
        path: '/api/admin/wa/pause-all',
        query: {},
        headers: OWNER,
        body: { paused: true },
      });
      expect(pausedAll.status).toBe(200);

      const del = await handle({
        method: 'DELETE',
        path: `/api/admin/wa/senders/${id}`,
        query: {},
        headers: OWNER,
      });
      expect(del.status).toBe(204);
    }
  });

  it('connects Test number after 8s and times out Spare number after 10s using the test clock', async () => {
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });

    // Start QR link on Sender 1 (Test number)
    const start1 = await handle({
      method: 'POST',
      path: '/api/admin/wa/senders/1/link',
      query: {},
      headers: OWNER,
      body: { method: 'qr' },
    });
    expect(start1.status).toBe(200);
    expect((start1.body as Sender).status).toBe('pairing');
    expect((start1.body as Sender).qr_payload).toBeTruthy();

    // Advance 9 seconds -> connected
    nowMs += 9000;
    const after9s = await handle({
      method: 'GET',
      path: '/api/admin/wa/senders/1',
      query: {},
      headers: OWNER,
    });
    expect((after9s.body as Sender).status).toBe('connected');

    // Start QR link on Sender 2 (Spare number)
    const start2 = await handle({
      method: 'POST',
      path: '/api/admin/wa/senders/2/link',
      query: {},
      headers: OWNER,
      body: { method: 'qr' },
    });
    expect((start2.body as Sender).status).toBe('pairing');

    // Advance 11 seconds -> unlinked timeout
    nowMs += 11_000;
    const after11s = await handle({
      method: 'GET',
      path: '/api/admin/wa/senders/2',
      query: {},
      headers: OWNER,
    });
    expect((after11s.body as Sender).status).toBe('unlinked');
  });

  it('reflects EP-ADM-03 wa_sender_id in sender branches and handles BR-WA-37 pause-all', async () => {
    const assign = await handle({
      method: 'PATCH',
      path: '/api/admin/branches/2',
      query: {},
      headers: OWNER,
      body: { wa_sender_id: 1 },
    });
    expect(assign.status).toBe(200);

    const sender = await handle({
      method: 'GET',
      path: '/api/admin/wa/senders/1',
      query: {},
      headers: OWNER,
    });
    expect((sender.body as Sender).branches.map((b) => b.slug)).toEqual(['pulikkal', 'branch2']);

    await handle({
      method: 'POST',
      path: '/api/admin/wa/pause-all',
      query: {},
      headers: OWNER,
      body: { paused: true },
    });
    const paused = await handle({
      method: 'GET',
      path: '/api/admin/wa/senders/1',
      query: {},
      headers: OWNER,
    });
    expect((paused.body as Sender).paused).toBe(true);
    expect((paused.body as Sender).paused_reason).toBe('manual');

    await handle({
      method: 'POST',
      path: '/api/admin/wa/pause-all',
      query: {},
      headers: OWNER,
      body: { paused: false },
    });
    const resumed = await handle({
      method: 'GET',
      path: '/api/admin/wa/senders/1',
      query: {},
      headers: OWNER,
    });
    expect((resumed.body as Sender).paused).toBe(false);
  });
});
