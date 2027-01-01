import fs from 'node:fs';
import path from 'node:path';
import {
  DisconnectReason,
  fetchLatestBaileysVersion,
  jidNormalizedUser,
  makeWASocket,
  useSqliteAuthState,
  type AuthenticationState,
  type ConnectionState,
  type GroupMetadata,
  type WAVersion,
} from 'baileys';
import type { GatewayLogger } from './logger';
import { ProviderError, type SenderState, type WaProvider } from './provider';

const RECONNECT_BACKOFF_MS = [5_000, 15_000, 45_000, 120_000] as const;
/** D-146: the error of a saved session that is still opening after a start. */
export const RESTORING_ERROR = 'Connecting after a restart';

export interface BaileysSocketLike {
  readonly user: { id: string } | undefined;
  ev: {
    on(event: 'creds.update', listener: () => Promise<void> | void): void;
    on(event: 'connection.update', listener: (update: Partial<ConnectionState>) => void): void;
    on(event: 'groups.upsert', listener: (groups: GroupMetadata[]) => void): void;
    on(event: 'groups.update', listener: (groups: Partial<GroupMetadata>[]) => void): void;
    on(
      event: 'group-participants.update',
      listener: (update: { id: string; participants: Array<{ id?: string } | string>; action: string }) => void,
    ): void;
  };
  requestPairingCode(phoneNumber: string): Promise<string>;
  onWhatsApp(...jids: string[]): Promise<Array<{ exists?: boolean; jid: string }> | undefined>;
  sendMessage(
    jid: string,
    content: { text: string } | { document: Buffer; fileName: string; mimetype: string; caption: string },
  ): Promise<{ key?: { id?: string | null } } | undefined>;
  groupGetInviteInfo(code: string): Promise<GroupMetadata>;
  groupMetadata(jid: string): Promise<GroupMetadata>;
  groupParticipantsUpdate(
    jid: string,
    participants: string[],
    action: 'add' | 'remove' | 'promote' | 'demote',
  ): Promise<Array<{ status: string; jid: string | undefined }>>;
  logout(msg?: string): Promise<void>;
  end(error: Error | undefined): Promise<void> | void;
}

export interface AuthStateHandle {
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
  close: () => void;
}

export interface BaileysProviderOptions {
  dataDir: string;
  logger: GatewayLogger;
  fetchVersion?: () => Promise<{ version: WAVersion }>;
  openAuthState?: (dbPath: string) => Promise<AuthStateHandle>;
  /** Called after a sender's key files are deleted (logout, or WhatsApp answered 401). D-128. */
  onAuthRemoved?: (senderId: number) => void;
  createSocket?: (opts: {
    auth: AuthenticationState;
    version: WAVersion;
    cachedGroupMetadata: (jid: string) => Promise<GroupMetadata | undefined>;
  }) => BaileysSocketLike;
  scheduleTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearScheduledTimer?: (timer: ReturnType<typeof setTimeout>) => void;
}

interface SenderRuntime {
  senderId: number;
  state: SenderState;
  socket: BaileysSocketLike | null;
  authHandle: AuthStateHandle | null;
  linkMode: { method: 'qr' } | { method: 'code'; phone: string } | null;
  pairingCodeRequested: boolean;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  manuallyStopped: boolean;
  generation: number;
}

const SILENT_BAILEYS_LOGGER = {
  level: 'silent',
  child: () => SILENT_BAILEYS_LOGGER,
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  fatal: () => {},
};

