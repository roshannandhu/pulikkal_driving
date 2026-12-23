import {
  epAdm10ResponseSchema,
  epAdm11RequestSchema,
  epAdm13RequestSchema,
  epAdm14RequestSchema,
  epAdm16RequestSchema,
  epAdm16ResponseSchema,
  errorMessage,
  errorStatus,
  senderSchema,
  type EpAdm11Request,
  type EpAdm13Request,
  type EpAdm14Request,
  type EpAdm16Request,
  type Sender,
} from '@pulikkal/shared';
import type { StoredSender } from '../seed';
import { appendAdminAudit, type MockStore, toBranchRef } from '../store';
import { MockHttpError, type RouteEntry } from './types';

function parsePositiveId(raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { id: 'Invalid ID' },
    });
  }
  return Number(raw);
}

/**
 * Clock-based sender linking state machine (docs/17 §2.3 rule 4, zero timers):
 * - Seed's sender (not "Spare number"): reaches `connected` after 8 s.
 * - "Spare number": times out back to `unlinked` after 10 s.
 */
export function resolveSenderView(sender: StoredSender, store: MockStore): Sender {
  const now = store.clock();
  if (sender.status === 'pairing' && sender.link_started_at !== null) {
    const elapsedS = (now.getTime() - sender.link_started_at) / 1000;
    const isSpare = sender.label.toLowerCase().includes('spare');
    if (!isSpare && elapsedS >= 8) {
      sender.status = 'connected';
      sender.desired = 'idle';
      sender.phone = sender.phone ?? '919847000001';
      sender.qr_payload = null;
      sender.pairing_code = null;
      sender.link_expires_at = null;
      sender.connected_at = now.toISOString();
      sender.last_seen_at = now.toISOString();
      sender.last_error = null;
      sender.link_started_at = null;
    } else if (isSpare && elapsedS >= 10) {
      sender.status = 'unlinked';
      sender.desired = 'idle';
      sender.qr_payload = null;
      sender.pairing_code = null;
      sender.link_expires_at = null;
      sender.last_error = 'Link timed out';
      sender.link_started_at = null;
    }
  }

  const branches = store.central.branches
    .filter((b) => b.wa_sender_id === sender.id)
    .map(toBranchRef);

  const { link_started_at: _internal, ...publicSender } = sender;
  return {
    ...publicSender,
    branches,
  };
}

/** A new, unlinked sender with the default limits (BR-WA-01, docs/03 §2). */
export function newSender(store: MockStore, label: string): StoredSender {
  return {
    id: store.central.nextSenderId++,
    label,
    phone: null,
    status: 'unlinked',
    desired: 'idle',
    link_method: null,
    qr_payload: null,
    pairing_code: null,
    link_expires_at: null,
    last_seen_at: null,
    connected_at: null,
    last_error: null,
    per_hour: 30,
    per_day: 150,
    gap_min_s: 10,
    gap_max_s: 30,
    send_from_min: 480,
    send_to_min: 1260,
    autopause_failures: 5,
    consecutive_failures: 0,
    paused: false,
    paused_reason: null,
    sent_this_hour: 0,
    sent_today: 0,
    adds_per_day: 20,
    added_today: 0,
    branches: [],
    link_started_at: null,
  };
}

/** BR-WA-02, BR-WA-03: starts linking by QR or by code. Shared by EP-ADM-14 and EP-WA-13. */
export function beginLink(sender: StoredSender, req: EpAdm14Request, now: Date): void {
  sender.status = 'pairing';
  sender.desired = 'link';
  sender.link_method = req.method;
  sender.link_started_at = now.getTime();
  sender.link_expires_at = new Date(now.getTime() + 60_000).toISOString();
  sender.last_error = null;
  if (req.method === 'qr') {
    sender.qr_payload = `mock-wa-qr:${sender.id}:${now.getTime()}`;
    sender.pairing_code = null;
  } else {
    sender.qr_payload = null;
    sender.pairing_code = 'ABCD1234';
    if (req.phone) sender.phone = req.phone;
  }
}

function findSenderOrThrow(store: MockStore, id: number): StoredSender {
  const sender = store.central.senders.find((s) => s.id === id);
  if (!sender) {
    throw new MockHttpError({
      status: errorStatus('NOT_FOUND'),
      code: 'NOT_FOUND',
      message: errorMessage('NOT_FOUND'),
    });
  }
  return sender;
}

