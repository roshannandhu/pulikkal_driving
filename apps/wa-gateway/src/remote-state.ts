import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  GATEWAY_STATE_MAX_ROWS,
  epGw03ResponseSchema,
  epGw04ResponseSchema,
} from '@pulikkal/shared/schemas/gateway';
import { BufferJSON, type SignalDataSet } from 'baileys';
import type { AuthStateHandle } from './baileys-provider';
import type { GatewayLogger } from './logger';

/**
 * Mirror of each sender's Baileys auth state in the central database, for a host whose disk
 * does not last (D-128, `docs/06` §4.3). The local `sender-{id}.sqlite` stays the working store;
 * this class copies every changed row to the API as ciphertext and rebuilds the files at start.
 */

const CREDS_TYPE = 'creds';
const CREDS_ID = 'creds';
const MAX_REQUEST_CHARS = 900_000;
const SENDER_FILE_RE = /sender-([1-9]\d*)\.sqlite$/;

export function parseStateKey(raw: string | undefined): Buffer {
  const key = Buffer.from(raw ?? '', 'base64');
  if (key.length !== 32) {
    throw new Error('GATEWAY_STATE_KEY must be 32 random bytes in base64 when STATE_STORE=api');
  }
  return key;
}

/** AES-256-GCM; output is base64 of iv(12) | tag(16) | ciphertext. `aad` binds a value to its row. */
export function encryptValue(key: Buffer, aad: string, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

export function decryptValue(key: Buffer, aad: string, value: string): string {
  const raw = Buffer.from(value, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

export function senderIdFromDbPath(dbPath: string): number {
  const match = SENDER_FILE_RE.exec(dbPath);
  if (!match) throw new Error(`Not a sender auth file: ${path.basename(dbPath)}`);
  return Number(match[1]);
}

const rowKey = (type: string, id: string) => `${type}\u0000${id}`;
const splitRowKey = (key: string) => {
  const at = key.indexOf('\u0000');
  return { type: key.slice(0, at), id: key.slice(at + 1) };
};
const aadFor = (senderId: number, type: string, id: string) => `${senderId}:${type}:${id}`;

interface Pending {
  clear: boolean;
  /** row key -> plaintext JSON, or null for a delete */
  rows: Map<string, string | null>;
}

export interface RemoteStateConfig {
  apiBaseUrl: string;
  gatewaySecret: string;
  stateKey: Buffer;
  logger: GatewayLogger;
  fetchImpl?: typeof fetch;
  flushDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

export class RemoteState {
  private readonly apiBaseUrl: string;
  private readonly gatewaySecret: string;
  private readonly stateKey: Buffer;
  private readonly logger: GatewayLogger;
  private readonly fetchImpl: typeof fetch;
  private readonly flushDelayMs: number;
  private readonly sleepFn: (ms: number) => Promise<void>;

  private readonly pending = new Map<number, Pending>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private flushing: Promise<void> = Promise.resolve();

  constructor(config: RemoteStateConfig) {
    this.apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, '');
    this.gatewaySecret = config.gatewaySecret;
    this.stateKey = config.stateKey;
    this.logger = config.logger;
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.flushDelayMs = config.flushDelayMs ?? 5_000;
    this.sleepFn = config.sleepFn ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  private async request(method: 'GET' | 'PUT', pathName: string, body?: unknown): Promise<unknown> {
    const res = await this.fetchImpl(`${this.apiBaseUrl}${pathName}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.gatewaySecret}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} on ${pathName}`);
    return res.json();
  }

  /**
   * Rebuilds `sender-{id}.sqlite` for every sender that has stored rows and no local file.
   * A sender whose rows cannot be decrypted is left out (treated as never linked).
   * Returns the sender IDs rebuilt. Throws when the API cannot be reached.
   */
  async hydrate(
    dataDir: string,
    openAuthState: (dbPath: string) => Promise<AuthStateHandle>,
  ): Promise<number[]> {
    const state = epGw03ResponseSchema.parse(await this.request('GET', '/gateway/state'));
    fs.mkdirSync(dataDir, { recursive: true });
    const rebuilt: number[] = [];

    for (const sender of state.senders) {
      const dbPath = path.join(dataDir, `sender-${sender.sender_id}.sqlite`);
      if (fs.existsSync(dbPath)) continue; // the disk survived this restart; it is the newer copy

      let creds: unknown;
      const keys: Record<string, Record<string, unknown>> = {};
      try {
        for (const row of sender.rows) {
          const plain = decryptValue(this.stateKey, aadFor(sender.sender_id, row.type, row.id), row.value);
          const value: unknown = JSON.parse(plain, BufferJSON.reviver);
          if (row.type === CREDS_TYPE && row.id === CREDS_ID) creds = value;
          else (keys[row.type] ??= {})[row.id] = value;
        }
      } catch {
        this.logger.error('state.decrypt_failed', { sender_id: sender.sender_id });
        continue;
      }
      if (!creds) continue;

      const handle = await openAuthState(dbPath);
      try {
        await handle.state.keys.set(keys as SignalDataSet);
        Object.assign(handle.state.creds, creds);
        await handle.saveCreds();
      } finally {
        handle.close();
      }
      rebuilt.push(sender.sender_id);
    }

    this.logger.info('state.hydrated', { senders: rebuilt });
    return rebuilt;
  }

  /** `hydrate`, retried until the API answers: without the keys the gateway must not report "unlinked". */
  async hydrateWithRetry(
    dataDir: string,
    openAuthState: (dbPath: string) => Promise<AuthStateHandle>,
    shouldStop: () => boolean = () => false,
  ): Promise<number[]> {
    let waitMs = 5_000;
    for (;;) {
      try {
        return await this.hydrate(dataDir, openAuthState);
      } catch (err) {
        if (shouldStop()) return [];
        this.logger.warn('state.hydrate_failed', {
          backoff_ms: waitMs,
          error: err instanceof Error ? err.message : String(err),
        });
        await this.sleepFn(waitMs);
        waitMs = Math.min(60_000, waitMs * 2);
      }
    }
  }

  private pendingFor(senderId: number): Pending {
    let entry = this.pending.get(senderId);
    if (!entry) {
      entry = { clear: false, rows: new Map() };
      this.pending.set(senderId, entry);
    }
    return entry;
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.flushDelayMs);
    this.timer.unref?.();
  }

  /** Wraps a sender's auth handle so that every write is also queued for upload. */
  wrap(senderId: number, handle: AuthStateHandle): AuthStateHandle {
    const inner = handle.state.keys;
    const markCreds = () => {
      this.pendingFor(senderId).rows.set(
        rowKey(CREDS_TYPE, CREDS_ID),
        JSON.stringify(handle.state.creds, BufferJSON.replacer),
      );
      this.schedule();
    };

    return {
      state: {
        creds: handle.state.creds,
        keys: {
          ...inner,
          get: (type, ids) => inner.get(type, ids),
          set: async (data) => {
            await inner.set(data);
            const rows = this.pendingFor(senderId).rows;
            for (const [type, bucket] of Object.entries(data)) {
              for (const [id, value] of Object.entries(bucket ?? {})) {
                rows.set(
                  rowKey(type, id),
                  value === null || value === undefined ? null : JSON.stringify(value, BufferJSON.replacer),
                );
              }
            }
            this.schedule();
          },
          clear: async () => {
            await inner.clear?.();
            const entry = this.pendingFor(senderId);
            entry.clear = true;
            entry.rows.clear();
            markCreds(); // clear wipes the creds row too; it still exists locally
          },
        },
      },
      saveCreds: async () => {
        await handle.saveCreds();
        markCreds();
      },
      close: () => handle.close(),
    };
  }

  /** The sender was logged out (or WhatsApp answered 401): drop its stored rows. */
  clearSender(senderId: number): void {
    const entry = this.pendingFor(senderId);
    entry.clear = true;
    entry.rows.clear();
    void this.flush();
  }

  /** Uploads everything queued. Never throws; what could not be sent stays queued for the next flush. */
  flush(): Promise<void> {
    this.flushing = this.flushing.then(() => this.flushNow());
    return this.flushing;
  }

  private async flushNow(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    for (const senderId of Array.from(this.pending.keys())) {
      const batch = this.pending.get(senderId)!;
      this.pending.delete(senderId);

      const todo = Array.from(batch.rows.entries());
      let clear = batch.clear;
      try {
        if (clear && todo.length === 0) {
          await this.put(senderId, { clear: true, set: [], delete: [] });
          clear = false;
        }
        while (todo.length > 0) {
          const set: Array<{ type: string; id: string; value: string }> = [];
          const del: Array<{ type: string; id: string }> = [];
          let chars = 0;
          let taken = 0;
          for (const [key, plain] of todo) {
            const { type, id } = splitRowKey(key);
            if (plain === null) {
              if (del.length >= GATEWAY_STATE_MAX_ROWS) break;
              del.push({ type, id });
            } else {
              if (set.length >= GATEWAY_STATE_MAX_ROWS) break;
              const value = encryptValue(this.stateKey, aadFor(senderId, type, id), plain);
              if (set.length > 0 && chars + value.length > MAX_REQUEST_CHARS) break;
              chars += value.length;
              set.push({ type, id, value });
            }
            taken += 1;
          }
          await this.put(senderId, { ...(clear ? { clear: true } : {}), set, delete: del });
          clear = false;
          todo.splice(0, taken);
        }
      } catch (err) {
        // Put back what was not sent, under anything newer queued meanwhile.
        const newer = this.pending.get(senderId);
        if (!newer?.clear) {
          const entry = this.pendingFor(senderId);
          entry.clear = entry.clear || clear;
          for (const [key, plain] of todo) {
            if (!entry.rows.has(key)) entry.rows.set(key, plain);
          }
        }
        this.logger.warn('state.flush_failed', {
          sender_id: senderId,
          error: err instanceof Error ? err.message : String(err),
        });
        this.schedule();
      }
    }
  }

  private async put(senderId: number, body: unknown): Promise<void> {
    epGw04ResponseSchema.parse(await this.request('PUT', `/gateway/state/${senderId}`, body));
  }
}