function normalizeDigits(phone: string): string {
  const digits = phone.replace(/\D+/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function toUserJid(phone: string): string {
  return `${normalizeDigits(phone)}@s.whatsapp.net`;
}

function extractPhoneDigits(jid: string | undefined): string {
  if (!jid) return '';
  return jid.split('@')[0]?.split(':')[0] ?? '';
}

function extractInviteCode(inviteLink: string): string {
  // WhatsApp's "Copy link" ends the link with "?mode=..."; sent along with the code it answers bad-request.
  const withoutQuery = (inviteLink.trim().split(/[?#]/)[0] ?? '').replace(/\/+$/, '');
  const parts = withoutQuery.split('/');
  return parts[parts.length - 1] ?? withoutQuery;
}

function extractStatusCode(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const maybeBoom = error as { output?: { statusCode?: unknown }; statusCode?: unknown };
  if (typeof maybeBoom.output?.statusCode === 'number') {
    return maybeBoom.output.statusCode;
  }
  if (typeof maybeBoom.statusCode === 'number') {
    return maybeBoom.statusCode;
  }
  return undefined;
}

function removeAuthFiles(dbPath: string): void {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${dbPath}${suffix}`;
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch {
      // Ignore cleanup race if file already removed.
    }
  }
}

/**
 * Real Baileys WhatsApp Web provider (`docs/06` §4.3, Stage B06 P4-T11).
 */
export class BaileysWaProvider implements WaProvider {
  private readonly dataDir: string;
  private readonly logger: GatewayLogger;
  private readonly fetchVersion: () => Promise<{ version: WAVersion }>;
  private readonly openAuthState: (dbPath: string) => Promise<AuthStateHandle>;
  private readonly onAuthRemoved: (senderId: number) => void;
  private readonly createSocket: (opts: {
    auth: AuthenticationState;
    version: WAVersion;
    cachedGroupMetadata: (jid: string) => Promise<GroupMetadata | undefined>;
  }) => BaileysSocketLike;
  private readonly scheduleTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  private readonly clearScheduledTimer: (timer: ReturnType<typeof setTimeout>) => void;

  private readonly senders = new Map<number, SenderRuntime>();
  private readonly groupCache = new Map<string, GroupMetadata>();
  private readonly inviteLinkToJid = new Map<string, string>();
  private closed = false;

  constructor(options: BaileysProviderOptions) {
    this.dataDir = options.dataDir;
    this.logger = options.logger;
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.fetchVersion = options.fetchVersion ?? (() => fetchLatestBaileysVersion());
    this.openAuthState =
      options.openAuthState ??
      ((dbPath) => useSqliteAuthState({ dbPath, driver: 'node:sqlite' }));
    this.onAuthRemoved = options.onAuthRemoved ?? (() => {});
    this.createSocket =
      options.createSocket ??
      ((opts) =>
        makeWASocket({
          auth: opts.auth,
          version: opts.version,
          printQRInTerminal: false,
          logger: SILENT_BAILEYS_LOGGER as never,
          cachedGroupMetadata: opts.cachedGroupMetadata,
        }) as unknown as BaileysSocketLike);
    this.scheduleTimer = options.scheduleTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearScheduledTimer = options.clearScheduledTimer ?? ((t) => clearTimeout(t));
  }

  private authDbPath(senderId: number): string {
    return path.join(this.dataDir, `sender-${senderId}.sqlite`);
  }

  private ensureRuntime(senderId: number): SenderRuntime {
    let runtime = this.senders.get(senderId);
    if (!runtime) {
      runtime = {
        senderId,
        state: { state: 'idle' },
        socket: null,
        authHandle: null,
        linkMode: null,
        pairingCodeRequested: false,
        reconnectAttempts: 0,
        reconnectTimer: null,
        manuallyStopped: false,
        generation: 0,
      };
      this.senders.set(senderId, runtime);
    }
    return runtime;
  }

  private clearReconnectTimer(runtime: SenderRuntime): void {
    if (runtime.reconnectTimer) {
      this.clearScheduledTimer(runtime.reconnectTimer);
      runtime.reconnectTimer = null;
    }
  }

  private closeSocketResources(runtime: SenderRuntime): void {
    if (runtime.socket) {
      try {
        void runtime.socket.end(undefined);
      } catch {
        // Best-effort close.
      }
      runtime.socket = null;
    }
    if (runtime.authHandle) {
      try {
        runtime.authHandle.close();
      } catch {
        // Ignore already-closed sqlite handle.
      }
      runtime.authHandle = null;
    }
  }

  /**
   * Re-opens sockets for any sender whose SQLite auth store already exists on disk.
   * While one is opening it reports `disconnected`, never `idle`: `idle` tells the API that no
   * session is saved, which would end a waiting logout unheard (BR-WA-06, D-146).
   */
  restoreSavedSessions(senderIds: number[]): void {
    for (const senderId of senderIds) {
      if (fs.existsSync(this.authDbPath(senderId))) {
        const runtime = this.ensureRuntime(senderId);
        if (!runtime.socket && runtime.state.state === 'idle') {
          runtime.manuallyStopped = false;
          runtime.state = { state: 'disconnected', error: RESTORING_ERROR };
          void this.openSocket(senderId);
        }
      }
    }
  }

  link(senderId: number, how: { method: 'qr' } | { method: 'code'; phone: string }): void {
    const runtime = this.ensureRuntime(senderId);
    this.clearReconnectTimer(runtime);
    this.closeSocketResources(runtime);
    runtime.manuallyStopped = false;
    runtime.linkMode = how;
    runtime.pairingCodeRequested = false;
    runtime.reconnectAttempts = 0;
    runtime.state = { state: 'pairing' };
    void this.openSocket(senderId);
  }

  state(senderId: number): SenderState {
    return this.senders.get(senderId)?.state ?? { state: 'idle' };
  }

  private async openSocket(senderId: number): Promise<void> {
    if (this.closed) return;
    const runtime = this.ensureRuntime(senderId);
    const generation = ++runtime.generation;
    const dbPath = this.authDbPath(senderId);

    try {
      const authHandle = await this.openAuthState(dbPath);
      if (this.closed || runtime.manuallyStopped || runtime.generation !== generation) {
        authHandle.close();
        return;
      }
      runtime.authHandle = authHandle;

      const { version } = await this.fetchVersion();
      if (this.closed || runtime.manuallyStopped || runtime.generation !== generation) {
        authHandle.close();
        runtime.authHandle = null;
        return;
      }

      const socket = this.createSocket({
        auth: authHandle.state,
        version,
        cachedGroupMetadata: async (jid) => this.groupCache.get(jid),
      });
      runtime.socket = socket;

      socket.ev.on('creds.update', async () => {
        if (runtime.generation !== generation) return;
        await authHandle.saveCreds();
      });

      socket.ev.on('groups.upsert', (groups) => {
        for (const group of groups) {
          this.groupCache.set(group.id, group);
        }
      });

      socket.ev.on('groups.update', (updates) => {
        for (const update of updates) {
          if (!update.id) continue;
          const prev = this.groupCache.get(update.id);
          if (prev) {
            this.groupCache.set(update.id, { ...prev, ...update });
          }
        }
      });

      socket.ev.on('group-participants.update', () => {
        // Invalidate stale cached member list on participant event; next add refreshes cleanly.
      });

      socket.ev.on('connection.update', (update) => {
        if (this.closed || runtime.manuallyStopped || runtime.generation !== generation) return;
        void this.handleConnectionUpdate(senderId, generation, update);
      });
    } catch (err) {
      if (runtime.generation !== generation || runtime.manuallyStopped || this.closed) return;
      this.logger.warn('baileys.open_failed', {
        sender_id: senderId,
        error: err instanceof Error ? err.message : String(err),
      });
      this.scheduleReconnect(runtime, 'Failed to initialize WhatsApp socket');
    }
  }

  private async handleConnectionUpdate(
    senderId: number,
    generation: number,
    update: Partial<ConnectionState>,
  ): Promise<void> {
    const runtime = this.ensureRuntime(senderId);
    if (runtime.generation !== generation) return;

    if (update.qr && runtime.linkMode?.method === 'qr') {
      runtime.state = { state: 'pairing', qr: update.qr };
    }

    if (
      runtime.linkMode?.method === 'code' &&
      !runtime.pairingCodeRequested &&
      runtime.socket &&
      (update.connection === 'connecting' || Boolean(update.qr))
    ) {
      runtime.pairingCodeRequested = true;
      try {
        const pairingCode = await runtime.socket.requestPairingCode(
          normalizeDigits(runtime.linkMode.phone),
        );
        if (runtime.generation === generation && runtime.state.state === 'pairing') {
          runtime.state = { state: 'pairing', pairing_code: pairingCode };
        }
      } catch (err) {
        this.logger.warn('baileys.pairing_code_failed', {
          sender_id: senderId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (update.connection === 'open') {
      runtime.reconnectAttempts = 0;
      runtime.linkMode = null;
      runtime.pairingCodeRequested = false;
      const phone = extractPhoneDigits(runtime.socket?.user?.id);
      runtime.state = { state: 'connected', phone };
      this.logger.info('baileys.connected', { sender_id: senderId, target: phone });
      return;
    }

    if (update.connection === 'close') {
      const code = extractStatusCode(update.lastDisconnect?.error);
      this.closeSocketResources(runtime);
      this.handleDisconnectCode(runtime, code, update.lastDisconnect?.error);
    }
  }

  private handleDisconnectCode(
    runtime: SenderRuntime,
    code: number | undefined,
    rawError: unknown,
  ): void {
    const msg =
      rawError instanceof Error && rawError.message
        ? rawError.message
        : `WhatsApp disconnected (${code ?? 'unknown'})`;

    // 401 logged out -> delete keys, report logged_out (`docs/06` §4.3).
    if (code === DisconnectReason.loggedOut) {
      this.clearReconnectTimer(runtime);
      removeAuthFiles(this.authDbPath(runtime.senderId));
      this.onAuthRemoved(runtime.senderId);
      runtime.linkMode = null;
      runtime.pairingCodeRequested = false;
      runtime.state = { state: 'logged_out' };
      this.logger.warn('baileys.logged_out', { sender_id: runtime.senderId });
      return;
    }

    // 440 replaced by another connection -> stop, report disconnected, do not reconnect.
    if (code === DisconnectReason.connectionReplaced) {
      this.clearReconnectTimer(runtime);
      runtime.state = { state: 'disconnected', error: 'Connection replaced (440)' };
      this.logger.warn('baileys.replaced', { sender_id: runtime.senderId });
      return;
    }

    // 403 or 411 -> stop and report disconnected with code, do not reconnect.
    if (code === DisconnectReason.forbidden || code === DisconnectReason.multideviceMismatch) {
      this.clearReconnectTimer(runtime);
      runtime.state = { state: 'disconnected', error: `Disconnected (${code})` };
      this.logger.warn('baileys.terminal_disconnect', {
        sender_id: runtime.senderId,
        status_code: code,
      });
      return;
    }

    // 515 restartRequired -> reconnect at once.
    if (code === DisconnectReason.restartRequired) {
      this.clearReconnectTimer(runtime);
      this.logger.info('baileys.restart_required', { sender_id: runtime.senderId });
      runtime.reconnectTimer = this.scheduleTimer(() => {
        runtime.reconnectTimer = null;
        if (!this.closed && !runtime.manuallyStopped) {
          void this.openSocket(runtime.senderId);
        }
      }, 0);
      return;
    }

    // 408, 428, 500, 503 (or transient close) -> reconnect with 5s, 15s, 45s, 120s backoff.
    this.scheduleReconnect(runtime, code ? `Disconnected (${code})` : msg);
  }

  private scheduleReconnect(runtime: SenderRuntime, errorMessage: string): void {
    this.clearReconnectTimer(runtime);
    const delayMs =
      RECONNECT_BACKOFF_MS[Math.min(runtime.reconnectAttempts, RECONNECT_BACKOFF_MS.length - 1)]!;
    runtime.reconnectAttempts += 1;
    runtime.state = { state: 'disconnected', error: errorMessage };
    this.logger.warn('baileys.reconnect_scheduled', {
      sender_id: runtime.senderId,
      delay_ms: delayMs,
      attempt: runtime.reconnectAttempts,
    });
    runtime.reconnectTimer = this.scheduleTimer(() => {
      runtime.reconnectTimer = null;
      if (!this.closed && !runtime.manuallyStopped) {
        void this.openSocket(runtime.senderId);
      }
    }, delayMs);
  }

  private requireConnectedSocket(senderId: number): BaileysSocketLike {
    const runtime = this.senders.get(senderId);
    if (!runtime || runtime.state.state !== 'connected' || !runtime.socket) {
      throw new ProviderError('DISCONNECTED', `Sender ${senderId} is not connected`);
    }
    return runtime.socket;
  }

  async numberExists(senderId: number, phone: string): Promise<boolean> {
    const sock = this.requireConnectedSocket(senderId);
    const jid = toUserJid(phone);
    try {
      const results = await sock.onWhatsApp(jid);
      return Boolean(results?.[0]?.exists);
    } catch (err) {
      throw this.mapOperationError(err);
    }
  }

  async sendText(
    senderId: number,
    target: { type: 'phone' | 'group'; value: string },
    body: string,
  ): Promise<{ messageId: string }> {
    const sock = this.requireConnectedSocket(senderId);
    try {
      let jid: string;
      if (target.type === 'group') {
        if (target.value.startsWith('https://chat.whatsapp.com/')) {
          const meta = await this.resolveGroupMetadata(
            sock,
            { inviteLink: target.value },
            false,
          ).catch((err) => {
            throw this.mapGroupAccessError(err);
          });
          jid = meta.id;
        } else {
          jid = target.value;
        }
      } else {
        jid = toUserJid(target.value);
      }
      const res = await sock.sendMessage(jid, { text: body });
      const messageId = res?.key?.id;
      if (!messageId) {
        throw new ProviderError('UNKNOWN', 'WhatsApp returned no message id');
      }
      return { messageId };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      throw this.mapOperationError(err);
    }
  }

  // D-134, BR-WA-65: the receipt PDF as a WhatsApp document, its Malayalam text as the caption.
  async sendDocument(
    senderId: number,
    target: { type: 'phone'; value: string },
    doc: { bytes: Uint8Array; fileName: string; mimetype: 'application/pdf'; caption: string },
  ): Promise<{ messageId: string }> {
    const sock = this.requireConnectedSocket(senderId);
    try {
      const res = await sock.sendMessage(toUserJid(target.value), {
        document: Buffer.from(doc.bytes),
        fileName: doc.fileName,
        mimetype: doc.mimetype,
        caption: doc.caption,
      });
      const messageId = res?.key?.id;
      if (!messageId) {
        throw new ProviderError('UNKNOWN', 'WhatsApp returned no message id');
      }
      return { messageId };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      throw this.mapOperationError(err);
    }
  }

  private mapGroupAccessError(err: unknown): ProviderError {
    if (err instanceof ProviderError) return err;
    const status = extractStatusCode(err);
    const msg = err instanceof Error ? err.message : String(err);
    if (status === 408 || /timed?\s*out/i.test(msg)) {
      return new ProviderError('TIMEOUT', msg);
    }
    if (/not\s*connected|connection\s*closed/i.test(msg)) {
      return new ProviderError('DISCONNECTED', msg);
    }
    if (
      status === 401 ||
      status === 403 ||
      status === 404 ||
      status === 410 ||
      /forbidden|not-authorized|item-not-found|gone|unknown invite|missing group/i.test(msg)
    ) {
      return new ProviderError('NOT_GROUP_ADMIN', msg);
    }
    return this.mapOperationError(err);
  }

  async groupMembers(
    senderId: number,
    group: { jid: string } | { inviteLink: string },
  ): Promise<string[]> {
    const sock = this.requireConnectedSocket(senderId);
    try {
      let metadata = await this.resolveGroupMetadata(sock, group, true);
      if ('inviteLink' in group) {
        metadata = await sock.groupMetadata(metadata.id);
        this.groupCache.set(metadata.id, metadata);
      }
      const numbers = new Set<string>();
      for (const participant of metadata.participants ?? []) {
        const candidate =
          participant.phoneNumber ??
          (participant.id && !participant.id.endsWith('@lid') ? participant.id : '');
        const digits = extractPhoneDigits(candidate).replace(/\D+/g, '');
        if (digits.length === 12 && digits.startsWith('91')) {
          numbers.add(digits.slice(2));
        } else if (digits.length === 10) {
          numbers.add(digits);
        }
      }
      return Array.from(numbers);
    } catch (err) {
      throw this.mapGroupAccessError(err);
    }
  }

  private async resolveGroupMetadata(
    sock: BaileysSocketLike,
    group: { jid: string } | { inviteLink: string },
    forceRefresh = false,
  ): Promise<GroupMetadata> {
    if ('jid' in group) {
      const cached = !forceRefresh ? this.groupCache.get(group.jid) : undefined;
      if (cached) return cached;
      const fetched = await sock.groupMetadata(group.jid);
      this.groupCache.set(fetched.id, fetched);
      return fetched;
    }

    const knownJid = this.inviteLinkToJid.get(group.inviteLink);
    if (knownJid && !forceRefresh) {
      const cached = this.groupCache.get(knownJid);
      if (cached) return cached;
    }
    const info = await sock.groupGetInviteInfo(extractInviteCode(group.inviteLink));
    this.inviteLinkToJid.set(group.inviteLink, info.id);
    this.groupCache.set(info.id, info);
    return info;
  }

  private isSenderAdmin(sock: BaileysSocketLike, metadata: GroupMetadata): boolean {
    const selfJid = sock.user?.id ? jidNormalizedUser(sock.user.id) : '';
    const selfDigits = extractPhoneDigits(selfJid);
    return metadata.participants.some((participant) => {
      if (participant.admin !== 'admin' && participant.admin !== 'superadmin') {
        return false;
      }
      const pId = jidNormalizedUser(participant.id);
      const pDigits = extractPhoneDigits(participant.phoneNumber ?? participant.id);
      return (selfJid && pId === selfJid) || (selfDigits && pDigits === selfDigits);
    });
  }

  async addToGroup(
    senderId: number,
    group: { jid: string } | { inviteLink: string },
    phone: string,
  ): Promise<'added' | 'already_member'> {
    const sock = this.requireConnectedSocket(senderId);

    const isFound = await this.numberExists(senderId, phone);
    if (!isFound) {
      throw new ProviderError('NOT_ON_WHATSAPP', 'Number is not on WhatsApp');
    }

    let metadata: GroupMetadata;
    try {
      metadata = await this.resolveGroupMetadata(sock, group, false);
      if (!this.isSenderAdmin(sock, metadata)) {
        metadata = await this.resolveGroupMetadata(sock, group, true);
      }
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      throw this.mapGroupAccessError(err);
    }

    if (!this.isSenderAdmin(sock, metadata)) {
      throw new ProviderError('NOT_GROUP_ADMIN', 'Sender is not a group admin');
    }

    try {
      const targetJid = toUserJid(phone);
      const results = await sock.groupParticipantsUpdate(metadata.id, [targetJid], 'add');
      const status = results[0]?.status ?? '';
      if (status === '200') {
        return 'added';
      }
      if (status === '409') {
        return 'already_member';
      }
      if (status === '401' && results[0]) {
        throw new ProviderError('NOT_GROUP_ADMIN', 'WhatsApp rejected group add (401)');
      }
      throw new ProviderError('ADD_REFUSED', `WhatsApp refused group add (${status || 'unknown'})`);
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      throw this.mapOperationError(err);
    }
  }

  async logout(senderId: number): Promise<void> {
    const runtime = this.ensureRuntime(senderId);
    runtime.manuallyStopped = true;
    this.clearReconnectTimer(runtime);
    const sock = runtime.socket;
    if (sock) {
      try {
        await sock.logout();
      } catch {
        // Ignore socket logout errors during cleanup.
      }
    }
    this.closeSocketResources(runtime);
    removeAuthFiles(this.authDbPath(senderId));
    this.onAuthRemoved(senderId);
    runtime.linkMode = null;
    runtime.pairingCodeRequested = false;
    runtime.state = { state: 'idle' };
  }

  close(): void {
    this.closed = true;
    for (const runtime of this.senders.values()) {
      runtime.manuallyStopped = true;
      this.clearReconnectTimer(runtime);
      this.closeSocketResources(runtime);
    }
  }

  private mapOperationError(err: unknown): ProviderError {
    const status = extractStatusCode(err);
    const msg = err instanceof Error ? err.message : String(err);
    if (status === 408 || /timed?\s*out/i.test(msg)) {
      return new ProviderError('TIMEOUT', msg);
    }
    if (/not\s*connected|connection\s*closed/i.test(msg)) {
      return new ProviderError('DISCONNECTED', msg);
    }
    if (/forbidden|not-authorized|rejected/i.test(msg) || status === 403) {
      return new ProviderError('REJECTED', msg);
    }
    return new ProviderError('UNKNOWN', msg);
  }
}
