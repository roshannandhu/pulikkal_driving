import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ConnectionState, GroupMetadata } from 'baileys';
import { describe, expect, it, vi } from 'vitest';
import { BaileysWaProvider, RESTORING_ERROR, type BaileysSocketLike } from '../src/baileys-provider';
import { createLogger } from '../src/logger';

type EventMap = {
  'creds.update': () => Promise<void> | void;
  'connection.update': (update: Partial<ConnectionState>) => void;
  'groups.upsert': (groups: GroupMetadata[]) => void;
  'groups.update': (groups: Partial<GroupMetadata>[]) => void;
  'group-participants.update': (update: {
    id: string;
    participants: Array<{ id?: string } | string>;
    action: string;
  }) => void;
};

class MockBaileysSocket implements BaileysSocketLike {
  user: { id: string } | undefined = { id: '919847000000:1@s.whatsapp.net' };
  private readonly handlers = new Map<keyof EventMap, Array<(...args: unknown[]) => unknown>>();

  onWhatsAppResults = new Map<string, boolean>();
  pairingCodeValue = 'ABCD-EFGH';
  groupMetadataCalls = 0;
  groupStore = new Map<string, GroupMetadata>();
  participantUpdateStatus = '200';
  sendCalls: Array<{ jid: string; body: string; content: Parameters<BaileysSocketLike['sendMessage']>[1] }> = [];
  logoutCalls = 0;
  endCalls = 0;

  ev = {
    on: <K extends keyof EventMap>(event: K, listener: EventMap[K]) => {
      const list = this.handlers.get(event) ?? [];
      list.push(listener as (...args: unknown[]) => unknown);
      this.handlers.set(event, list);
    },
  };

  emit<K extends keyof EventMap>(event: K, ...args: Parameters<EventMap[K]>): void {
    for (const fn of this.handlers.get(event) ?? []) {
      void fn(...args);
    }
  }

  async requestPairingCode(_phoneNumber: string): Promise<string> {
    return this.pairingCodeValue;
  }

  async onWhatsApp(...jids: string[]) {
    return jids.map((jid) => ({
      exists: this.onWhatsAppResults.get(jid) ?? true,
      jid,
    }));
  }

  async sendMessage(jid: string, content: Parameters<BaileysSocketLike['sendMessage']>[1]) {
    this.sendCalls.push({ jid, body: 'text' in content ? content.text : content.caption, content });
    return { key: { id: `baileys-msg-${this.sendCalls.length}` } };
  }

  inviteCodes: string[] = [];

