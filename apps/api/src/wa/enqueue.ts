import { formatTemplateValues, renderTemplate, type TemplateValueInput } from '@pulikkal/shared/templates';
import type { MessageResult, WaTemplateKind } from '@pulikkal/shared/types';
import { uid } from '../lib/ids';
import { now, nowISO } from '../lib/time';

const HOUR_MS = 3_600_000;

export const CODE_TOKEN = '§CODE§';
export const RECEIPT_TOKEN = '§RECEIPT§';

interface TemplatePolicy {
  priority: number;
  lifetimeMs: number;
}

const TEMPLATE_POLICY: Record<WaTemplateKind, TemplatePolicy> = {
  payment_received: { priority: 1, lifetimeMs: 48 * HOUR_MS },
  payment_cancelled: { priority: 1, lifetimeMs: 48 * HOUR_MS },
  refund_issued: { priority: 1, lifetimeMs: 48 * HOUR_MS },
  welcome: { priority: 2, lifetimeMs: 48 * HOUR_MS },
  group_invite: { priority: 2, lifetimeMs: 72 * HOUR_MS },
  extra_classes: { priority: 2, lifetimeMs: 48 * HOUR_MS },
  learners_test_reminder: { priority: 3, lifetimeMs: 24 * HOUR_MS },
  driving_test_reminder: { priority: 3, lifetimeMs: 24 * HOUR_MS },
  safety_class_reminder: { priority: 3, lifetimeMs: 24 * HOUR_MS },
  safety_class_changed: { priority: 3, lifetimeMs: 24 * HOUR_MS },
  safety_class_cancelled: { priority: 3, lifetimeMs: 24 * HOUR_MS },
  fee_reminder: { priority: 4, lifetimeMs: 36 * HOUR_MS },
};

export function toWhatsAppPhoneTarget(whatsapp: string): string {
  const digits = whatsapp.replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export interface EnqueueStudentTarget {
  id?: number | null;
  uid?: string | null;
  name: string;
  code?: string | null;
  whatsapp: string;
  wa_blocked: number | boolean;
  wa_invalid: number | boolean;
}

export interface EnqueueOptions {
  d1: D1Database;
  waSenderId: number | null;
  kind: WaTemplateKind;
  student: EnqueueStudentTarget;
  values: TemplateValueInput;
  dedupeKey: string;
  actor: { id: number | null; name: string | null };
  relatedType?: string | null;
  relatedId?: number | null;
  paymentUid?: string | null;
  expiresAt?: string | null;
  sendAfter?: string | null;
  at?: string;
  templateOverride?: { body: string; enabled: number } | null;
}

export interface EnqueuePrepared {
  result: MessageResult;
  outboxUid: string | null;
  statement: D1PreparedStatement | null;
}

/**
 * Only function in the API allowed to insert rows into `wa_outbox` (docs/06 §3, BR-WA-10).
 * Prepares an `INSERT OR IGNORE INTO wa_outbox` statement for the caller's single `d1.batch()`,
 * supporting in-batch SQL replacement of `§CODE§` and `§RECEIPT§` tokens.
 */
export async function prepareEnqueue(opts: EnqueueOptions): Promise<EnqueuePrepared> {
  if (opts.waSenderId === null) {
    return { result: 'no_sender', outboxUid: null, statement: null };
  }

  const tpl =
    opts.templateOverride !== undefined
      ? opts.templateOverride
      : await opts.d1
          .prepare('SELECT body, enabled FROM wa_templates WHERE kind = ?1')
          .bind(opts.kind)
          .first<{ body: string; enabled: number }>();

  if (!tpl || tpl.enabled !== 1) {
    return { result: 'off', outboxUid: null, statement: null };
  }

  if (opts.student.wa_blocked === 1 || opts.student.wa_blocked === true) {
    return { result: 'blocked', outboxUid: null, statement: null };
  }
  if (opts.student.wa_invalid === 1 || opts.student.wa_invalid === true) {
    return { result: 'invalid_number', outboxUid: null, statement: null };
  }

  const baseNow = opts.at ? new Date(opts.at) : now();
  const at = opts.at ?? nowISO();
  const policy = TEMPLATE_POLICY[opts.kind];
  const expiresAt = opts.expiresAt ?? new Date(baseNow.getTime() + policy.lifetimeMs).toISOString();
  const sendAfter = opts.sendAfter ?? at;

  const formattedValues = formatTemplateValues({
    ...opts.values,
    student_name: opts.values.student_name ?? opts.student.name,
    student_code: opts.values.student_code ?? opts.student.code ?? CODE_TOKEN,
  });
  if (opts.values.student_code === CODE_TOKEN || opts.student.code === CODE_TOKEN) {
    formattedValues.student_code = CODE_TOKEN;
  }
  if (opts.values.receipt_no === RECEIPT_TOKEN) {
    formattedValues.receipt_no = RECEIPT_TOKEN;
  }

  const renderedBody = renderTemplate(tpl.body, formattedValues);
  const outboxUid = uid();
  const target = toWhatsAppPhoneTarget(opts.student.whatsapp);

  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        ?1, 'message', ?2, 'phone', ?3,
        COALESCE(?4, (SELECT id FROM students WHERE uid = ?14)),
        REPLACE(
          REPLACE(?5, ?17, COALESCE((SELECT code FROM students WHERE uid = ?14), '')),
          ?18,
          COALESCE((SELECT receipt_no FROM payments WHERE uid = ?15), '')
        ),
        ?6, ?7, ?8, 'pending', 0, ?9, ?10,
        COALESCE(
          ?11,
          CASE
            WHEN ?10 = 'student' THEN (SELECT id FROM students WHERE uid = ?14)
            WHEN ?10 = 'payment' THEN (SELECT id FROM payments WHERE uid = ?15)
            ELSE NULL
          END
        ),
        ?12, ?13, ?16
      )`,
    )
    .bind(
      outboxUid, // 1
      opts.kind, // 2
      target, // 3
      opts.student.id ?? null, // 4
      renderedBody, // 5
      policy.priority, // 6
      sendAfter, // 7
      expiresAt, // 8
      opts.dedupeKey, // 9
      opts.relatedType ?? null, // 10
      opts.relatedId ?? null, // 11
      at, // 12
      opts.actor.id ?? null, // 13
      opts.student.uid ?? null, // 14
      opts.paymentUid ?? null, // 15
      opts.actor.name ?? null, // 16
      CODE_TOKEN, // 17
      RECEIPT_TOKEN, // 18
    );

  return {
    result: 'queued',
    outboxUid,
    statement: stmt,
  };
}
