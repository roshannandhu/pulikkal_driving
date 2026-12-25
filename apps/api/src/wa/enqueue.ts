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

/**
 * Queues an announcement message (personal to a student or directly to a WhatsApp group chat, BR-WA-49).
 */
export function prepareEnqueueAnnouncement(opts: {
  d1: D1Database;
  waSenderId: number | null;
  body: string;
  branchName: string;
  branchPhone: string;
  target:
    | { type: 'phone'; student: EnqueueStudentTarget; relatedGroupId?: number | null }
    | { type: 'group'; groupId: number; groupJid: string };
  announcementUid: string;
  actor: { id: number | null; name: string | null };
  at?: string;
}): EnqueuePrepared {
  if (opts.waSenderId === null) {
    return { result: 'no_sender', outboxUid: null, statement: null };
  }

  const baseNow = opts.at ? new Date(opts.at) : now();
  const at = opts.at ?? nowISO();
  const expiresAt = new Date(baseNow.getTime() + 48 * HOUR_MS).toISOString();
  const outboxUid = uid();

  if (opts.target.type === 'group') {
    const stmt = opts.d1
      .prepare(
        `INSERT OR IGNORE INTO wa_outbox (
          uid, job, template_kind, target_type, target, student_id, body, priority,
          send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
          created_at, created_by, created_by_name
        ) VALUES (
          ?1, 'message', 'announcement', 'group', ?2, NULL, ?3, 5,
          ?4, ?5, 'pending', 0, ?6, 'group', ?7, ?4, ?8, ?9
        )`,
      )
      .bind(
        outboxUid,
        opts.target.groupJid,
        opts.body,
        at,
        expiresAt,
        `ann:${opts.announcementUid}:group:${opts.target.groupId}`,
        opts.target.groupId,
        opts.actor.id ?? null,
        opts.actor.name ?? null,
      );
    return { result: 'queued', outboxUid, statement: stmt };
  }

  const student = opts.target.student;
  if (student.wa_blocked === 1 || student.wa_blocked === true) {
    return { result: 'blocked', outboxUid: null, statement: null };
  }
  if (student.wa_invalid === 1 || student.wa_invalid === true) {
    return { result: 'invalid_number', outboxUid: null, statement: null };
  }

  const rendered = renderTemplate(opts.body, {
    student_name: student.name,
    branch_name: opts.branchName,
    branch_phone: opts.branchPhone,
  });
  const targetPhone = toWhatsAppPhoneTarget(student.whatsapp);
  const relatedType = opts.target.relatedGroupId ? 'group' : 'student';
  const relatedId = opts.target.relatedGroupId ?? student.id ?? null;

  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        ?1, 'message', 'announcement', 'phone', ?2, ?3, ?4, 5,
        ?5, ?6, 'pending', 0, ?7, ?8, ?9, ?5, ?10, ?11
      )`,
    )
    .bind(
      outboxUid,
      targetPhone,
      student.id ?? null,
      rendered,
      at,
      expiresAt,
      `ann:${opts.announcementUid}:${student.id ?? outboxUid}`,
      relatedType,
      relatedId,
      opts.actor.id ?? null,
      opts.actor.name ?? null,
    );

  return { result: 'queued', outboxUid, statement: stmt };
}

/**
 * Queues a `create_group` gateway job (`docs/06 §9`, BR-WA-50).
 */
export function prepareEnqueueCreateGroupJob(opts: {
  d1: D1Database;
  waSenderId: number | null;
  groupId?: number | null;
  groupUid: string;
  groupName: string;
  firstMemberPhone: string;
  attemptNumber: number;
  actor: { id: number | null; name: string | null };
  at?: string;
}): { outboxUid: string | null; statement: D1PreparedStatement | null } {
  if (opts.waSenderId === null) {
    return { outboxUid: null, statement: null };
  }

  const baseNow = opts.at ? new Date(opts.at) : now();
  const at = opts.at ?? nowISO();
  const expiresAt = new Date(baseNow.getTime() + 24 * HOUR_MS).toISOString();
  const outboxUid = uid();
  const cleanFirst = opts.firstMemberPhone.trim();
  const target = cleanFirst ? toWhatsAppPhoneTarget(cleanFirst) : 'none';

  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        ?1, 'create_group', 'create_group', 'phone', ?2, NULL, ?3, 2,
        ?4, ?5, 'pending', 0, ?6, 'group',
        COALESCE(?7, (SELECT id FROM groups WHERE uid = ?8)),
        ?4, ?9, ?10
      )`,
    )
    .bind(
      outboxUid,
      target,
      opts.groupName,
      at,
      expiresAt,
      `grpcreate:${opts.groupUid}:${opts.attemptNumber}`,
      opts.groupId ?? null,
      opts.groupUid,
      opts.actor.id ?? null,
      opts.actor.name ?? null,
    );

  return { outboxUid, statement: stmt };
}

/**
 * Queues a single-student `add_member` gateway job (`docs/06 §9`, BR-WA-54, D-103).
 */
export function prepareEnqueueAddMemberJob(opts: {
  d1: D1Database;
  waSenderId: number | null;
  groupId: number;
  groupTarget: string;
  student: EnqueueStudentTarget & { id: number };
  day: string;
  actor: { id: number | null; name: string | null };
  at?: string;
}): { outboxUid: string | null; statement: D1PreparedStatement | null } {
  if (opts.waSenderId === null) {
    return { outboxUid: null, statement: null };
  }
  if (opts.student.wa_blocked === 1 || opts.student.wa_blocked === true) {
    return { outboxUid: null, statement: null };
  }
  if (opts.student.wa_invalid === 1 || opts.student.wa_invalid === true) {
    return { outboxUid: null, statement: null };
  }

  const baseNow = opts.at ? new Date(opts.at) : now();
  const at = opts.at ?? nowISO();
  const expiresAt = new Date(baseNow.getTime() + 24 * HOUR_MS).toISOString();
  const outboxUid = uid();
  const target = toWhatsAppPhoneTarget(opts.student.whatsapp);

  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        ?1, 'add_member', 'add_member', 'phone', ?2, ?3, ?4, 2,
        ?5, ?6, 'pending', 0, ?7, 'group', ?8,
        ?5, ?9, ?10
      )`,
    )
    .bind(
      outboxUid,
      target,
      opts.student.id,
      opts.groupTarget,
      at,
      expiresAt,
      `grpadd:${opts.groupId}:${opts.student.id}:${opts.day}`,
      opts.groupId,
      opts.actor.id ?? null,
      opts.actor.name ?? null,
    );

  return { outboxUid, statement: stmt };
}
