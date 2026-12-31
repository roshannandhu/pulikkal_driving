import { formatTemplateValues, renderTemplate, type TemplateValueInput } from '@pulikkal/shared/templates';
import type { MessageResult, WaTemplateKind } from '@pulikkal/shared/types';
import { uid } from '../lib/ids';
import { now, nowISO } from '../lib/time';

const HOUR_MS = 3_600_000;

export const CODE_TOKEN = '§CODE§';
export const RECEIPT_TOKEN = '§RECEIPT§';
export const STUDENT_ID_TOKEN = '§SID§';
export const GROUP_ID_TOKEN = '§GID§';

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
  relatedUid?: string | null;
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
  // D-134, BR-WA-65: every `payment_received` row carries its receipt PDF, which the gateway fetches through
  // EP-GW-05 when it sends the row. Both columns are set together or not at all (docs/03 §3.9), so a
  // payment message without its payment is refused. Removing this one line is the documented fallback.
  const attachReceipt = opts.kind === 'payment_received';
  if (attachReceipt && !opts.paymentUid) {
    throw new Error('A payment_received message needs the paymentUid of its receipt (BR-WA-65).');
  }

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

  const usesStudentIdToken =
    (opts.student.id === null || opts.student.id === undefined) &&
    Boolean(opts.student.uid) &&
    opts.dedupeKey.includes(STUDENT_ID_TOKEN);
  const usesGroupIdToken =
    (opts.relatedId === null || opts.relatedId === undefined) &&
    opts.relatedType === 'group' &&
    Boolean(opts.relatedUid) &&
    opts.dedupeKey.includes(GROUP_ID_TOKEN);

  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name, attachment_kind, payment_uid
      ) VALUES (
        ?1, 'message', ?2, 'phone', ?3,
        COALESCE(?4, (SELECT id FROM students WHERE uid = ?14)),
        REPLACE(
          REPLACE(?5, ?17, COALESCE((SELECT code FROM students WHERE uid = ?14), '')),
          ?18,
          COALESCE((SELECT receipt_no FROM payments WHERE uid = ?15), '')
        ),
        ?6, ?7, ?8, 'pending', 0,
        CASE
          WHEN ?19 = 1 AND ?22 = 1 THEN REPLACE(
            REPLACE(?9, ?20, CAST((SELECT id FROM students WHERE uid = ?14) AS TEXT)),
            ?23,
            CAST((SELECT id FROM groups WHERE uid = ?21) AS TEXT)
          )
          WHEN ?19 = 1 THEN REPLACE(?9, ?20, CAST((SELECT id FROM students WHERE uid = ?14) AS TEXT))
          WHEN ?22 = 1 THEN REPLACE(?9, ?23, CAST((SELECT id FROM groups WHERE uid = ?21) AS TEXT))
          ELSE ?9
        END,
        ?10,
        COALESCE(
          ?11,
          CASE
            WHEN ?10 = 'student' THEN (SELECT id FROM students WHERE uid = ?14)
            WHEN ?10 = 'payment' THEN (SELECT id FROM payments WHERE uid = ?15)
            WHEN ?10 = 'group' THEN (SELECT id FROM groups WHERE uid = ?21)
            ELSE NULL
          END
        ),
        ?12, ?13, ?16, ?24, ?25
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
      usesStudentIdToken ? 1 : 0, // 19
      STUDENT_ID_TOKEN, // 20
      opts.relatedUid ?? null, // 21
      usesGroupIdToken ? 1 : 0, // 22
      GROUP_ID_TOKEN, // 23
      attachReceipt ? 'receipt' : null, // 24
      attachReceipt ? opts.paymentUid! : null, // 25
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
 * Queues a `check_members` gateway job (`docs/06 §9`, BR-WA-55, D-113).
 */
export function prepareEnqueueCheckMembersJob(opts: {
  d1: D1Database;
  waSenderId: number | null;
  groupId: number;
  groupTarget: string;
  hourKey: string;
  actor: { id: number | null; name: string | null };
  at?: string;
}): { outboxUid: string | null; dedupeKey: string; statement: D1PreparedStatement | null } {
  const dedupeKey = `grpcheck:${opts.groupId}:${opts.hourKey}`;
  if (opts.waSenderId === null || !opts.groupTarget) {
    return { outboxUid: null, dedupeKey, statement: null };
  }

  const baseNow = opts.at ? new Date(opts.at) : now();
  const at = opts.at ?? nowISO();
  const expiresAt = new Date(baseNow.getTime() + HOUR_MS).toISOString();
  const outboxUid = uid();

  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        ?1, 'check_members', 'check_members', 'group', 'none', NULL, ?2, 2,
        ?3, ?4, 'pending', 0, ?5, 'group', ?6,
        ?3, ?7, ?8
      )`,
    )
    .bind(
      outboxUid,
      opts.groupTarget,
      at,
      expiresAt,
      dedupeKey,
      opts.groupId,
      opts.actor.id ?? null,
      opts.actor.name ?? null,
    );

  return { outboxUid, dedupeKey, statement: stmt };
}

/**
 * Queues a single-student `add_member` gateway job (`docs/06 §9`, BR-WA-54, D-103).
 */
export function prepareEnqueueAddMemberJob(opts: {
  d1: D1Database;
  waSenderId: number | null;
  groupId: number | null;
  groupUid?: string | null;
  groupTarget: string;
  student: EnqueueStudentTarget;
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
  const directDedupeKey =
    opts.groupId !== null && opts.groupId !== undefined && opts.student.id !== null && opts.student.id !== undefined
      ? `grpadd:${opts.groupId}:${opts.student.id}:${opts.day}`
      : null;

  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        ?1, 'add_member', 'add_member', 'phone', ?2,
        COALESCE(?3, (SELECT id FROM students WHERE uid = ?11)),
        ?4, 2,
        ?5, ?6, 'pending', 0,
        COALESCE(
          ?7,
          printf(
            'grpadd:%d:%d:%s',
            COALESCE(?8, (SELECT id FROM groups WHERE uid = ?13)),
            COALESCE(?3, (SELECT id FROM students WHERE uid = ?11)),
            ?12
          )
        ),
        'group',
        COALESCE(?8, (SELECT id FROM groups WHERE uid = ?13)),
        ?5, ?9, ?10
      )`,
    )
    .bind(
      outboxUid, // 1
      target, // 2
      opts.student.id ?? null, // 3
      opts.groupTarget, // 4
      at, // 5
      expiresAt, // 6
      directDedupeKey, // 7
      opts.groupId ?? null, // 8
      opts.actor.id ?? null, // 9
      opts.actor.name ?? null, // 10
      opts.student.uid ?? null, // 11
      opts.day, // 12
      opts.groupUid ?? null, // 13
    );

  return { outboxUid, statement: stmt };
}

