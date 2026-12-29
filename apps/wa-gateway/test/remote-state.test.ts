import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { BufferJSON, useSqliteAuthState as sqliteAuthState, type AuthenticationState } from 'baileys';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startGateway } from '../src/index';
import { startHealthServer } from '../src/health';
import { createLogger, type GatewayLogger } from '../src/logger';
import { RemoteState, decryptValue, encryptValue, parseStateKey } from '../src/remote-state';

const KEY_B64 = randomBytes(32).toString('base64');
const silent = createLogger('silent');
const openSqlite = (dbPath: string) => sqliteAuthState({ dbPath, driver: 'node:sqlite' });

/** In-memory stand-in for EP-GW-03 and EP-GW-04 with the API's own rules (clear, delete, set; 50 rows). */
function fakeStateApi() {
  const store = new Map<number, Map<string, { type: string; id: string; value: string }>>();
  const puts: Array<{ senderId: number; body: { clear?: boolean; set: unknown[]; delete: unknown[] } }> = [];
  let failNext = 0;

  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const { pathname } = new URL(String(url));
    if (failNext > 0) {
      failNext -= 1;
      return new Response('{}', { status: 503 });
    }
    if (init?.method === 'GET' && pathname.endsWith('/gateway/state')) {
      const senders = Array.from(store, ([sender_id, rows]) => ({ sender_id, rows: Array.from(rows.values()) })).filter(
        (s) => s.rows.length > 0,
      );
      return Response.json({ senders });
    }
    const match = /\/gateway\/state\/(\d+)$/.exec(pathname);
    if (init?.method === 'PUT' && match) {
      const senderId = Number(match[1]);
      const body = JSON.parse(String(init.body)) as {
        clear?: boolean;
        set: Array<{ type: string; id: string; value: string }>;
        delete: Array<{ type: string; id: string }>;
      };
      if (body.set.length > 50 || body.delete.length > 50) return new Response('{}', { status: 400 });
      puts.push({ senderId, body });
      const rows = store.get(senderId) ?? new Map();
      store.set(senderId, rows);
      if (body.clear) rows.clear();
      for (const k of body.delete) rows.delete(`${k.type}|${k.id}`);
      for (const r of body.set) rows.set(`${r.type}|${r.id}`, r);
      return Response.json({ ok: true });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  return { store, puts, fetchImpl, failTimes: (n: number) => (failNext = n) };
}

function remoteFor(api: ReturnType<typeof fakeStateApi>, logger: GatewayLogger = silent, key = KEY_B64) {
  return new RemoteState({
    apiBaseUrl: 'http://api.test/api',
    gatewaySecret: 'test-secret',
    stateKey: parseStateKey(key),
    logger,
    fetchImpl: api.fetchImpl,
    sleepFn: async () => {},
  });
}

const preKey = (n: number) => ({ public: Buffer.from(`pub-${n}`), private: Buffer.from(`PRIVATE-MARKER-${n}`) });

const tmpDirs: string[] = [];
function tmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-gw-state-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.useRealTimers();
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('Gateway login-key mirror and health port (D-128)', () => {
  it('T-GW-16 encrypts every value, fails closed on a wrong key or a moved row, and refuses to start without a key', async () => {
    const key = parseStateKey(KEY_B64);
    const secret = encryptValue(key, '1:creds:creds', '{"noiseKey":"abc"}');
    expect(secret).not.toContain('noiseKey');
    expect(encryptValue(key, '1:creds:creds', '{"noiseKey":"abc"}')).not.toBe(secret); // fresh iv each time
    expect(decryptValue(key, '1:creds:creds', secret)).toBe('{"noiseKey":"abc"}');
    expect(() => decryptValue(parseStateKey(randomBytes(32).toString('base64')), '1:creds:creds', secret)).toThrow();
    expect(() => decryptValue(key, '2:creds:creds', secret)).toThrow(); // another sender's row
    expect(() => decryptValue(key, '1:creds:creds', `${secret.slice(0, -4)}AAAA`)).toThrow();

    expect(() => parseStateKey(undefined)).toThrow(/GATEWAY_STATE_KEY/);
    expect(() => parseStateKey(Buffer.from('short').toString('base64'))).toThrow(/GATEWAY_STATE_KEY/);

    const env = { GATEWAY_SECRET: 's', WA_PROVIDER: 'baileys', DATA_DIR: tmpDir(), LOG_LEVEL: 'silent' };
    await expect(startGateway({ ...env, STATE_STORE: 'api' })).rejects.toThrow(/GATEWAY_STATE_KEY/);
    await expect(startGateway({ ...env, STATE_STORE: 'api', GATEWAY_STATE_KEY: 'bm90LTMyLWJ5dGVz' })).rejects.toThrow(
      /GATEWAY_STATE_KEY/,
    );
    await expect(startGateway({ ...env, STATE_STORE: 'nowhere' })).rejects.toThrow(/STATE_STORE/);
  });

  it('T-GW-15 uploads changed rows debounced, 50 a request, retries a failed upload, and clears on logout', async () => {
    const api = fakeStateApi();
    const remote = remoteFor(api);
    const handle = remote.wrap(1, await openSqlite(path.join(tmpDir(), 'sender-1.sqlite')));

    // Debounce: nothing leaves until the delay has passed.
    vi.useFakeTimers();
    await handle.state.keys.set({ 'pre-key': { '1': preKey(1) } });
    await handle.saveCreds();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(api.puts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1_500);
    await remote.flush();
    vi.useRealTimers();
    expect(api.puts).toHaveLength(1);
    expect(Array.from(api.store.get(1)!.keys()).sort()).toEqual(['creds|creds', 'pre-key|1']);

    // Ciphertext only: neither key material nor field names reach the API.
    const sentText = JSON.stringify(api.puts);
    expect(sentText).not.toContain('PRIVATE-MARKER');
    expect(sentText).not.toContain('noiseKey');

    // 120 rows go out in requests of at most 50.
    api.puts.length = 0;
    const many: Record<string, ReturnType<typeof preKey>> = {};
    for (let i = 100; i < 220; i += 1) many[String(i)] = preKey(i);
    await handle.state.keys.set({ 'pre-key': many });
    await remote.flush();
    expect(api.puts.map((p) => p.body.set.length)).toEqual([50, 50, 20]);
    expect(api.store.get(1)!.size).toBe(122);

    // A delete (null) removes the row.
    await handle.state.keys.set({ 'pre-key': { '1': null as never } });
    await remote.flush();
    expect(api.store.get(1)!.has('pre-key|1')).toBe(false);

    // A failed upload is kept and sent by the next flush; a newer value for the same row wins.
    api.failTimes(1);
    await handle.state.keys.set({ 'pre-key': { '500': preKey(500), '501': preKey(501) } });
    await remote.flush();
    expect(api.store.get(1)!.has('pre-key|500')).toBe(false);
    await handle.state.keys.set({ 'pre-key': { '500': preKey(999) } });
    await remote.flush();
    const key = parseStateKey(KEY_B64);
    const row500 = api.store.get(1)!.get('pre-key|500')!;
    expect(decryptValue(key, '1:pre-key:500', row500.value)).toContain(
      JSON.stringify(Buffer.from('PRIVATE-MARKER-999'), BufferJSON.replacer),
    );
    expect(api.store.get(1)!.has('pre-key|501')).toBe(true);

    // Logout (or a 401) wipes the sender, including anything still queued.
    await handle.state.keys.set({ 'pre-key': { '600': preKey(600) } });
    remote.clearSender(1);
    await remote.flush();
    expect(api.store.get(1)!.size).toBe(0);
    expect(api.puts.at(-1)!.body.clear).toBe(true);

    handle.close();
  });

  it('T-GW-14 rebuilds every sender file from the stored rows on an empty disk and restores the sessions', async () => {
    const api = fakeStateApi();

    // First life: two linked senders write their keys; the mirror uploads them.
    const first = remoteFor(api);
    const firstDir = tmpDir();
    const original: Record<number, string> = {};
    for (const senderId of [1, 2]) {
      const handle = first.wrap(senderId, await openSqlite(path.join(firstDir, `sender-${senderId}.sqlite`)));
      await handle.saveCreds();
      await handle.state.keys.set({ 'pre-key': { '7': preKey(senderId) } });
      original[senderId] = JSON.stringify(handle.state.creds, BufferJSON.replacer);
      handle.close();
    }
    await first.flush();

    // A wrong key rebuilds nothing and says so; the stored rows are left alone.
    const errors: string[] = [];
    const logger = createLogger('error', (line) => errors.push(line));
    const wrongDir = tmpDir();
    const wrong = remoteFor(api, logger, randomBytes(32).toString('base64'));
    expect(await wrong.hydrate(wrongDir, openSqlite)).toEqual([]);
    expect(fs.readdirSync(wrongDir)).toEqual([]);
    expect(errors.join('\n')).toContain('state.decrypt_failed');
    expect(api.store.get(1)!.size).toBe(2);

    // The API is down at start: hydration waits and tries again instead of starting unlinked.
    api.failTimes(2);
    const retryDir = tmpDir();
    expect(await remoteFor(api).hydrateWithRetry(retryDir, openSqlite)).toEqual([1, 2]);

    // Second life: empty disk, same key. The gateway starts with both sessions restored.
    const dataDir = tmpDir();
    const auths: AuthenticationState[] = [];
    const gw = await startGateway(
      {
        GATEWAY_SECRET: 'test-secret',
        API_BASE_URL: 'http://api.test/api',
        DATA_DIR: dataDir,
        WA_PROVIDER: 'baileys',
        STATE_STORE: 'api',
        GATEWAY_STATE_KEY: KEY_B64,
        LOG_LEVEL: 'silent',
      },
      {
        fetchImpl: api.fetchImpl,
        baileysOptions: {
          fetchVersion: async () => ({ version: [2, 3000, 0] as [number, number, number] }),
          createSocket: (opts) => {
            auths.push(opts.auth);
            return {
              user: { id: '919847000000:1@s.whatsapp.net' },
              ev: { on: () => {} },
              requestPairingCode: async () => '12345678',
              onWhatsApp: async () => [],
              sendMessage: async () => undefined,
              groupGetInviteInfo: async () => ({ id: 'g@g.us', subject: 'g', participants: [] }) as never,
              groupMetadata: async () => ({ id: 'g@g.us', subject: 'g', participants: [] }) as never,
              groupParticipantsUpdate: async () => [],
              logout: async () => {},
              end: () => {},
            };
          },
        },
      },
    );

    try {
      expect(gw.health).toBeNull(); // no PORT, no listener
      expect(gw.sessions.listTrackedIds()).toEqual([1, 2]);
      expect(fs.existsSync(path.join(dataDir, 'sender-1.sqlite'))).toBe(true);
      expect(fs.existsSync(path.join(dataDir, 'sender-2.sqlite'))).toBe(true);
      await vi.waitFor(() => expect(auths).toHaveLength(2));

      // The restored keys are the ones that were linked: same creds, same signal key.
      const restored = auths.map((a) => JSON.stringify(a.creds, BufferJSON.replacer)).sort();
      expect(restored).toEqual([original[1], original[2]].sort());
      const got = await auths[0]!.keys.get('pre-key', ['7']);
      expect(Buffer.from(got['7']!.private).toString()).toMatch(/^PRIVATE-MARKER-[12]$/);

      // A change made just before shutdown is uploaded by shutdown().
      await auths[0]!.keys.set({ 'pre-key': { '8': preKey(8) } });
      await auths[1]!.keys.set({ 'pre-key': { '8': preKey(8) } });
      await gw.provider.logout(2);
    } finally {
      await gw.shutdown();
    }
    expect(api.store.get(1)!.has('pre-key|8')).toBe(true);
    // Sender 2 was logged out: its rows are gone, so the next start will not bring it back.
    expect(api.store.get(2)!.size).toBe(0);
    expect(fs.existsSync(path.join(dataDir, 'sender-2.sqlite'))).toBe(false);
  });

  it('T-GW-17 answers 200 on /healthz, 404 elsewhere, and says nothing else', async () => {
    const server = startHealthServer(0, silent);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const ok = await fetch(`${base}/healthz`);
      expect(ok.status).toBe(200);
      expect(await ok.json()).toEqual({ ok: true });
      expect((await fetch(`${base}/healthz?x=1`, { method: 'HEAD' })).status).toBe(200);
      for (const [method, p] of [
        ['GET', '/'],
        ['GET', '/api/gateway/state'],
        ['POST', '/healthz'],
      ] as const) {
        const res = await fetch(`${base}${p}`, { method });
        expect(res.status, `${method} ${p}`).toBe(404);
        expect(await res.json()).toEqual({ ok: false });
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
