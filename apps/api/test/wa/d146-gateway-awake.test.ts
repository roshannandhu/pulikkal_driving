import { SELF, env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Env } from '../../src/env';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runCentralPushScan } from '../../src/modules/push/scan';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// D-146: the WhatsApp server is kept awake, a waiting log-out survives its start, and every
// Super Admin is told when it is off (T-WA-40, T-WA-41, T-PSH-21).

const HEALTH_URL = 'https://gateway.example.test/healthz';
const GW_SECRET = () => env.GATEWAY_SECRET ?? 'dev-local-gateway-secret';

function envWithHealthUrl(url: string | undefined): Env {
  return { ...(env as unknown as Env), GATEWAY_HEALTH_URL: url };
}

async function gwPull(senders: unknown[]) {
  const res = await SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GW_SECRET()}` },
    body: JSON.stringify({ version: '0.1.0', max_jobs: 5, senders }),
  });
  expect(res.status).toBe(200);
}

async function senderRow(id: number) {
  return env.DB_CENTRAL.prepare('SELECT status, desired, phone FROM wa_senders WHERE id = ?1')
    .bind(id)
    .first<{ status: string; desired: string; phone: string | null }>();
}

async function setKv(key: string, value: string | null) {
  if (value === null) {
    await env.DB_CENTRAL.prepare('DELETE FROM system_kv WHERE key = ?1').bind(key).run();
    return;
  }
  await env.DB_CENTRAL.prepare(
    `INSERT INTO system_kv (key, value, updated_at) VALUES (?1, ?2, ?2)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  )
    .bind(key, value)
    .run();
}

interface CapturedMessage {
  to: string;
  title: string;
  body: string;
  data: { path: string; channel: string; branch?: string };
}

function stubExpo() {
  const messages: CapturedMessage[] = [];
  const fetchFn: typeof fetch = async (_input, init) => {
    const batch = JSON.parse(String(init?.body ?? '[]')) as CapturedMessage[];
    messages.push(...batch);
    return Response.json({ data: batch.map(() => ({ status: 'ok' })) });
  };
  return { fetchFn, messages };
}

