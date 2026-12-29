import { SELF, env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// D-129 / BR-WA-64: the daily "Check who joined" step of the scheduler (P5-T29, T-GRP-52).
// IST is UTC+5:30, so 09:00 IST is 03:30Z and 21:00 IST is 15:30Z.

const P = () => env.DB_BRANCH_PULIKKAL;
const B2 = () => env.DB_BRANCH_BRANCH2;

let keyCounter = 0;

async function addGroup(
  db: D1Database,
  id: number,
  g: { status: string; jid?: string | null; link?: string | null; archived?: number },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, wa_group_jid, invite_link, archived, created_at, created_by, created_by_name)
       VALUES (?1, ?2, ?3, 'male', '2026-12-01', '2026-12-31', ?4, ?5, ?6, ?7, '2026-12-01T00:00:00Z', 1, 'Owner')`,
    )
    .bind(id, `grp-auto-${id}`, `Auto check group ${id}`, g.status, g.jid ?? null, g.link ?? null, g.archived ?? 0)
    .run();
}

async function setAutoCheck(branch: 'pulikkal' | 'branch2', on: boolean): Promise<void> {
  setTestClock(DEFAULT_TEST_CLOCK);
  const owner = await signInAs('owner@test', 'web');
  const res = await SELF.fetch('http://example.com/api/settings/groups', {
    method: 'PUT',
    headers: authHeaders(owner, {
      'X-Branch': branch,
      'Content-Type': 'application/json',
      'Idempotency-Key': `auto-check-${(keyCounter += 1)}`,
    }),
    body: JSON.stringify({ name_pattern: '{branch} {gender}', auto_check: on }),
  });
  expect(res.status).toBe(200);
}

interface CheckRow {
  related_id: number;
  dedupe_key: string;
  target_type: string;
  target: string;
  body: string;
  student_id: number | null;
  created_by: number | null;
  created_by_name: string | null;
  related_type: string;
  priority: number;
  status: string;
  created_at: string;
  expires_at: string;
}

async function checkRows(db: D1Database): Promise<CheckRow[]> {
  const res = await db
    .prepare(
      `SELECT related_id, dedupe_key, target_type, target, body, student_id, created_by, created_by_name,
              related_type, priority, status, created_at, expires_at
         FROM wa_outbox WHERE job = 'check_members' ORDER BY dedupe_key, related_id`,
    )
    .all<CheckRow>();
  return res.results;
}

async function marker(slug: string): Promise<string | null> {
  const row = await env.DB_CENTRAL.prepare('SELECT value FROM system_kv WHERE key = ?1')
    .bind(`groups.auto_check.${slug}`)
    .first<{ value: string }>();
  return row?.value ?? null;
}

async function runAt(
  iso: string,
  opts: { runEnv?: typeof env; logs?: Array<{ event: string; fields: Record<string, unknown> }> } = {},
): Promise<void> {
  const at = new Date(iso);
  setTestClock(at);
  await runScheduledWaHousekeeping(opts.runEnv ?? env, at, {
    logError: (event, fields) => {
      opts.logs?.push({ event, fields });
    },
  });
}

describe('Stage B16 part 2: the daily "Check who joined" (D-129, BR-WA-64, BR-WA-60, T-GRP-52)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    for (const db of [P(), B2()]) {
      await db.prepare('DELETE FROM wa_outbox').run();
      await db.prepare('DELETE FROM group_members').run();
      await db.prepare('DELETE FROM groups').run();
      await db.prepare("DELETE FROM settings WHERE key = 'groups'").run();
    }
    await env.DB_CENTRAL.prepare("DELETE FROM system_kv WHERE key LIKE 'groups.auto_check.%'").run();
    await env.DB_CENTRAL.prepare(
      "UPDATE wa_senders SET status = 'connected', desired = 'idle', paused = 0 WHERE id = 1",
    ).run();
    await env.DB_CENTRAL.prepare('UPDATE branches SET wa_sender_id = NULL WHERE id = 2').run();
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-GRP-52, T-WA-28: queued once a day from 09:00 for each open group with a link, off by default, nothing without a sender, nothing after 21:00', async () => {
    // pulikkal (sender 1): two manual groups with links, one archived group with a link, one group with no link.
    await addGroup(P(), 21, { status: 'manual', link: 'https://chat.whatsapp.com/AUTO21' });
    await addGroup(P(), 22, { status: 'manual', link: 'https://chat.whatsapp.com/AUTO22' });
    await addGroup(P(), 23, { status: 'manual', link: 'https://chat.whatsapp.com/AUTO23', archived: 1 });
    await addGroup(P(), 24, { status: 'pending' });
    // branch2 has no sender but a group with a link, and the setting is on there too.
    await addGroup(B2(), 31, { status: 'manual', link: 'https://chat.whatsapp.com/AUTOB2' });

    // Day A, 09:00 with the setting off (the default): nothing queued, no marker.
    await runAt('2026-12-20T03:30:00.000Z');
    expect(await checkRows(P())).toEqual([]);
    expect(await marker('pulikkal')).toBeNull();

    await setAutoCheck('pulikkal', true);
    await setAutoCheck('branch2', true);

    // Day B, 08:55: before 09:00, nothing.
    await runAt('2026-12-21T03:25:00.000Z');
    expect(await checkRows(P())).toEqual([]);
    expect(await marker('pulikkal')).toBeNull();

    // 09:00: one job for each group that is open and has a link; the marker is the day.
    await runAt('2026-12-21T03:30:00.000Z');
    const day1 = await checkRows(P());
    expect(day1.map((r) => [r.related_id, r.dedupe_key])).toEqual([
      [21, 'grpcheck:21:2026-12-21-09'],
      [22, 'grpcheck:22:2026-12-21-09'],
    ]);
    expect(day1).toEqual(
      day1.map(() =>
        expect.objectContaining({
          target_type: 'group',
          target: 'none',
          student_id: null,
          created_by: null,
          created_by_name: 'Scheduler',
          related_type: 'group',
          priority: 2,
          status: 'pending',
        }),
      ),
    );
    expect(day1.map((r) => r.body)).toEqual([
      'https://chat.whatsapp.com/AUTO21',
      'https://chat.whatsapp.com/AUTO22',
    ]);
    // Lifetime one hour (BR-WA-55).
    expect(Date.parse(day1[0]!.expires_at) - Date.parse(day1[0]!.created_at)).toBe(3_600_000);
    expect(await marker('pulikkal')).toBe('2026-12-21');
    // Nothing is addressed to a student by this step (the Road Safety reminders of step 4 are another matter).
    expect(
      (
        await P()
          .prepare("SELECT COUNT(*) AS c FROM wa_outbox WHERE job = 'check_members' AND (student_id IS NOT NULL OR target <> 'none')")
          .first<{ c: number }>()
      )?.c,
    ).toBe(0);
    // branch2 has no sender: nothing queued and no marker.
    expect(await checkRows(B2())).toEqual([]);
    expect(await marker('branch2')).toBeNull();

    // 09:05 in the same hour: nothing new.
    await runAt('2026-12-21T03:35:00.000Z');
    expect(await checkRows(P())).toHaveLength(2);

    // 09:10: staff press "Check who joined" on one group; the key of that hour is taken (BR-WA-55).
    setTestClock('2026-12-21T03:40:00.000Z');
    const staff = await signInAs('staff.a@test', 'web');
    const press = await SELF.fetch('http://example.com/api/groups/21/check-members', {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Idempotency-Key': 'auto-check-press-1' }),
    });
    expect(press.status).toBe(200);
    expect(((await press.json()) as { queued: boolean }).queued).toBe(false);
    expect(await checkRows(P())).toHaveLength(2);

    // 12:00 the same day: the marker stops it, although this is a new hour (a new key would have been free).
    await runAt('2026-12-21T06:30:00.000Z');
    expect(await checkRows(P())).toHaveLength(2);
    expect(await marker('pulikkal')).toBe('2026-12-21');

    // The next day at 09:00: two more rows and the marker moves to that day.
    await runAt('2026-12-22T03:30:00.000Z');
    expect((await checkRows(P())).map((r) => r.dedupe_key)).toEqual([
      'grpcheck:21:2026-12-21-09',
      'grpcheck:21:2026-12-22-09',
      'grpcheck:22:2026-12-21-09',
      'grpcheck:22:2026-12-22-09',
    ]);
    expect(await marker('pulikkal')).toBe('2026-12-22');

    // A third day whose first run is 21:05 (15:35Z): nothing, and no marker for that day.
    await runAt('2026-12-23T15:35:00.000Z');
    expect(await checkRows(P())).toHaveLength(4);
    expect(await marker('pulikkal')).toBe('2026-12-22');

    // branch2 never queued and never got a marker.
    expect(await checkRows(B2())).toEqual([]);
    expect(await marker('branch2')).toBeNull();
  });

  it('T-GRP-52: the last run before 21:00 still queues, and a group that has a WhatsApp id is checked by that id', async () => {
    await addGroup(P(), 41, {
      status: 'ready',
      jid: '120363000000000041@g.us',
      link: 'https://chat.whatsapp.com/AUTO41',
    });
    await setAutoCheck('pulikkal', true);

    // 20:55 IST on 2026-12-21 is 15:25Z.
    await runAt('2026-12-21T15:25:00.000Z');
    const rows = await checkRows(P());
    expect(rows.map((r) => [r.related_id, r.dedupe_key, r.body])).toEqual([
      [41, 'grpcheck:41:2026-12-21-20', '120363000000000041@g.us'],
    ]);
    expect(await marker('pulikkal')).toBe('2026-12-21');
  });

  it('T-GRP-52, T-WA-36: when the check fails in one branch, the other branch is still queued and the handler does not throw', async () => {
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare(
        `INSERT OR IGNORE INTO wa_senders (id, label, phone, status, desired, connected_at, created_at)
         VALUES (2, 'Sender 2', '919847000002', 'connected', 'idle', '2026-12-20T04:30:00Z', '2026-12-20T04:30:00Z')`,
      ),
      env.DB_CENTRAL.prepare('UPDATE branches SET wa_sender_id = 2 WHERE id = 2'),
    ]);
    await addGroup(P(), 51, { status: 'manual', link: 'https://chat.whatsapp.com/AUTO51' });
    await addGroup(B2(), 61, { status: 'manual', link: 'https://chat.whatsapp.com/AUTO61' });
    await setAutoCheck('pulikkal', true);
    await setAutoCheck('branch2', true);

    // The marker read of `pulikkal` throws, so the failure happens inside the group-check step itself.
    const central = new Proxy(env.DB_CENTRAL, {
      get(target, prop) {
        const value = Reflect.get(target, prop) as unknown;
        if (prop !== 'prepare') return typeof value === 'function' ? value.bind(target) : value;
        return (sql: string) => {
          const stmt = target.prepare(sql);
          return new Proxy(stmt, {
            get(s, p) {
              const member = Reflect.get(s, p) as unknown;
              if (p === 'bind') {
                return (...args: unknown[]) => {
                  if (args[0] === 'groups.auto_check.pulikkal') throw new Error('simulated marker failure');
                  return s.bind(...args);
                };
              }
              return typeof member === 'function' ? member.bind(s) : member;
            },
          });
        };
      },
    });
    const flakyEnv = { ...env, DB_CENTRAL: central } as typeof env;

    const logs: Array<{ event: string; fields: Record<string, unknown> }> = [];
    await expect(runAt('2026-12-21T03:30:00.000Z', { runEnv: flakyEnv, logs })).resolves.toBeUndefined();

    expect(await checkRows(P())).toEqual([]);
    expect(await marker('pulikkal')).toBeNull();
    expect((await checkRows(B2())).map((r) => r.dedupe_key)).toEqual(['grpcheck:61:2026-12-21-09']);
    expect(await marker('branch2')).toBe('2026-12-21');
    expect(logs.some((l) => l.event === 'scheduler.branch_failed' && l.fields.branch === 'pulikkal')).toBe(true);
  });
});
