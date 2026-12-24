import type { gatewaySenderReportSchema, gatewaySenderCommandSchema } from '@pulikkal/shared/schemas/gateway';
import { z } from 'zod';
import type { GatewayLogger } from './logger';
import type { SenderState, WaProvider } from './provider';

export type GatewaySenderReport = z.infer<typeof gatewaySenderReportSchema>;
export type GatewaySenderCommand = z.infer<typeof gatewaySenderCommandSchema>;

const LINK_TIMEOUT_MS = 3 * 60_000;

interface ManagedSender {
  senderId: number;
  linkStartedAtMs: number | null;
  activeLinkKey: string | null;
  lastError: string | null;
  busy: boolean;
}

export class SessionManager {
  private readonly managed = new Map<number, ManagedSender>();
  private readonly provider: WaProvider;
  private readonly logger: GatewayLogger;
  private readonly nowFn: () => Date;

  constructor(
    provider: WaProvider,
    logger: GatewayLogger,
    initialSenderIds: number[] = [1],
    nowFn: () => Date = () => new Date(),
  ) {
    this.provider = provider;
    this.logger = logger;
    this.nowFn = nowFn;
    for (const id of initialSenderIds) {
      this.ensureTracked(id);
    }
  }

  ensureTracked(senderId: number): void {
    if (!this.managed.has(senderId)) {
      this.managed.set(senderId, {
        senderId,
        linkStartedAtMs: null,
        activeLinkKey: null,
        lastError: null,
        busy: false,
      });
    }
  }

  setBusy(senderId: number, busy: boolean): void {
    this.ensureTracked(senderId);
    this.managed.get(senderId)!.busy = busy;
  }

  listTrackedIds(): number[] {
    return Array.from(this.managed.keys()).sort((a, b) => a - b);
  }

  buildReports(): GatewaySenderReport[] {
    const reports: GatewaySenderReport[] = [];
    const currentMs = this.nowFn().getTime();

    for (const entry of this.managed.values()) {
      const state: SenderState = this.provider.state(entry.senderId);

      // T-GW-10: Check link timeout (3 minutes).
      if (state.state === 'pairing' && entry.linkStartedAtMs !== null) {
        if (currentMs - entry.linkStartedAtMs >= LINK_TIMEOUT_MS) {
          this.logger.warn('sender.link_timeout', { sender_id: entry.senderId });
          void this.provider.logout(entry.senderId);
          entry.linkStartedAtMs = null;
          entry.activeLinkKey = null;
          entry.lastError = 'Link timed out after 3 minutes';
          reports.push({
            sender_id: entry.senderId,
            state: 'idle',
            ready: false,
            error: entry.lastError,
          });
          continue;
        }
      }

      if (state.state === 'connected') {
        entry.linkStartedAtMs = null;
        entry.activeLinkKey = null;
        entry.lastError = null;
        reports.push({
          sender_id: entry.senderId,
          state: 'connected',
          ready: !entry.busy,
          phone: state.phone,
        });
      } else if (state.state === 'pairing') {
        reports.push({
          sender_id: entry.senderId,
          state: 'pairing',
          ready: false,
          ...(state.qr ? { qr: state.qr } : {}),
          ...(state.pairing_code ? { pairing_code: state.pairing_code } : {}),
        });
      } else if (state.state === 'disconnected') {
        reports.push({
          sender_id: entry.senderId,
          state: 'disconnected',
          ready: false,
          error: state.error,
        });
      } else if (state.state === 'logged_out') {
        entry.linkStartedAtMs = null;
        entry.activeLinkKey = null;
        reports.push({
          sender_id: entry.senderId,
          state: 'logged_out',
          ready: false,
        });
      } else {
        const err = state.error ?? entry.lastError ?? undefined;
        reports.push({
          sender_id: entry.senderId,
          state: 'idle',
          ready: false,
          ...(err ? { error: err } : {}),
        });
      }
    }

    return reports;
  }

  async applyOrder(cmd: GatewaySenderCommand): Promise<void> {
    this.ensureTracked(cmd.sender_id);
    const entry = this.managed.get(cmd.sender_id)!;
    const current = this.provider.state(cmd.sender_id);

    if (cmd.desired === 'link') {
      const requestedKey = `${cmd.link_method ?? 'qr'}:${cmd.link_phone ?? ''}`;
      if (current.state !== 'pairing' || entry.activeLinkKey !== requestedKey) {
        entry.lastError = null;
        entry.linkStartedAtMs = this.nowFn().getTime();
        entry.activeLinkKey = requestedKey;
        if (cmd.link_method === 'code' && cmd.link_phone) {
          this.logger.info('sender.link_start', {
            sender_id: cmd.sender_id,
            method: 'code',
            phone: cmd.link_phone,
          });
          this.provider.link(cmd.sender_id, { method: 'code', phone: cmd.link_phone });
        } else {
          this.logger.info('sender.link_start', {
            sender_id: cmd.sender_id,
            method: 'qr',
          });
          this.provider.link(cmd.sender_id, { method: 'qr' });
        }
      }
      return;
    }

    if (cmd.desired === 'logout') {
      if (current.state !== 'idle') {
        this.logger.info('sender.logout', { sender_id: cmd.sender_id });
        entry.linkStartedAtMs = null;
        entry.activeLinkKey = null;
        await this.provider.logout(cmd.sender_id);
      }
    }
  }
}