  async groupGetInviteInfo(code: string): Promise<GroupMetadata> {
    this.inviteCodes.push(code);
    // WhatsApp answers bad-request (400) when anything but the bare code is sent.
    if (/[?#/]/.test(code)) {
      throw Object.assign(new Error('bad-request'), { output: { statusCode: 400 } });
    }
    if (code === 'BADLINK') {
      throw Object.assign(new Error('item-not-found'), { output: { statusCode: 404 } });
    }
    const first = Array.from(this.groupStore.values())[0];
    if (!first) throw new Error(`Unknown invite ${code}`);
    return first;
  }

  async groupMetadata(jid: string): Promise<GroupMetadata> {
    this.groupMetadataCalls += 1;
    const found = this.groupStore.get(jid);
    if (!found) throw new Error(`Missing group ${jid}`);
    return found;
  }

  async groupParticipantsUpdate(_jid: string, participants: string[], _action: 'add') {
    return participants.map((jid) => ({
      status: this.participantUpdateStatus,
      jid,
    }));
  }

  async logout(): Promise<void> {
    this.logoutCalls += 1;
  }

  end(): void {
    this.endCalls += 1;
  }
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('BaileysWaProvider (T-GW-06)', () => {
  it('connects via QR and SQLite auth state, caches group metadata, sends text, and handles group adds', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-baileys-1-'));
    const sockets: MockBaileysSocket[] = [];

    const provider = new BaileysWaProvider({
      dataDir: tmpDir,
      logger: createLogger('silent'),
      fetchVersion: async () => ({ version: [2, 3000, 1] }),
      createSocket: () => {
        const sock = new MockBaileysSocket();
        sockets.push(sock);
        return sock;
      },
    });

    provider.link(1, { method: 'qr' });
    await vi.waitFor(() => expect(sockets).toHaveLength(1));

    const dbFile = path.join(tmpDir, 'sender-1.sqlite');
    expect(fs.existsSync(dbFile)).toBe(true);

    const sock = sockets[0]!;
    sock.emit('connection.update', { qr: 'qr-data-1' });
    await flushMicrotasks();
    expect(provider.state(1)).toEqual({ state: 'pairing', qr: 'qr-data-1' });

    sock.emit('connection.update', { connection: 'open' });
    await flushMicrotasks();
    expect(provider.state(1)).toEqual({ state: 'connected', phone: '919847000000' });

    const groupJid = '120363000000000001@g.us';
    const meta = {
      id: groupJid,
      subject: 'Pulikkal Boys Dec 2026',
      owner: sock.user?.id,
      participants: [
        { id: '919847000000@s.whatsapp.net', admin: 'superadmin' },
        { id: '919847000009@s.whatsapp.net', admin: null },
        { id: '77777777777777@lid', phoneNumber: '919847000010@s.whatsapp.net', admin: null },
        { id: '88888888888888@lid', admin: null }, // hidden phone -> skipped cleanly
      ],
    } as unknown as GroupMetadata;
    sock.groupStore.set(groupJid, meta);

    // groupMembers resolves invite link, fetches metadata once, returns 10-digit numbers without unresolved @lid.
    const members = await provider.groupMembers(1, {
      inviteLink: 'https://chat.whatsapp.com/INVITE12345',
    });
    expect(members.sort()).toEqual(['9847000000', '9847000009', '9847000010']);
    expect(sock.groupMetadataCalls).toBe(1);

    await expect(
      provider.groupMembers(1, { inviteLink: 'https://chat.whatsapp.com/BADLINK' }),
    ).rejects.toMatchObject({ code: 'NOT_GROUP_ADMIN' });

    await expect(
      provider.addToGroup(1, { inviteLink: 'https://chat.whatsapp.com/BADLINK' }, '9847000002'),
    ).rejects.toMatchObject({ code: 'NOT_GROUP_ADMIN' });

    const sent = await provider.sendText(1, { type: 'phone', value: '9847000001' }, 'Hello');
    expect(sent.messageId).toBe('baileys-msg-1');
    expect(sock.sendCalls[0]?.jid).toBe('919847000001@s.whatsapp.net');

    const sentGroup = await provider.sendText(
      1,
      { type: 'group', value: 'https://chat.whatsapp.com/INVITE12345' },
      'Batch notice',
    );
    expect(sentGroup.messageId).toBe('baileys-msg-2');
    expect(sock.sendCalls[1]?.jid).toBe(groupJid);

    // D-134, BR-WA-65: the receipt PDF goes as { document, fileName, mimetype, caption } to the phone.
    const pdf = Uint8Array.from([37, 80, 68, 70, 45, 49]);
    const sentDoc = await provider.sendDocument(
      1,
      { type: 'phone', value: '9847000001' },
      { bytes: pdf, fileName: 'Receipt-PLK-R-000001.pdf', mimetype: 'application/pdf', caption: 'രസീത് PLK-R-000001' },
    );
    expect(sentDoc.messageId).toBe('baileys-msg-3');
    expect(sock.sendCalls[2]).toEqual({
      jid: '919847000001@s.whatsapp.net',
      body: 'രസീത് PLK-R-000001',
      content: {
        document: Buffer.from(pdf),
        fileName: 'Receipt-PLK-R-000001.pdf',
        mimetype: 'application/pdf',
        caption: 'രസീത് PLK-R-000001',
      },
    });

    // groupCache was warmed by groupMembers -> addToGroup uses cachedGroupMetadata without re-fetching.
    const beforeCalls = sock.groupMetadataCalls;
    expect(await provider.addToGroup(1, { jid: groupJid }, '9847000002')).toBe('added');
    expect(sock.groupMetadataCalls).toBe(beforeCalls);

    sock.participantUpdateStatus = '409';
    expect(await provider.addToGroup(1, { jid: groupJid }, '9847000002')).toBe('already_member');

    sock.participantUpdateStatus = '403';
    await expect(
      provider.addToGroup(1, { jid: groupJid }, '9847000003'),
    ).rejects.toMatchObject({ code: 'ADD_REFUSED' });

    sock.onWhatsAppResults.set('919847000099@s.whatsapp.net', false);
    await expect(
      provider.addToGroup(1, { jid: groupJid }, '9847000099'),
    ).rejects.toMatchObject({ code: 'NOT_ON_WHATSAPP' });

    provider.close();
  });

  it('T-GW-06: applies disconnect rules (401 deletes SQLite store, 440/403/411 halt, 408/503 backoff, 515 immediate)', async () => {
    vi.useFakeTimers();
    try {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-baileys-disc-'));
      const sockets: MockBaileysSocket[] = [];

      const provider = new BaileysWaProvider({
        dataDir: tmpDir,
        logger: createLogger('silent'),
        fetchVersion: async () => ({ version: [2, 3000, 1] }),
        createSocket: () => {
          const sock = new MockBaileysSocket();
          sockets.push(sock);
          return sock;
        },
      });

      provider.link(1, { method: 'code', phone: '9847000000' });
      await vi.waitFor(() => expect(sockets).toHaveLength(1));

      sockets[0]!.emit('connection.update', { connection: 'connecting' });
      await flushMicrotasks();
      expect(provider.state(1)).toEqual({ state: 'pairing', pairing_code: 'ABCD-EFGH' });

      // 515 -> immediate reconnect (0 ms).
      sockets[0]!.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: Object.assign(new Error('restart'), { output: { statusCode: 515 } }), date: new Date() },
      });
      await vi.advanceTimersByTimeAsync(1);
      await vi.waitFor(() => expect(sockets).toHaveLength(2));

      // 408 -> reconnect backoff: 5s -> 15s -> 45s -> 120s.
      const boom = (code: number) =>
        Object.assign(new Error(`err ${code}`), { output: { statusCode: code } });

      sockets[1]!.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: boom(408), date: new Date() },
      });
      expect(provider.state(1)).toEqual({ state: 'disconnected', error: 'Disconnected (408)' });
      await vi.advanceTimersByTimeAsync(4999);
      expect(sockets).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(2);
      await vi.waitFor(() => expect(sockets).toHaveLength(3));

      sockets[2]!.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: boom(503), date: new Date() },
      });
      await vi.advanceTimersByTimeAsync(14999);
      expect(sockets).toHaveLength(3);
      await vi.advanceTimersByTimeAsync(2);
      await vi.waitFor(() => expect(sockets).toHaveLength(4));

      // Connected resets backoff counter.
      sockets[3]!.emit('connection.update', { connection: 'open' });
      await flushMicrotasks();
      expect(provider.state(1)).toEqual({ state: 'connected', phone: '919847000000' });

      // 440 -> replaced, stop and do NOT reconnect.
      sockets[3]!.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: boom(440), date: new Date() },
      });
      await vi.advanceTimersByTimeAsync(130_000);
      expect(sockets).toHaveLength(4);
      expect(provider.state(1)).toEqual({
        state: 'disconnected',
        error: 'Connection replaced (440)',
      });

      // 403 / 411 -> stop, do not reconnect.
      provider.link(2, { method: 'qr' });
      await vi.waitFor(() => expect(sockets).toHaveLength(5));
      sockets[4]!.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: boom(403), date: new Date() },
      });
      await vi.advanceTimersByTimeAsync(130_000);
      expect(sockets).toHaveLength(5);
      expect(provider.state(2)).toEqual({ state: 'disconnected', error: 'Disconnected (403)' });

      // 401 -> logged_out AND deletes SQLite auth DB!
      const dbPath1 = path.join(tmpDir, 'sender-1.sqlite');
      expect(fs.existsSync(dbPath1)).toBe(true);
      provider.link(1, { method: 'qr' });
      await vi.waitFor(() => expect(sockets).toHaveLength(6));
      sockets[5]!.emit('connection.update', {
        connection: 'close',
        lastDisconnect: { error: boom(401), date: new Date() },
      });
      await flushMicrotasks();
      expect(provider.state(1)).toEqual({ state: 'logged_out' });
      expect(fs.existsSync(dbPath1)).toBe(false);

      provider.close();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('restoring a saved session (T-GW-23, D-146)', () => {
  it('reports disconnected, never idle, while a saved session opens; a logout meanwhile removes it', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-baileys-restore-'));
    const dbFile = path.join(tmpDir, 'sender-1.sqlite');
    const sockets: MockBaileysSocket[] = [];
    const makeProvider = () =>
      new BaileysWaProvider({
        dataDir: tmpDir,
        logger: createLogger('silent'),
        fetchVersion: async () => ({ version: [2, 3000, 1] }),
        createSocket: () => {
          const sock = new MockBaileysSocket();
          sockets.push(sock);
          return sock;
        },
      });

    // A linked number leaves its saved session on disk.
    const first = makeProvider();
    first.link(1, { method: 'qr' });
    await vi.waitFor(() => expect(sockets).toHaveLength(1));
    sockets[0]!.emit('connection.update', { connection: 'open' });
    await flushMicrotasks();
    first.close();
    expect(fs.existsSync(dbFile)).toBe(true);

    // After a start the saved session is opening: disconnected, never idle, until it opens.
    const restarted = makeProvider();
    restarted.restoreSavedSessions([1]);
    expect(restarted.state(1)).toEqual({ state: 'disconnected', error: RESTORING_ERROR });
    await vi.waitFor(() => expect(sockets).toHaveLength(2));
    expect(restarted.state(1)).toEqual({ state: 'disconnected', error: RESTORING_ERROR });
    sockets[1]!.emit('connection.update', { connection: 'open' });
    await flushMicrotasks();
    expect(restarted.state(1)).toEqual({ state: 'connected', phone: '919847000000' });
    restarted.close();

    // A logout that arrives while the session is still opening removes it and leaves no socket.
    const again = makeProvider();
    again.restoreSavedSessions([1]);
    await vi.waitFor(() => expect(sockets).toHaveLength(3));
    await again.logout(1);
    expect(again.state(1)).toEqual({ state: 'idle' });
    expect(fs.existsSync(dbFile)).toBe(false);
    expect(sockets[2]!.endCalls).toBeGreaterThan(0);
    again.close();
  });
});

