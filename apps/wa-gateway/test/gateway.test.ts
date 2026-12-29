import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { FakeWaProvider } from '../src/fake-provider';
import { startGatewayFromEnv } from '../src/index';
import { GatewayJournal } from '../src/journal';
import { createLogger, maskPhone } from '../src/logger';
import { GatewayPuller } from '../src/puller';
import { SessionManager } from '../src/sessions';

function makePullResponse(overrides: Partial<{
  server_time: string;
  poll_after_s: number;
  senders: unknown[];
}> = {}) {
  return {
    server_time: overrides.server_time ?? '2026-12-20T04:30:00.000Z',
    poll_after_s: overrides.poll_after_s ?? 15,
    senders: overrides.senders ?? [],
  };
}

describe('@pulikkal/wa-gateway (T-GW-03..05, 07, 08, 10, 12 · T-WA-LIM-10 · T-WA-27)', () => {
  it('T-GW-03: journal prevents double send after CRASH_AFTER_SEND=1', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-gw-crash-'));
    const journalPath = path.join(tmpDir, 'journal.sqlite');
    const now = new Date('2026-12-20T04:30:00.000Z');

    const provider1 = new FakeWaProvider({
      initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
    });
    const journal1 = new GatewayJournal(journalPath);
    const logs1: string[] = [];
    const logger1 = createLogger('info', (l) => logs1.push(l));
    const sessions1 = new SessionManager(provider1, logger1, [1], () => now);

    const ackCalls1: unknown[] = [];
    const fetch1: typeof fetch = async (url, init) => {
      const target = String(url);
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (target.endsWith('/gateway/pull')) {
        return Response.json(
          makePullResponse({
            senders: [
              {
                sender_id: 1,
                desired: 'idle',
                link_method: null,
                link_phone: null,
                gap_min_s: 10,
                gap_max_s: 30,
                jobs: [
                  {
                    uid: 'msg-uid-1',
                    branch: 'pulikkal',
                    lease_token: 'lease-1',
                    job: 'message',
                    target_type: 'phone',
                    target: '919847000001',
                    body: 'Secret test body should not log',
                    expires_at: '2026-12-21T04:30:00.000Z',
                  },
                ],
              },
            ],
          }),
        );
      }
      ackCalls1.push(body);
      return Response.json({ ok: true });
    };

    let crashed = false;
    const puller1 = new GatewayPuller(
      {
        apiBaseUrl: 'http://127.0.0.1:8787/api',
        gatewaySecret: 'test-secret',
        crashAfterSend: true,
        fetchImpl: fetch1,
        nowFn: () => now,
        sleepFn: async () => {},
        onCrashAfterSend: () => {
          crashed = true;
        },
      },
      { provider: provider1, journal: journal1, sessions: sessions1, logger: logger1 },
    );

    await puller1.tick();
    expect(crashed).toBe(true);
    expect(provider1.sentMessages).toHaveLength(1);
    expect(ackCalls1).toHaveLength(0);
    expect(journal1.getSent('msg-uid-1')?.wa_message_id).toBe('fake-msg-1');
    journal1.close();

    // Restart with new provider & same SQLite journal: server re-leases the un-acked row.
    const provider2 = new FakeWaProvider({
      initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
    });
    const journal2 = new GatewayJournal(journalPath);
    const sessions2 = new SessionManager(provider2, createLogger('silent'), [1], () => now);
    const ackCalls2: unknown[] = [];
    const fetch2: typeof fetch = async (url, init) => {
      const target = String(url);
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (target.endsWith('/gateway/pull')) {
        return Response.json(
          makePullResponse({
            senders: [
              {
                sender_id: 1,
                desired: 'idle',
                link_method: null,
                link_phone: null,
                gap_min_s: 10,
                gap_max_s: 30,
                jobs: [
                  {
                    uid: 'msg-uid-1',
                    branch: 'pulikkal',
                    lease_token: 'lease-2',
                    job: 'message',
                    target_type: 'phone',
                    target: '919847000001',
                    body: 'Secret test body should not log',
                    expires_at: '2026-12-21T04:30:00.000Z',
                  },
                ],
              },
            ],
          }),
        );
      }
      ackCalls2.push(body);
      return Response.json({ ok: true });
    };

    const puller2 = new GatewayPuller(
      {
        apiBaseUrl: 'http://127.0.0.1:8787/api',
        gatewaySecret: 'test-secret',
        fetchImpl: fetch2,
        nowFn: () => now,
        sleepFn: async () => {},
      },
      { provider: provider2, journal: journal2, sessions: sessions2, logger: createLogger('silent') },
    );
    await puller2.tick();

    expect(provider2.sentMessages).toHaveLength(0);
    expect(ackCalls2).toEqual([
      {
        uid: 'msg-uid-1',
        branch: 'pulikkal',
        lease_token: 'lease-2',
        result: 'sent',
        wa_message_id: 'fake-msg-1',
      },
    ]);

    // Also confirm 7-day journal retention pruning works cleanly.
    const eightDaysLater = new Date(now.getTime() + 8 * 86_400_000);
    expect(journal2.pruneOldEntries(eightDaysLater)).toBe(1);
    expect(journal2.countSent()).toBe(0);
    journal2.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('T-GW-04 & T-GW-05: checks WhatsApp number with 30-day cache and skips expired jobs', async () => {
    const journal = new GatewayJournal(':memory:');
    const provider = new FakeWaProvider({
      initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
    });
    provider.setPhoneMissing('919999999999', true);

    let now = new Date('2026-12-20T04:30:00.000Z');
    const logger = createLogger('silent');
    const sessions = new SessionManager(provider, logger, [1], () => now);
    const acks: Array<{ uid: string; result: string; error_code?: string }> = [];

    let round = 0;
    const fetchMock: typeof fetch = async (url, init) => {
      if (String(url).endsWith('/gateway/pull')) {
        round += 1;
        const jobs =
          round === 1
            ? [
                {
                  uid: 'missing-num',
                  branch: 'pulikkal',
                  lease_token: 'l-1',
                  job: 'message',
                  target_type: 'phone',
                  target: '919999999999',
                  body: 'Hello',
                  expires_at: '2026-12-21T04:30:00.000Z',
                },
                {
                  uid: 'expired-msg',
                  branch: 'pulikkal',
                  lease_token: 'l-2',
                  job: 'message',
                  target_type: 'phone',
                  target: '919847000001',
                  body: 'Late',
                  expires_at: '2026-12-20T04:00:00.000Z',
                },
                {
                  uid: 'valid-1',
                  branch: 'pulikkal',
                  lease_token: 'l-3',
                  job: 'message',
                  target_type: 'phone',
                  target: '919847000002',
                  body: 'Hi 1',
                  expires_at: '2026-12-21T04:30:00.000Z',
                },
              ]
            : [
                {
                  uid: 'valid-2',
                  branch: 'pulikkal',
                  lease_token: 'l-4',
                  job: 'message',
                  target_type: 'phone',
                  target: '919847000002',
                  body: 'Hi 2 (cached)',
                  expires_at: '2026-12-25T04:30:00.000Z',
                },
              ];
        return Response.json(
          makePullResponse({
            senders: [
              {
                sender_id: 1,
                desired: 'idle',
                link_method: null,
                link_phone: null,
                gap_min_s: 3,
                gap_max_s: 3,
                jobs,
              },
            ],
          }),
        );
      }
      acks.push(JSON.parse(String(init?.body ?? '{}')));
      return Response.json({ ok: true });
    };

    const puller = new GatewayPuller(
      {
        apiBaseUrl: 'http://127.0.0.1:8787/api',
        gatewaySecret: 'secret',
        fetchImpl: fetchMock,
        nowFn: () => now,
        sleepFn: async () => {},
      },
      { provider, journal, sessions, logger },
    );

    await puller.tick();
    expect(provider.numberChecks.map((c) => c.phone)).toEqual(['919999999999', '919847000002']);

    // Day 2: positive check for 919847000002 should hit journal cache without another provider.numberExists() call.
    now = new Date(now.getTime() + 86_400_000);
    await puller.tick();
    expect(provider.numberChecks.map((c) => c.phone)).toEqual(['919999999999', '919847000002']);

    expect(acks).toEqual([
      {
        uid: 'missing-num',
        branch: 'pulikkal',
        lease_token: 'l-1',
        result: 'failed',
        error_code: 'NOT_ON_WHATSAPP',
        error: 'Number is not on WhatsApp',
      },
      {
        uid: 'expired-msg',
        branch: 'pulikkal',
        lease_token: 'l-2',
        result: 'failed',
        error_code: 'EXPIRED',
        error: 'Message expired before send',
      },
      {
        uid: 'valid-1',
        branch: 'pulikkal',
        lease_token: 'l-3',
        result: 'sent',
        wa_message_id: 'fake-msg-1',
      },
      {
        uid: 'valid-2',
        branch: 'pulikkal',
        lease_token: 'l-4',
        result: 'sent',
        wa_message_id: 'fake-msg-2',
      },
    ]);
    journal.close();
  });

  it('T-GW-07, T-GW-08, T-GW-12, T-WA-LIM-10: API backoff, masked JSON logs, MAX_JOBS default 5, and randomized send gap', async () => {
    const journal = new GatewayJournal(':memory:');
    const provider = new FakeWaProvider({
      initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
    });
    const logLines: string[] = [];
    const logger = createLogger('info', (line) => logLines.push(line));
    const sessions = new SessionManager(provider, logger, [1]);

    const sleeps: number[] = [];
    let apiOnline = false;
    let capturedMaxJobs = 0;

    const fetchMock: typeof fetch = async (url, init) => {
      if (!apiOnline) {
        throw new Error('ECONNREFUSED');
      }
      const reqBody = JSON.parse(String(init?.body ?? '{}'));
      if (String(url).endsWith('/gateway/pull')) {
        capturedMaxJobs = reqBody.max_jobs;
        return Response.json(
          makePullResponse({
            senders: [
              {
                sender_id: 1,
                desired: 'idle',
                link_method: null,
                link_phone: null,
                gap_min_s: 10,
                gap_max_s: 20,
                jobs: [
                  {
                    uid: 'gap-1',
                    branch: 'pulikkal',
                    lease_token: 't1',
                    job: 'message',
                    target_type: 'phone',
                    target: '919847000011',
                    body: 'SUPER_SECRET_PRIVATE_BODY_TEXT',
                    expires_at: null,
                  },
                  {
                    uid: 'gap-2',
                    branch: 'pulikkal',
                    lease_token: 't2',
                    job: 'message',
                    target_type: 'phone',
                    target: '919847000022',
                    body: 'ANOTHER_SECRET_BODY_TEXT',
                    expires_at: null,
                  },
                ],
              },
            ],
          }),
        );
      }
      return Response.json({ ok: true });
    };

    const puller = new GatewayPuller(
      {
        apiBaseUrl: 'http://127.0.0.1:8787/api',
        gatewaySecret: 'secret',
        fetchImpl: fetchMock,
        sleepFn: async (ms) => {
          sleeps.push(ms);
        },
        randomFn: () => 0.5, // halfway between 10 and 20 -> 15s
      },
      { provider, journal, sessions, logger },
    );

    const fail1 = await puller.tick();
    const fail2 = await puller.tick();
    const fail3 = await puller.tick();
    expect(fail1.pollAfterMs).toBe(5000);
    expect(fail2.pollAfterMs).toBe(10000);
    expect(fail3.pollAfterMs).toBe(20000);
    expect(provider.state(1)).toEqual({ state: 'connected', phone: '919847000000' });

    apiOnline = true;
    const okTick = await puller.tick();
    expect(okTick.ok).toBe(true);
    expect(capturedMaxJobs).toBe(5);
    expect(sleeps).toEqual([15_000]);
    expect(puller.getNextFailureBackoffMs()).toBe(5000);

    // T-GW-08: Every line parses as JSON, no raw phone digits beyond 4, no body text.
    expect(maskPhone('919847000011')).toBe('***0011');
    for (const raw of logLines) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      expect(parsed.body).toBeUndefined();
      expect(raw).not.toContain('SUPER_SECRET_PRIVATE_BODY_TEXT');
      expect(raw).not.toContain('919847000011');
      expect(raw).not.toContain('919847000022');
    }

    journal.close();
  });

  it('T-GW-10 & T-WA-27: link timeout after 3 minutes and single-phone addToGroup interface', async () => {
    vi.useFakeTimers();
    try {
      let now = new Date('2026-12-20T04:30:00.000Z');
      const provider = new FakeWaProvider({ autoConnectDelayMs: null });
      const logger = createLogger('silent');
      const sessions = new SessionManager(provider, logger, [1], () => now);

      await sessions.applyOrder({
        sender_id: 1,
        desired: 'link',
        link_method: 'qr',
        link_phone: null,
        gap_min_s: 10,
        gap_max_s: 30,
        jobs: [],
      });

      let reports = sessions.buildReports();
      expect(reports[0]!.state).toBe('pairing');

      // Switching from QR to pairing code while already pairing restarts pairing cleanly.
      await sessions.applyOrder({
        sender_id: 1,
        desired: 'link',
        link_method: 'code',
        link_phone: '919847000123',
        gap_min_s: 10,
        gap_max_s: 30,
        jobs: [],
      });
      reports = sessions.buildReports();
      expect(reports[0]!.pairing_code).toBe('FAKE1234');
      expect(reports[0]!.qr).toBeUndefined();

      now = new Date(now.getTime() + 181_000);
      reports = sessions.buildReports();
      expect(reports[0]!.state).toBe('idle');
      expect(reports[0]!.error).toContain('timed out');

      // T-WA-27: FakeWaProvider satisfies WaProvider.addToGroup with one phone per call and groupMembers reads 10-digit numbers.
      provider.completePairing(1, '919847000000');
      provider.setPhoneRefusesGroupAdd('919847000055', true);
      const groupRef = { inviteLink: 'https://chat.whatsapp.com/BATCHDEC' };
      expect(await provider.addToGroup(1, groupRef, '919847000001')).toBe('added');
      expect(await provider.addToGroup(1, groupRef, '919847000001')).toBe('already_member');
      expect(await provider.groupMembers(1, groupRef)).toEqual(['9847000001']);
      await expect(
        provider.addToGroup(1, groupRef, '919847000055'),
      ).rejects.toMatchObject({ code: 'ADD_REFUSED' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('T-GW-09 & T-WA-27: puller executes check_members (success + NOT_GROUP_ADMIN) and single-student add_member jobs', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-gw-grp-'));
    const journal = new GatewayJournal(path.join(tmpDir, 'journal.sqlite'));
    const provider = new FakeWaProvider({
      initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
    });
    provider.setPhoneRefusesGroupAdd('919847000055', true);
    provider.setGroupMembers('https://chat.whatsapp.com/MDEC', ['919847000011', '9847000012']);
    provider.setGroupReadError('https://chat.whatsapp.com/BROKEN', 'NOT_GROUP_ADMIN');

    const logger = createLogger('silent');
    const sessions = new SessionManager(provider, logger, [1]);
    const acks: Array<{ uid: string; result: string; members?: string[]; add?: string; error_code?: string }> = [];

    let pullCount = 0;
    const puller = new GatewayPuller(
      {
        apiBaseUrl: 'http://127.0.0.1:8787/api',
        gatewaySecret: 'secret',
        sleepFn: async () => {},
        randomFn: () => 0,
      },
      {
        provider,
        journal,
        sessions,
        logger,
      },
    );

    const pullerAny = puller as unknown as { fetchImpl: typeof fetch };
    pullerAny.fetchImpl = async (url, init) => {
      const target = String(url);
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (target.endsWith('/gateway/pull')) {
        pullCount += 1;
        return Response.json(
          makePullResponse({
            senders: [
              {
                sender_id: 1,
                desired: 'idle',
                link_method: null,
                link_phone: null,
                gap_min_s: 3,
                gap_max_s: 3,
                jobs:
                  pullCount === 1
                    ? [
                        {
                          uid: 'grp-check-1',
                          branch: 'pulikkal',
                          lease_token: 'lease-c1',
                          job: 'check_members',
                          target_type: 'group',
                          target: 'none',
                          body: 'https://chat.whatsapp.com/MDEC',
                          expires_at: null,
                        },
                        {
                          uid: 'grp-check-bad',
                          branch: 'pulikkal',
                          lease_token: 'lease-c2',
                          job: 'check_members',
                          target_type: 'group',
                          target: 'none',
                          body: 'https://chat.whatsapp.com/BROKEN',
                          expires_at: null,
                        },
                        {
                          uid: 'grp-add-ok',
                          branch: 'pulikkal',
                          lease_token: 'lease-a1',
                          job: 'add_member',
                          target_type: 'phone',
                          target: '919847000001',
                          body: 'https://chat.whatsapp.com/MDEC',
                          expires_at: null,
                        },
                        {
                          uid: 'grp-add-refused',
                          branch: 'pulikkal',
                          lease_token: 'lease-a2',
                          job: 'add_member',
                          target_type: 'phone',
                          target: '919847000055',
                          body: 'https://chat.whatsapp.com/MDEC',
                          expires_at: null,
                        },
                      ]
                    : [],
              },
            ],
          }),
        );
      }
      acks.push(body);
      return Response.json({ ok: true });
    };

    await puller.tick();
    expect(acks).toHaveLength(4);
    expect(acks[0]).toMatchObject({
      uid: 'grp-check-1',
      result: 'sent',
      members: ['9847000011', '9847000012'],
    });
    expect(acks[1]).toMatchObject({
      uid: 'grp-check-bad',
      result: 'failed',
      error_code: 'NOT_GROUP_ADMIN',
    });
    expect(acks[2]).toMatchObject({ uid: 'grp-add-ok', result: 'sent', add: 'added' });
    expect(acks[3]).toMatchObject({
      uid: 'grp-add-refused',
      result: 'failed',
      error_code: 'ADD_REFUSED',
    });
    expect(provider.checkGroupCalls).toHaveLength(2);
    expect(provider.addGroupCalls).toHaveLength(2);
    expect(provider.addGroupCalls[0]!.phone).toBe('919847000001');

    // numberExists error inside add_member/message must be caught and acked, never aborting the tick.
    const errProvider = {
      state: provider.state.bind(provider),
      link: provider.link.bind(provider),
      logout: provider.logout.bind(provider),
      sendText: provider.sendText.bind(provider),
      sendDocument: provider.sendDocument.bind(provider),
      groupMembers: provider.groupMembers.bind(provider),
      addToGroup: provider.addToGroup.bind(provider),
      numberExists: async () => {
        const { ProviderError } = await import('../src/provider');
        throw new ProviderError('DISCONNECTED', 'Socket dropped during numberExists');
      },
    };
    const errAcks: unknown[] = [];
    let pulledErrOnce = false;
    const errNow = new Date('2026-12-20T04:30:00.000Z');
    const errPuller = new GatewayPuller(
      {
        apiBaseUrl: 'http://127.0.0.1:8787/api',
        gatewaySecret: 'test-secret',
        sleepFn: async () => {},
        nowFn: () => errNow,
        randomFn: () => 0,
      },
      { provider: errProvider, journal, sessions, logger },
    );
    (errPuller as unknown as { fetchImpl: typeof fetch }).fetchImpl = async (url, init) => {
      if (String(url).endsWith('/gateway/pull')) {
        const first = !pulledErrOnce;
        pulledErrOnce = true;
        return Response.json(
          makePullResponse({
            senders: [
              {
                sender_id: 1,
                desired: 'idle',
                link_method: null,
                link_phone: null,
                gap_min_s: 3,
                gap_max_s: 3,
                jobs: first
                  ? [
                      {
                        uid: 'err-add-1',
                        branch: 'pulikkal',
                        lease_token: 'lease-e1',
                        job: 'add_member',
                        target_type: 'phone',
                        target: '919847000077',
                        body: 'https://chat.whatsapp.com/MDEC',
                        expires_at: null,
                      },
                      {
                        uid: 'err-msg-1',
                        branch: 'pulikkal',
                        lease_token: 'lease-e2',
                        job: 'message',
                        target_type: 'phone',
                        target: '919847000078',
                        body: 'Test',
                        expires_at: null,
                      },
                    ]
                  : [],
              },
            ],
          }),
        );
      }
      errAcks.push(JSON.parse(String(init?.body ?? '{}')));
      return Response.json({ ok: true });
    };
    await errPuller.tick();
    expect(errAcks).toHaveLength(2);
    expect(errAcks[0]).toMatchObject({ uid: 'err-add-1', result: 'failed', error_code: 'DISCONNECTED' });
    expect(errAcks[1]).toMatchObject({ uid: 'err-msg-1', result: 'failed', error_code: 'DISCONNECTED' });

    journal.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('T-GW-13 restores every sender-N.sqlite in DATA_DIR even when SENDER_IDS is unset', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-gw-restore-'));
    fs.writeFileSync(path.join(tmpDir, 'sender-1.sqlite'), '');
    fs.writeFileSync(path.join(tmpDir, 'sender-2.sqlite'), '');
    fs.writeFileSync(path.join(tmpDir, 'other.sqlite'), '');
    fs.writeFileSync(path.join(tmpDir, 'sender-0.sqlite'), '');

    const openedDbPaths: string[] = [];
    const gw = startGatewayFromEnv(
      {
        GATEWAY_SECRET: 'test-secret',
        DATA_DIR: tmpDir,
        WA_PROVIDER: 'baileys',
      },
      {
        baileysOptions: {
          fetchVersion: async () => ({ version: [2, 3000, 0] as [number, number, number] }),
          openAuthState: async (dbPath) => {
            openedDbPaths.push(path.basename(dbPath));
            return {
              state: { creds: {} as never, keys: {} as never },
              saveCreds: async () => {},
              close: () => {},
            };
          },
          createSocket: () => ({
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
          }),
        },
      },
    );

    try {
      expect(gw.sessions.listTrackedIds()).toEqual([1, 2]);
      await vi.waitFor(() => {
        expect([...openedDbPaths].sort()).toEqual(['sender-1.sqlite', 'sender-2.sqlite']);
      });
    } finally {
      gw.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
