import { SELF, env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

const SECRET = () => env.GATEWAY_SECRET ?? 'local-dev-secret';

function gw(method: 'GET' | 'PUT', path: string, body?: unknown, auth = `Bearer ${SECRET()}`) {
  return SELF.fetch(`http://example.com${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readState() {
  const res = await gw('GET', '/api/gateway/state');
  expect(res.status).toBe(200);
  return (await res.json()) as {
    senders: Array<{ sender_id: number; rows: Array<{ type: string; id: string; value: string }> }>;
  };
}

describe('Gateway login-key mirror (D-128, EP-GW-03, EP-GW-04, T-GW-18)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-GW-18 stores, replaces, deletes and clears rows for a sender, and refuses everyone but the gateway', async () => {
    expect((await readState()).senders).toEqual([]);

    // set
    const put1 = await gw('PUT', '/api/gateway/state/1', {
      set: [
        { type: 'creds', id: 'creds', value: 'cipher-a' },
        { type: 'session', id: '919847000001.0', value: 'cipher-b' },
        { type: 'pre-key', id: '7', value: 'cipher-c' },
      ],
      delete: [],
    });
    expect(put1.status).toBe(200);
    expect(await put1.json()).toEqual({ ok: true });

    // replace one, delete one
    const put2 = await gw('PUT', '/api/gateway/state/1', {
      set: [{ type: 'creds', id: 'creds', value: 'cipher-a2' }],
      delete: [{ type: 'pre-key', id: '7' }],
    });
    expect(put2.status).toBe(200);

    const state = await readState();
    expect(state.senders).toHaveLength(1);
    expect(state.senders[0]!.sender_id).toBe(1);
    expect(state.senders[0]!.rows.sort((a, b) => a.type.localeCompare(b.type))).toEqual([
      { type: 'creds', id: 'creds', value: 'cipher-a2' },
      { type: 'session', id: '919847000001.0', value: 'cipher-b' },
    ]);

    // An unknown sender answers 200 and stores nothing.
    const unknown = await gw('PUT', '/api/gateway/state/999', {
      set: [{ type: 'creds', id: 'creds', value: 'x' }],
      delete: [],
    });
    expect(unknown.status).toBe(200);
    expect((await readState()).senders.map((s) => s.sender_id)).toEqual([1]);

    // clear runs before set: only the new row is left.
    const put3 = await gw('PUT', '/api/gateway/state/1', {
      clear: true,
      set: [{ type: 'creds', id: 'creds', value: 'cipher-new' }],
      delete: [],
    });
    expect(put3.status).toBe(200);
    expect((await readState()).senders[0]!.rows).toEqual([{ type: 'creds', id: 'creds', value: 'cipher-new' }]);

    // clear alone empties the sender, which then leaves the list.
    expect((await gw('PUT', '/api/gateway/state/1', { clear: true, set: [], delete: [] })).status).toBe(200);
    expect((await readState()).senders).toEqual([]);

    // Limits and shape.
    const tooMany = Array.from({ length: 51 }, (_, i) => ({ type: 'pre-key', id: String(i), value: 'v' }));
    const bad = [
      await gw('PUT', '/api/gateway/state/1', { set: tooMany, delete: [] }),
      await gw('PUT', '/api/gateway/state/1', { set: [{ type: '', id: 'a', value: 'v' }], delete: [] }),
      await gw('PUT', '/api/gateway/state/1', { set: [], delete: [], extra: 1 }),
      await gw('PUT', '/api/gateway/state/0', { set: [], delete: [] }),
      await gw('PUT', '/api/gateway/state/1', { set: [] }),
    ];
    for (const res of bad) {
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');
    }
    expect((await readState()).senders).toEqual([]);

    // Not the gateway: no secret, a wrong secret, a signed-in owner.
    const owner = await signInAs('owner@test', 'web');
    for (const [method, path] of [
      ['GET', '/api/gateway/state'],
      ['PUT', '/api/gateway/state/1'],
    ] as const) {
      const body = method === 'GET' ? undefined : JSON.stringify({ clear: true, set: [], delete: [] });
      const noAuth = await SELF.fetch(`http://example.com${path}`, { method, body });
      const wrong = await gw(method, path, method === 'GET' ? undefined : { set: [], delete: [] }, 'Bearer wrong');
      const session = await SELF.fetch(`http://example.com${path}`, {
        method,
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body,
      });
      expect([noAuth.status, wrong.status, session.status]).toEqual([401, 401, 401]);
    }
  });

  it('T-GW-18 deleting a sender removes its mirrored keys', async () => {
    await env.DB_CENTRAL.prepare(
      `INSERT INTO wa_senders (id, label, created_at) VALUES (77, 'Spare', '2026-12-29T00:00:00.000Z')`,
    ).run();
    expect(
      (await gw('PUT', '/api/gateway/state/77', { set: [{ type: 'creds', id: 'creds', value: 'c' }], delete: [] })).status,
    ).toBe(200);
    expect((await readState()).senders.map((s) => s.sender_id)).toEqual([77]);

    await env.DB_CENTRAL.prepare('DELETE FROM wa_senders WHERE id = 77').run();
    expect((await readState()).senders).toEqual([]);
  });
});