describe('D-146: the WhatsApp server kept awake, a waiting log-out, the offline push', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    resetTestClock();
    setTestClock(DEFAULT_TEST_CLOCK);
  });

  it('T-WA-40 calls the health address once per run, first and awaited last, and never lets it stop the run', async () => {
    const events: string[] = [];
    const calls: Array<{ url: string; method: string | undefined }> = [];
    const onBranchPass = (slug: string) => {
      events.push(`branch:${slug}`);
    };

    // A fetch that answers after a short wait.
    const slowOk: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      events.push('ping-start');
      await new Promise((resolve) => setTimeout(resolve, 30));
      events.push('ping-end');
      return new Response('{"ok":true}');
    };
    await runScheduledWaHousekeeping(envWithHealthUrl(HEALTH_URL), new Date(DEFAULT_TEST_CLOCK), {
      gatewayFetch: slowOk,
      onBranchPass,
    });
    events.push('run-end');
    expect(calls).toEqual([{ url: HEALTH_URL, method: 'GET' }]);
    expect(events[0]).toBe('ping-start');
    expect(events).toContain('branch:pulikkal');
    expect(events).toContain('branch:branch2');
    expect(events.indexOf('ping-end')).toBeLessThan(events.indexOf('run-end'));

    // A fetch that never answers: the time-out ends it and every branch step still ran.
    events.length = 0;
    const neverAnswers: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    await runScheduledWaHousekeeping(envWithHealthUrl(HEALTH_URL), new Date(DEFAULT_TEST_CLOCK), {
      gatewayFetch: neverAnswers,
      gatewayPingTimeoutMs: 50,
      onBranchPass,
    });
    expect(events).toEqual(['branch:pulikkal', 'branch:branch2']);

    // A fetch that fails is ignored.
    const throws: typeof fetch = async () => {
      throw new Error('getaddrinfo ENOTFOUND');
    };
    await expect(
      runScheduledWaHousekeeping(envWithHealthUrl(HEALTH_URL), new Date(DEFAULT_TEST_CLOCK), {
        gatewayFetch: throws,
      }),
    ).resolves.toBeUndefined();

    // With the variable unset nothing is called.
    let unsetCalls = 0;
    await runScheduledWaHousekeeping(envWithHealthUrl(undefined), new Date(DEFAULT_TEST_CLOCK), {
      gatewayFetch: async () => {
        unsetCalls += 1;
        return new Response('');
      },
    });
    expect(unsetCalls).toBe(0);
  });

  it('T-WA-41 keeps a waiting log-out while the gateway reports the session as opening after a start', async () => {
    await env.DB_CENTRAL.prepare(
      "UPDATE wa_senders SET status = 'connected', desired = 'idle', phone = '919847000001' WHERE id = 1",
    ).run();
    const owner = await signInAs('owner@test', 'web');
    const logout = await SELF.fetch('http://example.com/api/admin/wa/senders/1/logout', {
      method: 'POST',
      headers: authHeaders(owner),
    });
    expect(logout.status).toBe(200);
    expect(await senderRow(1)).toMatchObject({ desired: 'logout' });

    // The gateway starts: the saved session is opening.
    await gwPull([
      { sender_id: 1, state: 'disconnected', ready: false, error: 'Connecting after a restart' },
    ]);
    expect(await senderRow(1)).toEqual({
      status: 'disconnected',
      desired: 'logout',
      phone: '919847000001',
    });

    // It opens: the log-out is still asked for, so the gateway carries it out.
    await gwPull([{ sender_id: 1, state: 'connected', ready: true, phone: '919847000001' }]);
    expect(await senderRow(1)).toEqual({
      status: 'connected',
      desired: 'logout',
      phone: '919847000001',
    });

    // Logged out: no session is saved any more.
    await gwPull([{ sender_id: 1, state: 'idle', ready: false }]);
    expect(await senderRow(1)).toEqual({ status: 'unlinked', desired: 'idle', phone: null });
  });

  it('T-PSH-21 tells every Super Admin once when the WhatsApp server has not pulled for 15 minutes', async () => {
    const ids = await env.DB_CENTRAL.prepare(
      "SELECT id, email FROM users WHERE email IN ('owner@test', 'staff.a@test')",
    ).all<{ id: number; email: string }>();
    const idOf = (email: string) => ids.results.find((u) => u.email === email)!.id;
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare('DELETE FROM push_tokens'),
      env.DB_CENTRAL.prepare(
        `INSERT INTO push_tokens (user_id, token, created_at, last_seen_at)
         VALUES (?1, 'ExponentPushToken[d146-owner]', ?3, ?3), (?2, 'ExponentPushToken[d146-staff]', ?3, ?3)`,
      ).bind(idOf('owner@test'), idOf('staff.a@test'), DEFAULT_TEST_CLOCK),
      env.DB_CENTRAL.prepare("DELETE FROM system_kv WHERE key = 'push.gateway'"),
    ]);
    const stateKey = async () =>
      (
        await env.DB_CENTRAL.prepare(
          "SELECT value FROM system_kv WHERE key = 'push.gateway'",
        ).first<{
          value: string;
        }>()
      )?.value ?? null;
    const scan = async (at: string) => {
      const expo = stubExpo();
      await runCentralPushScan(env.DB_CENTRAL, new Date(at), { pushFetch: expo.fetchFn });
      return expo.messages.filter((m) => m.title === 'WhatsApp server offline');
    };

    // 10:00 IST, last pull 16 minutes ago.
    await setKv('gateway.last_pull_at', '2026-12-20T04:14:00.000Z');
    const first = await scan('2026-12-20T04:30:00.000Z');
    expect(first).toEqual([
      {
        ...first[0],
        to: 'ExponentPushToken[d146-owner]',
        title: 'WhatsApp server offline',
        body: 'Messages are waiting. Open the app.',
        data: { path: '/(admin)/overview', channel: 'system' },
      },
    ]);
    expect(first[0]!.data.branch).toBeUndefined();
    expect(await stateKey()).toBe('offline');

    // Still offline: not again.
    expect(await scan('2026-12-20T04:35:00.000Z')).toEqual([]);

    // Back online: `ok`, and nothing is sent.
    await setKv('gateway.last_pull_at', '2026-12-20T04:35:30.000Z');
    expect(await scan('2026-12-20T04:36:00.000Z')).toEqual([]);
    expect(await stateKey()).toBe('ok');

    // Offline again in the quiet hours (22:00 IST): nothing until 07:00 IST.
    await setKv('gateway.last_pull_at', '2026-12-20T16:10:00.000Z');
    expect(await scan('2026-12-20T16:30:00.000Z')).toEqual([]);
    expect(await stateKey()).toBe('ok');
    expect(await scan('2026-12-21T01:30:00.000Z')).toHaveLength(1);
    expect(await stateKey()).toBe('offline');

    // No pull ever recorded: nothing.
    await setKv('gateway.last_pull_at', null);
    await setKv('push.gateway', null);
    expect(await scan('2026-12-20T04:30:00.000Z')).toEqual([]);
    expect(await stateKey()).toBeNull();
  });
});
