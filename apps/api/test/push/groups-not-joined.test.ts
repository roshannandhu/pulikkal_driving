import { env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { seedTestDatabases } from '../seed';

// P5-T30, D-129: the daily push "students who have not joined their WhatsApp group" (BR-PSH-02, 03, 08, 12).
// The seed's A04 (member 3 of group 2, sent the link) is the first member who has not joined; members 4 and 5 are
// added below, so that a branch can have 0, 1, 2 or 3 of them.

interface Sent {
  to: string;
  title: string;
  body: string;
  data: { path: string; channel: string; branch?: string };
  channelId: string;
  sound: string;
}

const TITLE = 'WhatsApp group';
const PATH = '/(staff)/groups';
const NOT_JOINED_MEMBER_IDS = [3, 4, 5];

// Users of apps/api/test/seed.ts: 1 owner@test, 2 staff.a (pulikkal), 3 instructor.a (pulikkal), 4 staff.b (branch2),
// 6 an inactive staff user of pulikkal, 7 vehicle.a (pulikkal). 10 and 11 are added in beforeAll.
const TOKENS = {
  owner: 'ExponentPushToken[t16-owner]',
  owner2: 'ExponentPushToken[t16-owner2]',
  ownerOff: 'ExponentPushToken[t16-owner-off]',
  staffA: 'ExponentPushToken[t16-staff-a]',
  staffOff: 'ExponentPushToken[t16-staff-off]',
  staffB: 'ExponentPushToken[t16-staff-b]',
  instructor: 'ExponentPushToken[t16-instructor]',
  vehicle: 'ExponentPushToken[t16-vehicle]',
};
const TOKEN_USERS: Array<[number, string]> = [
  [1, TOKENS.owner],
  [10, TOKENS.owner2],
  [11, TOKENS.ownerOff],
  [2, TOKENS.staffA],
  [6, TOKENS.staffOff],
  [4, TOKENS.staffB],
  [3, TOKENS.instructor],
  [7, TOKENS.vehicle],
];

/** One run of the scheduled handler at an instant; returns every message given to the Expo stub. */
async function scan(isoUtc: string): Promise<Sent[]> {
  const sent: Sent[] = [];
  const pushFetch: typeof fetch = async (_input, init) => {
    const batch = JSON.parse(String(init?.body ?? '[]')) as Sent[];
    sent.push(...batch);
    return Response.json({ data: batch.map(() => ({ status: 'ok' })) });
  };
  await runScheduledWaHousekeeping(env, new Date(isoUtc), { pushFetch });
  return sent;
}

const groupPushes = (sent: Sent[]) => sent.filter((m) => m.title === TITLE);
const order = (list: Sent[]) =>
  [...list].sort((a, b) => `${a.to}|${a.data.branch}`.localeCompare(`${b.to}|${b.data.branch}`));

function expectedPush(to: string, branch: string, body: string): Sent {
  return {
    to,
    title: TITLE,
    body,
    data: { path: PATH, branch, channel: 'students' },
    channelId: 'students',
    sound: 'default',
  };
}

/** The first `n` of the members 3, 4 and 5 have not joined; the others have. */
async function setNotJoined(db: D1Database, n: number): Promise<void> {
  await db.batch([
    db.prepare("UPDATE group_members SET wa_added_at = '2026-12-19T04:30:00Z' WHERE id IN (3, 4, 5)"),
    db
      .prepare('UPDATE group_members SET wa_added_at = NULL WHERE id IN (SELECT value FROM json_each(?1))')
      .bind(JSON.stringify(NOT_JOINED_MEMBER_IDS.slice(0, n))),
  ]);
}

async function marker(slug: string): Promise<string | null> {
  const row = await env.DB_CENTRAL.prepare('SELECT value FROM system_kv WHERE key = ?1')
    .bind(`push.daily.groups_not_joined.${slug}`)
    .first<{ value: string }>();
  return row?.value ?? null;
}

/** Cursors and the WhatsApp state start from "now", so the scan reads only the daily items. */
async function startFromNow(): Promise<void> {
  const at = new Date(DEFAULT_TEST_CLOCK).toISOString();
  const [p, b, c] = await Promise.all([
    env.DB_BRANCH_PULIKKAL.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM audit_log').first<{ m: number }>(),
    env.DB_BRANCH_BRANCH2.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM audit_log').first<{ m: number }>(),
    env.DB_CENTRAL.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM admin_audit_log').first<{ m: number }>(),
  ]);
  const upsert = (key: string, value: string) =>
    env.DB_CENTRAL.prepare(
      `INSERT INTO system_kv (key, value, updated_at) VALUES (?1, ?2, ?3)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).bind(key, value, at);
  await env.DB_CENTRAL.batch([
    upsert('push.cursor.pulikkal', String(p?.m ?? 0)),
    upsert('push.cursor.branch2', String(b?.m ?? 0)),
    upsert('push.cursor.central', String(c?.m ?? 0)),
    upsert('push.wa.pulikkal', 'ok'),
  ]);
}

describe('P5-T30 & D-129: the daily push "students who have not joined their WhatsApp group" (T-PSH-16)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
    await env.DB_CENTRAL.prepare(
      `INSERT OR IGNORE INTO users (id, email, name, role, branch_id, staff_id, active, created_at)
       VALUES (10, 'owner2@test', 'Owner Two', 'super_admin', NULL, NULL, 1, '2026-12-20T04:30:00Z'),
              (11, 'owner.off@test', 'Owner Off', 'super_admin', NULL, NULL, 0, '2026-12-20T04:30:00Z')`,
    ).run();
    for (const db of [env.DB_BRANCH_PULIKKAL, env.DB_BRANCH_BRANCH2]) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO group_members (id, group_id, student_id, source, added_at, added_by, added_by_name)
           VALUES (4, 2, 5, 'manual', '2026-12-20T04:30:00Z', 1, 'Owner'),
                  (5, 1, 6, 'manual', '2026-12-20T04:30:00Z', 1, 'Owner')`,
        )
        .run();
    }
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare('DELETE FROM push_tokens'),
      env.DB_CENTRAL.prepare("DELETE FROM system_kv WHERE key LIKE 'push.%'"),
      ...TOKEN_USERS.map(([userId, token]) =>
        env.DB_CENTRAL.prepare(
          `INSERT INTO push_tokens (user_id, token, created_at, last_seen_at)
           VALUES (?1, ?2, '2026-12-20T04:30:00Z', '2026-12-20T04:30:00Z')`,
        ).bind(userId, token),
      ),
    ]);
    await setNotJoined(env.DB_BRANCH_PULIKKAL, 0);
    await setNotJoined(env.DB_BRANCH_BRANCH2, 0);
    await startFromNow();
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-PSH-16: from 10:00, once a day, to the branch staff and every active Super Admin, with the count and no name', async () => {
    await setNotJoined(env.DB_BRANCH_PULIKKAL, 3); // A04 was sent the link; two are To add. branch2 has none.

    // Day 1, 09:55 IST: too early; nothing is sent and the marker is not written.
    expect(groupPushes(await scan('2026-12-20T04:25:00.000Z'))).toEqual([]);
    expect(await marker('pulikkal')).toBeNull();

    // 10:00 IST: staff.a and both active Super Admins, for pulikkal only; no one else.
    const at1000 = await scan('2026-12-20T04:30:00.000Z');
    const body3 = '3 students have not joined their WhatsApp group. Open the app.';
    expect(order(groupPushes(at1000))).toEqual(
      order([
        expectedPush(TOKENS.staffA, 'pulikkal', body3),
        expectedPush(TOKENS.owner, 'pulikkal', body3),
        expectedPush(TOKENS.owner2, 'pulikkal', body3),
      ]),
    );
    expect(await marker('pulikkal')).toBe('2026-12-20');
    // branch2 had a count of 0: nothing for it, and its marker is written all the same.
    expect(await marker('branch2')).toBe('2026-12-20');

    // The message holds no name, number or code of any student of either branch.
    const text = JSON.stringify(at1000);
    for (const db of [env.DB_BRANCH_PULIKKAL, env.DB_BRANCH_BRANCH2]) {
      const students = await db
        .prepare('SELECT name, code, whatsapp FROM students')
        .all<{ name: string; code: string; whatsapp: string }>();
      for (const s of students.results) {
        expect(text).not.toContain(s.name);
        expect(text).not.toContain(s.code);
        expect(text).not.toContain(s.whatsapp);
      }
    }

    // 10:05 IST: the day is done. Two members are marked added by hand before the next morning.
    expect(groupPushes(await scan('2026-12-20T04:35:00.000Z'))).toEqual([]);
    await setNotJoined(env.DB_BRANCH_PULIKKAL, 1);

    // Day 2, 10:00 IST: one member who has not joined, and the singular.
    const day2 = await scan('2026-12-21T04:30:00.000Z');
    const body1 = '1 student has not joined their WhatsApp group. Open the app.';
    expect(order(groupPushes(day2))).toEqual(
      order([
        expectedPush(TOKENS.staffA, 'pulikkal', body1),
        expectedPush(TOKENS.owner, 'pulikkal', body1),
        expectedPush(TOKENS.owner2, 'pulikkal', body1),
      ]),
    );
    expect(await marker('pulikkal')).toBe('2026-12-21');

    // Day 3, 10:00 IST: none. Nothing is sent, and the marker is written all the same.
    await setNotJoined(env.DB_BRANCH_PULIKKAL, 0);
    expect(groupPushes(await scan('2026-12-22T04:30:00.000Z'))).toEqual([]);
    expect(await marker('pulikkal')).toBe('2026-12-22');
    expect(await marker('branch2')).toBe('2026-12-22');

    // Day 4: two have not joined, but the first scan of the day is at 21:05 IST (quiet hours): nothing, no marker.
    await setNotJoined(env.DB_BRANCH_PULIKKAL, 2);
    expect(groupPushes(await scan('2026-12-23T15:35:00.000Z'))).toEqual([]);
    expect(await marker('pulikkal')).toBe('2026-12-22');

    // Day 5: the first scan of the day is late but before 21:00 IST (17:30): it goes out then (BR-PSH-08).
    const day5 = await scan('2026-12-24T12:00:00.000Z');
    expect(groupPushes(day5).map((m) => m.body)).toEqual([
      '2 students have not joined their WhatsApp group. Open the app.',
      '2 students have not joined their WhatsApp group. Open the app.',
      '2 students have not joined their WhatsApp group. Open the app.',
    ]);
    expect(await marker('pulikkal')).toBe('2026-12-24');
  });

  it('T-PSH-16 (BR-PSH-12): two branches with members who have not joined are two pushes, never added together', async () => {
    await setNotJoined(env.DB_BRANCH_PULIKKAL, 1);
    await setNotJoined(env.DB_BRANCH_BRANCH2, 2);

    const sent = groupPushes(await scan('2026-12-20T04:30:00.000Z'));
    const body1 = '1 student has not joined their WhatsApp group. Open the app.';
    const body2 = '2 students have not joined their WhatsApp group. Open the app.';
    expect(order(sent)).toEqual(
      order([
        expectedPush(TOKENS.staffA, 'pulikkal', body1),
        expectedPush(TOKENS.staffB, 'branch2', body2),
        expectedPush(TOKENS.owner, 'pulikkal', body1),
        expectedPush(TOKENS.owner, 'branch2', body2),
        expectedPush(TOKENS.owner2, 'pulikkal', body1),
        expectedPush(TOKENS.owner2, 'branch2', body2),
      ]),
    );
    // Not the instructor, not the Vehicle In-charge, not the inactive users, and no push of this item holds a sum.
    expect(sent.some((m) => [TOKENS.instructor, TOKENS.vehicle, TOKENS.staffOff, TOKENS.ownerOff].includes(m.to))).toBe(false);
    expect(sent.some((m) => m.body.startsWith('3 students'))).toBe(false);
    expect(await marker('pulikkal')).toBe('2026-12-20');
    expect(await marker('branch2')).toBe('2026-12-20');
  });
});
