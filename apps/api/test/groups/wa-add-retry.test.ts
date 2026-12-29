import { SELF, env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// T-GRP-56 (BR-GRP-13, BR-WA-54): "Add on WhatsApp" can be pressed again for a member whose add job of today
// ended failed, expired or cancelled. Found on the test server: a failed add held the key of the day and the
// screen said "already being added".
describe('Add on WhatsApp after an add that ended (T-GRP-56)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM wa_outbox').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM group_members').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM groups').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM students WHERE id > 16').run();
  });

  afterEach(() => {
    resetTestClock();
  });

  it('queues a new add for a member whose add of today failed, keeps the old row, and still skips one that is pending', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    await env.DB_CENTRAL.prepare(
      `UPDATE wa_senders
          SET status = 'connected', paused = 0, paused_reason = NULL, consecutive_failures = 0,
              autopause_failures = 5, adds_per_day = 20
        WHERE id = 1`,
    ).run();
    await env.DB_CENTRAL.prepare('DELETE FROM wa_send_counts WHERE sender_id = 1').run();

    const batch = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'retry-batch',
      }),
      body: JSON.stringify({
        start_date: '2026-12-01',
        end_date: '2027-04-30',
        male_invite_link: 'https://chat.whatsapp.com/MRETRY26',
        female_invite_link: 'https://chat.whatsapp.com/FRETRY26',
      }),
    });
    expect(batch.status).toBe(200);
    const maleGroupId = ((await batch.json()) as { groups: Array<{ id: number; gender: string }> }).groups.find(
      (g) => g.gender === 'male',
    )!.id;

    // Students 7 and 1 are placed in the Boys group and each has a pending add job.
    const failedRow = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT id, dedupe_key FROM wa_outbox WHERE job = 'add_member' AND student_id = 7",
    ).first<{ id: number; dedupe_key: string }>();
    expect(failedRow).not.toBeNull();
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE wa_outbox SET status = 'failed', last_error = 'bad-request', attempts = 3 WHERE id = ?1",
    )
      .bind(failedRow!.id)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE group_members SET add_queued_at = NULL, add_error = 'failed' WHERE group_id = ?1 AND student_id = 7",
    )
      .bind(maleGroupId)
      .run();

    const res = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/wa-add`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'retry-wa-add',
      }),
      body: JSON.stringify({ student_ids: [7, 1] }),
    });
    const json = (await res.json()) as { queued: number; skipped: Array<{ student: { id: number }; reason: string }> };
    expect(res.status, JSON.stringify(json)).toBe(200);
    expect(json.queued).toBe(1);
    expect(json.skipped.map((s) => `${s.student.id}:${s.reason}`)).toEqual(['1:already_queued']);

    const rows = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT status, dedupe_key FROM wa_outbox WHERE job = 'add_member' AND student_id = 7 ORDER BY id",
    ).all<{ status: string; dedupe_key: string }>();
    expect(rows.results).toHaveLength(2);
    expect(rows.results[0]!.status).toBe('failed');
    expect(rows.results[0]!.dedupe_key).toBe(`${failedRow!.dedupe_key}:retry${failedRow!.id}`);
    expect(rows.results[1]).toEqual({ status: 'pending', dedupe_key: failedRow!.dedupe_key });

    const member = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT add_queued_at, add_error FROM group_members WHERE group_id = ?1 AND student_id = 7',
    )
      .bind(maleGroupId)
      .first<{ add_queued_at: string | null; add_error: string | null }>();
    expect(member?.add_queued_at).not.toBeNull();
    expect(member?.add_error).toBeNull();

    // Pressing again at once: the new job is pending, so the member is skipped as already queued.
    const again = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/wa-add`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'retry-wa-add-2',
      }),
      body: JSON.stringify({ student_ids: [7] }),
    });
    const againJson = (await again.json()) as { queued: number; skipped: Array<{ reason: string }> };
    expect(againJson.queued).toBe(0);
    expect(againJson.skipped.map((s) => s.reason)).toEqual(['already_queued']);
  });
});