export const waAdminRoutes: RouteEntry[] = [
  {
    ep: 'EP-ADM-10',
    method: 'GET',
    path: '/api/admin/wa/senders',
    response: epAdm10ResponseSchema,
    run({ store }) {
      const items = store.central.senders.map((s) => resolveSenderView(s, store));
      return {
        items,
        gateway: {
          last_pull_at: store.clock().toISOString(),
          version: 'mock-1.0.0',
          online: true,
        },
      };
    },
  },
  {
    ep: 'EP-ADM-11',
    method: 'POST',
    path: '/api/admin/wa/senders',
    request: epAdm11RequestSchema,
    response: senderSchema,
    run({ body, store, user, client }) {
      const req = body as EpAdm11Request;
      const created = newSender(store, req.label);
      store.central.senders.push(created);

      appendAdminAudit({
        actor: user,
        action: 'wa.sender.create',
        entity: 'wa_senders',
        entity_id: created.id,
        summary: `Added WhatsApp number ${created.label}`,
        after: { label: created.label },
        client,
      });

      return resolveSenderView(created, store);
    },
  },
  {
    ep: 'EP-ADM-12',
    method: 'GET',
    path: '/api/admin/wa/senders/:id',
    response: senderSchema,
    run({ params, store }) {
      const sender = findSenderOrThrow(store, parsePositiveId(params.id));
      return resolveSenderView(sender, store);
    },
  },
  {
    ep: 'EP-ADM-13',
    method: 'PATCH',
    path: '/api/admin/wa/senders/:id',
    request: epAdm13RequestSchema,
    response: senderSchema,
    run({ params, body, store, user, client }) {
      const sender = findSenderOrThrow(store, parsePositiveId(params.id));
      const req = body as EpAdm13Request;

      if (req.label !== undefined) sender.label = req.label;
      if (req.per_hour !== undefined) sender.per_hour = req.per_hour;
      if (req.per_day !== undefined) sender.per_day = req.per_day;
      if (req.adds_per_day !== undefined) sender.adds_per_day = req.adds_per_day;
      if (req.gap_min_s !== undefined) sender.gap_min_s = req.gap_min_s;
      if (req.gap_max_s !== undefined) sender.gap_max_s = req.gap_max_s;
      if (req.send_from_min !== undefined) sender.send_from_min = req.send_from_min;
      if (req.send_to_min !== undefined) sender.send_to_min = req.send_to_min;
      if (req.autopause_failures !== undefined) sender.autopause_failures = req.autopause_failures;

      if (req.paused === true) {
        sender.paused = true;
        sender.paused_reason = 'manual';
      } else if (req.paused === false) {
        sender.paused = false;
        sender.paused_reason = null;
        sender.consecutive_failures = 0;
      }

      appendAdminAudit({
        actor: user,
        action: 'wa.sender.update',
        entity: 'wa_senders',
        entity_id: sender.id,
        summary: `Updated WhatsApp number ${sender.label}`,
        after: req as Record<string, unknown>,
        client,
      });

      return resolveSenderView(sender, store);
    },
  },
  {
    ep: 'EP-ADM-14',
    method: 'POST',
    path: '/api/admin/wa/senders/:id/link',
    request: epAdm14RequestSchema,
    response: senderSchema,
    run({ params, body, store }) {
      const sender = findSenderOrThrow(store, parsePositiveId(params.id));
      const req = body as EpAdm14Request;
      beginLink(sender, req, store.clock());

      return resolveSenderView(sender, store);
    },
  },
  {
    ep: 'EP-ADM-15',
    method: 'POST',
    path: '/api/admin/wa/senders/:id/logout',
    response: senderSchema,
    run({ params, store, user, client }) {
      const sender = findSenderOrThrow(store, parsePositiveId(params.id));
      sender.status = 'unlinked';
      sender.desired = 'idle';
      sender.phone = null;
      sender.qr_payload = null;
      sender.pairing_code = null;
      sender.link_expires_at = null;
      sender.link_started_at = null;

      appendAdminAudit({
        actor: user,
        action: 'wa.sender.logout',
        entity: 'wa_senders',
        entity_id: sender.id,
        summary: `Logged out WhatsApp number ${sender.label}`,
        client,
      });

      return resolveSenderView(sender, store);
    },
  },
  {
    ep: 'EP-ADM-16',
    method: 'POST',
    path: '/api/admin/wa/pause-all',
    request: epAdm16RequestSchema,
    response: epAdm16ResponseSchema,
    run({ body, store, user, client }) {
      const req = body as EpAdm16Request;
      for (const sender of store.central.senders) {
        if (req.paused) {
          sender.paused = true;
          if (!sender.paused_reason) sender.paused_reason = 'manual';
        } else if (sender.paused_reason === 'manual') {
          sender.paused = false;
          sender.paused_reason = null;
          sender.consecutive_failures = 0;
        }
      }

      appendAdminAudit({
        actor: user,
        action: req.paused ? 'wa.pause_all' : 'wa.resume_all',
        entity: 'wa_senders',
        entity_id: null,
        summary: req.paused ? 'Paused all WhatsApp sending' : 'Resumed all manually paused senders',
        client,
      });

      return {
        items: store.central.senders.map((s) => resolveSenderView(s, store)),
      };
    },
  },
  {
    ep: 'EP-ADM-17',
    method: 'DELETE',
    path: '/api/admin/wa/senders/:id',
    status: 204,
    run({ params, store, user, client }) {
      const id = parsePositiveId(params.id);
      const idx = store.central.senders.findIndex((s) => s.id === id);
      if (idx === -1) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const [removed] = store.central.senders.splice(idx, 1);
      appendAdminAudit({
        actor: user,
        action: 'wa.sender.delete',
        entity: 'wa_senders',
        entity_id: removed.id,
        summary: `Deleted WhatsApp number ${removed.label}`,
        client,
      });
      return null;
    },
  },
];