/** In a Road Safety key, stands for the id of a class that is inserted earlier in the same batch. */
export const CLASS_ID_TOKEN = '§CID§';

export type SafetyGroupMessageKind =
  | 'safety_class_reminder'
  | 'safety_class_changed'
  | 'safety_class_cancelled';

/**
 * Queues one Road Safety Class message into a WhatsApp group chat (docs/06 BR-WA-47, BR-WA-48, D-143).
 * No Road Safety message goes to a phone, so the text is rendered with no student values.
 * `classId` null means the class is created earlier in the caller's batch: SQL then reads its id from
 * `classUid`, for `related_id` and for `§CID§` in the key. The caller reads the template once and passes it.
 */
export function prepareEnqueueSafetyGroupMessage(opts: {
  d1: D1Database;
  waSenderId: number | null;
  kind: SafetyGroupMessageKind;
  template: { body: string; enabled: number } | null;
  group: { id: number; target: string };
  classId: number | null;
  classUid?: string | null;
  values: TemplateValueInput;
  dedupeKey: string;
  expiresAt: string;
  actor: { id: number | null; name: string | null };
  at: string;
}): EnqueuePrepared {
  if (opts.waSenderId === null) {
    return { result: 'no_sender', outboxUid: null, statement: null };
  }
  if (!opts.template || opts.template.enabled !== 1) {
    return { result: 'off', outboxUid: null, statement: null };
  }

  const outboxUid = uid();
  const stmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        ?1, 'message', ?2, 'group', ?3, NULL, ?4, ?5,
        ?6, ?7, 'pending', 0,
        REPLACE(?8, ?12, CAST(COALESCE(?9, (SELECT id FROM safety_classes WHERE uid = ?10)) AS TEXT)),
        'safety_class',
        COALESCE(?9, (SELECT id FROM safety_classes WHERE uid = ?10)),
        ?6, ?11, ?13
      )`,
    )
    .bind(
      outboxUid, // 1
      opts.kind, // 2
      opts.group.target, // 3
      renderTemplate(opts.template.body, formatTemplateValues(opts.values)), // 4
      TEMPLATE_POLICY[opts.kind].priority, // 5
      opts.at, // 6
      opts.expiresAt, // 7
      opts.dedupeKey, // 8
      opts.classId, // 9
      opts.classUid ?? null, // 10
      opts.actor.id ?? null, // 11
      CLASS_ID_TOKEN, // 12
      opts.actor.name ?? null, // 13
    );

  return { result: 'queued', outboxUid, statement: stmt };
}

/**
 * BR-WA-48 (D-143): when a class is changed, its first messages still waiting take the new details. They are
 * rewritten in place, in the caller's batch, and never cancelled and queued again: a row the gateway leased in
 * between would otherwise go out twice.
 */
export function prepareRewriteWaitingSafetyFirstMessages(opts: {
  d1: D1Database;
  classId: number;
  template: { body: string; enabled: number } | null;
  values: TemplateValueInput;
  expiresAt: string;
}): D1PreparedStatement | null {
  if (!opts.template) return null;
  return opts.d1
    .prepare(
      `UPDATE wa_outbox
          SET body = ?1,
              expires_at = ?2
        WHERE status = 'pending'
          AND related_type = 'safety_class'
          AND related_id = ?3
          AND dedupe_key LIKE ?4`,
    )
    .bind(
      renderTemplate(opts.template.body, formatTemplateValues(opts.values)),
      opts.expiresAt,
      opts.classId,
      `safety:${opts.classId}:new:g%`,
    );
}
