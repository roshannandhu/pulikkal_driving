import { SELF, env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'local-dev-secret';

function gwPull(senders: unknown[]) {
  return SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GW_SECRET()}` },
    body: JSON.stringify({ version: '0.1.0', max_jobs: 5, senders }),
  });
}

type Session = Awaited<ReturnType<typeof signInAs>>;

function post(session: Session, path: string, body?: unknown, branch?: string) {
  return SELF.fetch(`http://example.com${path}`, {
    method: 'POST',
    headers: authHeaders(session, {
      'Content-Type': 'application/json',
      ...(branch ? { 'X-Branch': branch } : {}),
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function sender(id: number) {
  return env.DB_CENTRAL.prepare(
    'SELECT status, desired, phone, paused, paused_reason, consecutive_failures FROM wa_senders WHERE id = ?1',
  )
    .bind(id)
    .first<{
      status: string;
      desired: string;
      phone: string | null;
      paused: number;
      paused_reason: string | null;
      consecutive_failures: number;
    }>();
}

async function lastAudit(action: string) {
  return env.DB_CENTRAL.prepare(
    'SELECT action, actor_name, entity_id FROM admin_audit_log WHERE action = ?1 ORDER BY id DESC LIMIT 1',
  )
    .bind(action)
    .first<{ action: string; actor_name: string; entity_id: number }>();
}

describe('Staff pause, resume and disconnect of their branch number (D-148: T-WA-43 to 46)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-WA-43 staff pause and resume their own number through EP-WA-15', async () => {
    const staff = await signInAs('staff.a@test');
    await env.DB_CENTRAL.prepare(
      'UPDATE wa_senders SET consecutive_failures = 2 WHERE id = 1',
    ).run();

    const paused = await post(staff, '/api/wa/pause', { paused: true });
    expect(paused.status).toBe(200);
    const body = (await paused.json()) as {
      sender: { paused: boolean; paused_reason: string | null };
    };
    expect(body.sender).toMatchObject({ paused: true, paused_reason: 'manual' });
    expect(await lastAudit('sender.pause')).toMatchObject({ actor_name: 'Priya', entity_id: 1 });

    const resumed = await post(staff, '/api/wa/pause', { paused: false });
    expect(resumed.status).toBe(200);
    expect(((await resumed.json()) as { sender: { paused: boolean } }).sender.paused).toBe(false);
    expect(await sender(1)).toMatchObject({
      paused: 0,
      paused_reason: null,
      consecutive_failures: 0,
    });
    const rows = await env.DB_CENTRAL.prepare(
      "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'sender.pause'",
    ).first<{ c: number }>();
    expect(rows?.c).toBe(2);
  });

  it('T-WA-44 staff disconnect through EP-WA-16; the gateway then logs the number out', async () => {
    const staff = await signInAs('staff.a@test');

    const out = await post(staff, '/api/wa/logout');
    expect(out.status).toBe(200);
    expect(((await out.json()) as { sender: { desired: string } }).sender.desired).toBe('logout');
    expect(await lastAudit('sender.logout')).toMatchObject({ actor_name: 'Priya', entity_id: 1 });

    const status = await SELF.fetch('http://example.com/api/wa/status', {
      headers: authHeaders(staff),
    });
    expect(((await status.json()) as { sender: { desired: string } }).sender.desired).toBe(
      'logout',
    );

    // While the gateway still reports connected, the order to log out is kept.
    expect((await gwPull([{ sender_id: 1, state: 'connected', ready: true }])).status).toBe(200);
    expect((await sender(1))?.desired).toBe('logout');

    expect((await gwPull([{ sender_id: 1, state: 'idle', ready: false }])).status).toBe(200);
    expect(await sender(1)).toMatchObject({ status: 'unlinked', phone: null });
  });

  it('T-WA-45 no number, a shared number, and roles that may not act', async () => {
    const staffB = await signInAs('staff.b@test');
    for (const path of ['/api/wa/pause', '/api/wa/logout']) {
      const res = await post(staffB, path, path.endsWith('pause') ? { paused: true } : undefined);
      expect(res.status).toBe(422);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('WA_NO_SENDER');
    }

    // Both branches on one number: staff may not stop the other branch's messages; the owner may.
    await env.DB_CENTRAL.prepare('UPDATE branches SET wa_sender_id = 1 WHERE id = 2').run();
    const staffA = await signInAs('staff.a@test');
    for (const path of ['/api/wa/pause', '/api/wa/logout']) {
      const res = await post(staffA, path, path.endsWith('pause') ? { paused: true } : undefined);
      expect(res.status).toBe(403);
    }
    expect(await sender(1)).toMatchObject({ paused: 0, desired: 'idle' });

    const owner = await signInAs('owner@test');
    const ownerPause = await post(owner, '/api/wa/pause', { paused: true }, 'pulikkal');
    expect(ownerPause.status).toBe(200);
    expect((await sender(1))?.paused).toBe(1);

    for (const email of ['instructor.a@test', 'vehicle.a@test']) {
      const who = await signInAs(email);
      expect((await post(who, '/api/wa/pause', { paused: false })).status).toBe(403);
      expect((await post(who, '/api/wa/logout')).status).toBe(403);
    }
  });

  it('T-WA-46 a connected report clears a logged_out pause and keeps manual and failures pauses', async () => {
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare(
        "UPDATE wa_senders SET status = 'unlinked', paused = 1, paused_reason = 'logged_out' WHERE id = 1",
      ),
      env.DB_CENTRAL.prepare(
        `INSERT INTO wa_senders (id, label, status, desired, paused, paused_reason, created_at)
         VALUES (2, 'Manual', 'disconnected', 'idle', 1, 'manual', '2026-12-20T00:00:00Z'),
                (3, 'Failures', 'disconnected', 'idle', 1, 'failures', '2026-12-20T00:00:00Z')`,
      ),
    ]);

    const res = await gwPull([
      { sender_id: 1, state: 'connected', ready: true, phone: '919847000000' },
      { sender_id: 2, state: 'connected', ready: true, phone: '919847000002' },
      { sender_id: 3, state: 'connected', ready: true, phone: '919847000003' },
    ]);
    expect(res.status).toBe(200);
    expect(await sender(1)).toMatchObject({ status: 'connected', paused: 0, paused_reason: null });
    expect(await sender(2)).toMatchObject({
      status: 'connected',
      paused: 1,
      paused_reason: 'manual',
    });
    expect(await sender(3)).toMatchObject({
      status: 'connected',
      paused: 1,
      paused_reason: 'failures',
    });
  });
});
