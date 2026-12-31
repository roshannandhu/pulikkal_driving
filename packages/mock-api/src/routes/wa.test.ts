import type { EpWa06Response, Estimate, OutboxItem } from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const STAFF = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
const OWNER = { Authorization: 'Bearer mock.owner@test', 'X-Branch': 'pulikkal' };

beforeEach(() => {
  setStoreClock(() => new Date('2026-12-20T04:30:00Z'));
  setRememberedUserEmail(null);
  controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('wa branch mock routes (F10-S05)', () => {
  it('T-MOCK-01: validates EP-WA-01..04, 06..09, 12, and EP-STU-15 across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });

      const status = await handle({ method: 'GET', path: '/api/wa/status', query: {}, headers: STAFF });
      expect(status.status).toBe(200);

      const templates = await handle({
        method: 'GET',
        path: '/api/wa/templates',
        query: {},
        headers: STAFF,
      });
      expect(templates.status).toBe(200);
      expect((templates.body as { items: unknown[] }).items).toHaveLength(12);

      const saved = await handle({
        method: 'PUT',
        path: '/api/wa/templates/welcome',
        query: {},
        headers: OWNER,
        body: { body: 'Hello {student_name}', enabled: true },
      });
      expect(saved.status).toBe(200);

      const preview = await handle({
        method: 'POST',
        path: '/api/wa/templates/welcome/preview',
        query: {},
        headers: STAFF,
        body: { body: 'Hi {student_name}' },
      });
      expect(preview.status).toBe(200);
      expect((preview.body as { text: string }).text).toBe('Hi Rahul Kumar');

      const outbox = await handle({ method: 'GET', path: '/api/wa/outbox', query: {}, headers: STAFF });
      expect(outbox.status).toBe(200);

      const estimate = await handle({
        method: 'GET',
        path: '/api/wa/estimate',
        query: { count: '30' },
        headers: STAFF,
      });
      if (dataset === 'empty') {
        expect(estimate.status).toBe(422);
      } else {
        expect(estimate.status).toBe(200);
        expect((estimate.body as Estimate).minutes).toBe(10);
      }

      if (dataset !== 'empty') {
        const studentMsgs = await handle({
          method: 'GET',
          path: '/api/students/2/messages',
          query: {},
          headers: STAFF,
        });
        expect(studentMsgs.status).toBe(200);
      }
    }
  });

  it('seeds all 8 outbox statuses in demo with valid manual_link, null for groups, and updates on retry/cancel/mark-sent', async () => {
    const outbox = await handle({ method: 'GET', path: '/api/wa/outbox', query: {}, headers: STAFF });
    const items = (outbox.body as EpWa06Response).items;
    const statuses = new Set(items.map((r) => r.status));
    expect(statuses).toEqual(
      new Set(['pending', 'leased', 'sent', 'sent_manual', 'failed', 'expired', 'cancelled', 'skipped']),
    );

    const phoneRow = items.find((r) => r.target_type === 'phone')!;
    expect(phoneRow.manual_link).toMatch(/^https:\/\/wa\.me\/91/);
    expect(phoneRow.group_name).toBeNull();
    // D-143: the Road Safety message that did not reach was posted in the Boys group, with no student.
    const groupRow = items.find((r) => r.target_type === 'group')!;
    expect(groupRow.manual_link).toBeNull();
    expect(groupRow).toMatchObject({
      template_kind: 'safety_class_reminder',
      status: 'expired',
      student: null,
      group_name: 'Pulikkal Boys Dec 2026',
    });
    expect(groupRow.body.startsWith('എല്ലാവർക്കും നമസ്കാരം,')).toBe(true);

    const failed = items.find((r) => r.status === 'failed')!;
    const retried = await handle({
      method: 'POST',
      path: `/api/wa/outbox/${failed.id}/retry`,
      query: {},
      headers: STAFF,
    });
    expect((retried.body as OutboxItem).status).toBe('pending');

    const pending = items.find((r) => r.status === 'pending')!;
    const cancelled = await handle({
      method: 'POST',
      path: `/api/wa/outbox/${pending.id}/cancel`,
      query: {},
      headers: STAFF,
    });
    expect((cancelled.body as OutboxItem).status).toBe('cancelled');

    const marked = await handle({
      method: 'POST',
      path: `/api/wa/outbox/${failed.id}/mark-sent`,
      query: {},
      headers: STAFF,
    });
    expect((marked.body as OutboxItem).status).toBe('sent_manual');
  });

  it('returns minutes=-1 when sender is paused and appends pending outbox row on EP-PAY-02 for A02', async () => {
    await handle({
      method: 'PATCH',
      path: '/api/admin/wa/senders/1',
      query: {},
      headers: { Authorization: 'Bearer mock.owner@test' },
      body: { paused: true },
    });
    const pausedEst = await handle({
      method: 'GET',
      path: '/api/wa/estimate',
      query: { count: '30' },
      headers: STAFF,
    });
    expect((pausedEst.body as Estimate).minutes).toBe(-1);

    const before = await handle({
      method: 'GET',
      path: '/api/students/2/messages',
      query: {},
      headers: STAFF,
    });
    const beforeCount = (before.body as EpWa06Response).items.length;

    const pay = await handle({
      method: 'POST',
      path: '/api/students/2/payments',
      query: {},
      headers: STAFF,
      body: { amount_paise: 100000, method: 'cash', paid_on: '2026-12-20' },
    });
    expect(pay.status).toBe(200);

    const after = await handle({
      method: 'GET',
      path: '/api/students/2/messages',
      query: {},
      headers: STAFF,
    });
    const afterItems = (after.body as EpWa06Response).items;
    expect(afterItems.length).toBe(beforeCount + 1);
    expect(afterItems[0].status).toBe('pending');
    expect(afterItems[0].template_kind).toBe('payment_received');
  });
});