describe('invite link as WhatsApp copies it', () => {
  it('asks WhatsApp for the bare code when the pasted link ends with ?mode=...', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-baileys-link-'));
    const sockets: MockBaileysSocket[] = [];
    const provider = new BaileysWaProvider({
      dataDir: tmpDir,
      logger: createLogger('silent'),
      fetchVersion: async () => ({ version: [2, 3000, 1] }),
      createSocket: () => {
        const sock = new MockBaileysSocket();
        sockets.push(sock);
        return sock;
      },
    });
    provider.link(1, { method: 'qr' });
    await vi.waitFor(() => expect(sockets).toHaveLength(1));
    const sock = sockets[0]!;
    sock.emit('connection.update', { connection: 'open' });
    await flushMicrotasks();

    const jid = '120363000000000002@g.us';
    sock.groupStore.set(jid, {
      id: jid,
      subject: 'Pulikkal Boys Dec 2026',
      participants: [
        { id: '919847000000@s.whatsapp.net', admin: 'superadmin' },
        { id: '919847000009@s.whatsapp.net', admin: null },
      ],
    } as unknown as GroupMetadata);

    const dirty = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv?mode=ems_copy_t';
    expect(await provider.addToGroup(1, { inviteLink: dirty }, '9847000002')).toBe('added');
    expect((await provider.groupMembers(1, { inviteLink: `${dirty}#x/` })).sort()).toEqual([
      '9847000000',
      '9847000009',
    ]);
    expect(new Set(sock.inviteCodes)).toEqual(new Set(['AbCdEfGhIjKlMnOpQrStUv']));
    provider.close();
  });
});
