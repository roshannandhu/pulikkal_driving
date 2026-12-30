import {
  epGw01ResponseSchema,
  epGw02ResponseSchema,
  type gatewayJobSchema,
} from '@pulikkal/shared/schemas/gateway';
import { z } from 'zod';
import type { GatewayJournal } from './journal';
import type { GatewayLogger } from './logger';
import { ProviderError, type WaProvider } from './provider';
import type { GatewaySenderCommand, SessionManager } from './sessions';

type GatewayJob = z.infer<typeof gatewayJobSchema>;

export interface PullerConfig {
  apiBaseUrl: string;
  gatewaySecret: string;
  version?: string;
  maxJobs?: number;
  crashAfterSend?: boolean;
  fetchImpl?: typeof fetch;
  nowFn?: () => Date;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
  onCrashAfterSend?: () => never | void;
  /** D-134: how long the receipt PDF may take to arrive (15 s in production; tests shorten it). */
  mediaTimeoutMs?: number;
}

const API_BACKOFF_MIN_MS = 5_000;
const API_BACKOFF_MAX_MS = 60_000;
const MEDIA_TIMEOUT_MS = 15_000;
const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The body of a response, or null as soon as it passes `max` bytes (the rest is not read). */
async function readAtMost(res: Response, max: number): Promise<Uint8Array | null> {
  if (!res.body) {
    const all = new Uint8Array(await res.arrayBuffer());
    return all.byteLength > max ? null : all;
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

export class GatewayPuller {
  private readonly apiBaseUrl: string;
  private readonly gatewaySecret: string;
  private readonly version: string;
  private readonly maxJobs: number;
  private readonly crashAfterSend: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly nowFn: () => Date;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly randomFn: () => number;
  private readonly onCrashAfterSend: () => never | void;
  private readonly mediaTimeoutMs: number;
  private readonly provider: WaProvider;
  private readonly journal: GatewayJournal;
  private readonly sessions: SessionManager;
  private readonly logger: GatewayLogger;

  private apiFailureBackoffMs = API_BACKOFF_MIN_MS;
  private running = false;
  private stopping = false;
  private currentTick: Promise<unknown> = Promise.resolve();

  constructor(
    config: PullerConfig,
    deps: {
      provider: WaProvider;
      journal: GatewayJournal;
      sessions: SessionManager;
      logger: GatewayLogger;
    },
  ) {
    this.apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, '');
    this.gatewaySecret = config.gatewaySecret;
    this.version = config.version ?? '0.1.0';
    this.maxJobs = Math.min(10, Math.max(1, config.maxJobs ?? 5));
    this.crashAfterSend = Boolean(config.crashAfterSend);
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.nowFn = config.nowFn ?? (() => new Date());
    this.sleepFn = config.sleepFn ?? defaultSleep;
    this.randomFn = config.randomFn ?? Math.random;
    this.onCrashAfterSend =
      config.onCrashAfterSend ??
      (() => {
        process.exit(1);
      });
    this.mediaTimeoutMs = config.mediaTimeoutMs ?? MEDIA_TIMEOUT_MS;
    this.provider = deps.provider;
    this.journal = deps.journal;
    this.sessions = deps.sessions;
    this.logger = deps.logger;
  }

  getNextFailureBackoffMs(): number {
    return this.apiFailureBackoffMs;
  }

  private async postJson(path: string, body: unknown): Promise<unknown> {
    const res = await this.fetchImpl(`${this.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.gatewaySecret}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} on ${path}`);
    }
    return res.json();
  }

  private async sendAck(payload: {
    uid: string;
    branch: string;
    lease_token: string;
    result: 'sent' | 'failed';
    wa_message_id?: string;
    members?: string[];
    add?: 'added' | 'already_member';
    error_code?:
      | 'NOT_ON_WHATSAPP'
      | 'DISCONNECTED'
      | 'TIMEOUT'
      | 'REJECTED'
      | 'EXPIRED'
      | 'UNKNOWN'
      | 'ADD_REFUSED'
      | 'NOT_GROUP_ADMIN';
    error?: string;
  }): Promise<void> {
    const raw = await this.postJson('/gateway/ack', payload);
    epGw02ResponseSchema.parse(raw);
  }

  private pickGapSeconds(gapMinS: number, gapMaxS: number): number {
    const min = Math.max(0, Math.floor(gapMinS));
    const max = Math.max(min, Math.floor(gapMaxS));
    return min + Math.floor(this.randomFn() * (max - min + 1));
  }

  /**
   * Executes one pull + sequential job delivery + ack cycle.
   * Returns recommended wait milliseconds before the next pull.
   */
  async tick(): Promise<{ pollAfterMs: number; pulledJobs: number; ok: boolean }> {
    const now = this.nowFn();
    this.journal.pruneOldEntries(now);

    let pulledJobs = 0;
    let pollAfterMs = 15_000;

    try {
      const senderReports = this.sessions.buildReports();
      const rawPull = await this.postJson('/gateway/pull', {
        version: this.version,
        max_jobs: this.maxJobs,
        senders: senderReports,
      });
      const pull = epGw01ResponseSchema.parse(rawPull);
      this.apiFailureBackoffMs = API_BACKOFF_MIN_MS;
      pollAfterMs = pull.poll_after_s * 1000;

      for (const cmd of pull.senders) {
        await this.sessions.applyOrder(cmd);
        if (cmd.jobs.length > 0) {
          pulledJobs += cmd.jobs.length;
          await this.processSenderJobs(cmd);
        }
      }

      return { pollAfterMs, pulledJobs, ok: true };
    } catch (err) {
      const waitMs = this.apiFailureBackoffMs;
      this.logger.warn('pull.failed', {
        backoff_ms: waitMs,
        error: err instanceof Error ? err.message : String(err),
      });
      this.apiFailureBackoffMs = Math.min(API_BACKOFF_MAX_MS, this.apiFailureBackoffMs * 2);
      return { pollAfterMs: waitMs, pulledJobs, ok: false };
    }
  }

  private async processSenderJobs(cmd: GatewaySenderCommand): Promise<void> {
    this.sessions.setBusy(cmd.sender_id, true);
    try {
      for (let i = 0; i < cmd.jobs.length; i += 1) {
        const job = cmd.jobs[i]!;
        await this.executeOneJob(cmd.sender_id, job);
        // Shutting down: the job in hand is acked; the rest return to the queue with their lease.
        if (this.stopping) break;
        if (i + 1 < cmd.jobs.length) {
          const gapSec = this.pickGapSeconds(cmd.gap_min_s, cmd.gap_max_s);
          await this.sleepFn(gapSec * 1000);
        }
      }
    } finally {
      this.sessions.setBusy(cmd.sender_id, false);
    }
  }

  private async executeOneJob(senderId: number, job: GatewayJob): Promise<void> {
    const now = this.nowFn();

    // Check expiry before sending.
    if (job.expires_at && Date.parse(job.expires_at) <= now.getTime()) {
      this.logger.info('job.expired', { uid: job.uid, branch: job.branch });
      await this.sendAck({
        uid: job.uid,
        branch: job.branch,
        lease_token: job.lease_token,
        result: 'failed',
        error_code: 'EXPIRED',
        error: 'Message expired before send',
      });
      return;
    }

    // Check idempotent local journal before sending (T-GW-03).
    const existingSent = this.journal.getSent(job.uid);
    if (existingSent) {
      this.logger.info('job.journal_hit', { uid: job.uid, branch: job.branch });
      if (job.job === 'check_members') {
        let members: string[] = [];
        try {
          const parsed = JSON.parse(existingSent.wa_message_id);
          if (Array.isArray(parsed)) {
            members = parsed.filter((x): x is string => typeof x === 'string');
          }
        } catch {
          members = [];
        }
        await this.sendAck({
          uid: job.uid,
          branch: job.branch,
          lease_token: job.lease_token,
          result: 'sent',
          members,
        });
      } else if (job.job === 'add_member') {
        const add = existingSent.wa_message_id === 'already_member' ? 'already_member' : 'added';
        await this.sendAck({
          uid: job.uid,
          branch: job.branch,
          lease_token: job.lease_token,
          result: 'sent',
          add,
        });
      } else {
        await this.sendAck({
          uid: job.uid,
          branch: job.branch,
          lease_token: job.lease_token,
          result: 'sent',
          wa_message_id: existingSent.wa_message_id,
        });
      }
      return;
    }

    if (job.job === 'check_members') {
      try {
        const groupRef = job.body.startsWith('https://chat.whatsapp.com/')
          ? { inviteLink: job.body }
          : { jid: job.body };
        const members = await this.provider.groupMembers(senderId, groupRef);
        this.journal.recordSent(
          job.uid,
          job.branch,
          JSON.stringify(members),
          now.toISOString(),
        );
        this.logger.info('job.group_members_checked', {
          uid: job.uid,
          branch: job.branch,
          count: members.length,
        });
        if (this.crashAfterSend) {
          this.onCrashAfterSend();
          return;
        }
        await this.sendAck({
          uid: job.uid,
          branch: job.branch,
          lease_token: job.lease_token,
          result: 'sent',
          members,
        });
      } catch (err) {
        const code =
          err instanceof ProviderError &&
          (err.code === 'DISCONNECTED' ||
            err.code === 'TIMEOUT' ||
            err.code === 'REJECTED' ||
            err.code === 'NOT_GROUP_ADMIN')
            ? err.code
            : 'UNKNOWN';
        this.logger.warn('job.group_members_check_failed', {
          uid: job.uid,
          branch: job.branch,
          error_code: code,
        });
        await this.sendAck({
          uid: job.uid,
          branch: job.branch,
          lease_token: job.lease_token,
          result: 'failed',
          error_code: code,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    if (job.job === 'add_member') {
      try {
        const cached = this.journal.getCachedNumberExists(job.target, now);
        let exists = cached;
        if (exists === null) {
          exists = await this.provider.numberExists(senderId, job.target);
          if (exists) {
            this.journal.setCachedNumberExists(job.target, true, now);
          }
        }
        if (!exists) {
          this.logger.warn('job.not_on_whatsapp', {
            uid: job.uid,
            branch: job.branch,
            target: job.target,
          });
          await this.sendAck({
            uid: job.uid,
            branch: job.branch,
            lease_token: job.lease_token,
            result: 'failed',
            error_code: 'NOT_ON_WHATSAPP',
            error: 'Number is not on WhatsApp',
          });
          return;
        }

        const groupRef = job.body.startsWith('https://chat.whatsapp.com/')
          ? { inviteLink: job.body }
          : { jid: job.body };
        const addResult = await this.provider.addToGroup(senderId, groupRef, job.target);
        this.journal.recordSent(job.uid, job.branch, addResult, now.toISOString());
        this.logger.info('job.member_added', {
          uid: job.uid,
          branch: job.branch,
          target: job.target,
        });
        if (this.crashAfterSend) {
          this.onCrashAfterSend();
          return;
        }
        await this.sendAck({
          uid: job.uid,
          branch: job.branch,
          lease_token: job.lease_token,
          result: 'sent',
          add: addResult,
        });
      } catch (err) {
        let errorCode:
          | 'NOT_ON_WHATSAPP'
          | 'DISCONNECTED'
          | 'TIMEOUT'
          | 'REJECTED'
          | 'ADD_REFUSED'
          | 'NOT_GROUP_ADMIN'
          | 'UNKNOWN' = 'UNKNOWN';
        if (err instanceof ProviderError) {
          if (
            err.code === 'NOT_ON_WHATSAPP' ||
            err.code === 'DISCONNECTED' ||
            err.code === 'TIMEOUT' ||
            err.code === 'REJECTED' ||
            err.code === 'ADD_REFUSED' ||
            err.code === 'NOT_GROUP_ADMIN'
          ) {
            errorCode = err.code;
          }
        }
        this.logger.warn('job.member_add_failed', {
          uid: job.uid,
          branch: job.branch,
          target: job.target,
          error_code: errorCode,
        });
        await this.sendAck({
          uid: job.uid,
          branch: job.branch,
          lease_token: job.lease_token,
          result: 'failed',
          error_code: errorCode,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    try {
      // Verify phone number exists (with 30-day positive cache, T-GW-04).
      if (job.target_type === 'phone') {
        const cached = this.journal.getCachedNumberExists(job.target, now);
        let exists = cached;
        if (exists === null) {
          exists = await this.provider.numberExists(senderId, job.target);
          if (exists) {
            this.journal.setCachedNumberExists(job.target, true, now);
          }
        }
        if (!exists) {
          this.logger.warn('job.not_on_whatsapp', {
            uid: job.uid,
            branch: job.branch,
            target: job.target,
          });
          await this.sendAck({
            uid: job.uid,
            branch: job.branch,
            lease_token: job.lease_token,
            result: 'failed',
            error_code: 'NOT_ON_WHATSAPP',
            error: 'Number is not on WhatsApp',
          });
          return;
        }
      }

      // D-134, BR-WA-65: a receipt goes as a document with the text as its caption; a PDF that cannot be
      // fetched never holds the text back.
      const pdf =
        job.attachment && job.target_type === 'phone' ? await this.fetchAttachment(job, job.attachment.url) : null;
      const sent =
        pdf && job.attachment
          ? await this.provider.sendDocument(
              senderId,
              { type: 'phone', value: job.target },
              { bytes: pdf, fileName: job.attachment.filename, mimetype: 'application/pdf', caption: job.body },
            )
          : await this.provider.sendText(senderId, { type: job.target_type, value: job.target }, job.body);
      this.journal.recordSent(job.uid, job.branch, sent.messageId, now.toISOString());
      this.logger.info('job.sent', {
        uid: job.uid,
        branch: job.branch,
        target: job.target,
        wa_message_id: sent.messageId,
      });

      if (this.crashAfterSend) {
        this.onCrashAfterSend();
        return;
      }

      await this.sendAck({
        uid: job.uid,
        branch: job.branch,
        lease_token: job.lease_token,
        result: 'sent',
        wa_message_id: sent.messageId,
      });
    } catch (err) {
      let errorCode:
        | 'NOT_ON_WHATSAPP'
        | 'DISCONNECTED'
        | 'TIMEOUT'
        | 'REJECTED'
        | 'NOT_GROUP_ADMIN'
        | 'UNKNOWN' = 'UNKNOWN';
      if (err instanceof ProviderError) {
        if (
          err.code === 'NOT_ON_WHATSAPP' ||
          err.code === 'DISCONNECTED' ||
          err.code === 'TIMEOUT' ||
          err.code === 'REJECTED' ||
          err.code === 'NOT_GROUP_ADMIN'
        ) {
          errorCode = err.code;
        }
      }
      this.logger.warn('job.failed', {
        uid: job.uid,
        branch: job.branch,
        target: job.target,
        error_code: errorCode,
      });
      await this.sendAck({
        uid: job.uid,
        branch: job.branch,
        lease_token: job.lease_token,
        result: 'failed',
        error_code: errorCode,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * The receipt PDF of a job (EP-GW-05), or null after one log line with the reason: any status but 200,
   * more than the time-out, more than 2 MB, a body that is not a PDF, or an address on another host
   * (the secret is only ever sent to the API this gateway pulls from). The bytes are kept in memory only.
   */
  private async fetchAttachment(job: GatewayJob, url: string): Promise<Uint8Array | null> {
    const fail = (reason: string) => {
      this.logger.warn('job.attachment_failed', { uid: job.uid, branch: job.branch, reason });
      return null;
    };
    if (new URL(url).origin !== new URL(this.apiBaseUrl).origin) return fail('other host');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.mediaTimeoutMs);
    try {
      // D-139: no redirect is followed (the secret and the file stay with the API host), and the body is
      // read only up to 2 MB, also when no Content-Length is sent.
      const res = await this.fetchImpl(url, {
        headers: { Authorization: `Bearer ${this.gatewaySecret}` },
        signal: controller.signal,
        redirect: 'error',
      });
      if (res.status !== 200) return fail(`HTTP ${res.status}`);
      if (Number(res.headers.get('content-length') ?? 0) > MEDIA_MAX_BYTES) return fail('too large');
      const bytes = await readAtMost(res, MEDIA_MAX_BYTES);
      if (!bytes) return fail('too large');
      if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') return fail('not a PDF');
      return bytes;
    } catch {
      return fail(controller.signal.aborted ? 'timeout' : 'fetch error');
    } finally {
      clearTimeout(timer);
    }
  }

  async startLoop(): Promise<void> {
    this.running = true;
    while (this.running) {
      const tick = this.tick();
      this.currentTick = tick.catch(() => undefined);
      const res = await tick;
      if (!this.running) break;
      await this.sleepFn(res.pollAfterMs);
    }
  }

  stop(): void {
    this.running = false;
    this.stopping = true;
  }

  /** Resolves when the pull in progress (its job in hand and that job's ack) has finished. */
  whenIdle(): Promise<void> {
    return this.currentTick.then(() => undefined);
  }
}
