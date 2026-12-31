import { epWa06ResponseSchema, outboxItemSchema } from '@pulikkal/shared/schemas/wa';
import { studentMessagesListResponseSchema } from '@pulikkal/shared/schemas/students';
import type { ClientKind, EpWa06Query, OutboxItem, User } from '@pulikkal/shared/types';
import type { BranchDb } from '../db/client';
import { AppError } from '../lib/errors';
import { decodeIdCursor, encodeIdCursor, escapeLike } from '../lib/http';
import { nowISO } from '../lib/time';
import { findStudentRawById } from '../modules/students/queries';

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const RETRY_LIFETIME_MS = 24 * 3_600_000;

interface JoinedOutboxRow {
  id: number;
  uid: string;
  job: string;
  template_kind: string;
  target_type: string;
  target: string;
  student_id: number | null;
  body: string;
  priority: number;
  status: string;
  attempts: number;
  last_error: string | null;
  send_after: string;
  expires_at: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  created_at: string;
  created_by_name: string | null;
  student_code: string | null;
  student_name: string | null;
  student_whatsapp: string | null;
  group_name: string | null;
}

// D-143: every query below reads `group_name`: for a group message, the name of the group whose JID or
// invite link is the target. It is null for a phone, and when no group has that link any more.
function toManualLink(targetType: string, target: string, body: string): string | null {
  if (targetType !== 'phone') return null;
  const rawDigits = target.replace(/\D/g, '');
  if (!rawDigits) return null;
  const digits = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
  return `https://wa.me/${digits}?text=${encodeURIComponent(body)}`;
}

function mapOutboxRow(row: JoinedOutboxRow): OutboxItem {
  return outboxItemSchema.parse({
    id: row.id,
    uid: row.uid,
    template_kind: row.template_kind,
    target_type: row.target_type,
    target: row.target,
    student:
      row.student_id !== null && row.student_name && row.student_code && row.student_whatsapp
        ? {
            id: row.student_id,
            code: row.student_code,
            name: row.student_name,
            whatsapp: row.student_whatsapp,
          }
        : null,
    body: row.body,
    priority: row.priority,
    status: row.status,
    attempts: row.attempts,
    last_error: row.last_error,
    send_after: row.send_after,
    expires_at: row.expires_at,
    sent_at: row.sent_at,
    delivered_at: row.delivered_at,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    manual_link: toManualLink(row.target_type, row.target, row.body),
    group_name: row.group_name ?? null,
  });
}

function istDayStartUtc(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS).toISOString();
}

function istDayNextStartUtc(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + DAY_MS - IST_OFFSET_MS).toISOString();
}

async function findJoinedOutboxById(d1: D1Database, id: number): Promise<JoinedOutboxRow | null> {
  const row = await d1
    .prepare(
      `SELECT
         o.id, o.uid, o.job, o.template_kind, o.target_type, o.target, o.student_id, o.body,
         o.priority, o.status, o.attempts, o.last_error, o.send_after, o.expires_at,
         o.sent_at, o.delivered_at, o.created_at, o.created_by_name,
         s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
         (SELECT g.name FROM groups g
           WHERE o.target_type = 'group' AND (g.wa_group_jid = o.target OR g.invite_link = o.target)
           LIMIT 1) AS group_name
       FROM wa_outbox o
       LEFT JOIN students s ON s.id = o.student_id
       WHERE o.id = ?1`,
    )
    .bind(id)
    .first<JoinedOutboxRow>();
  return row ?? null;
}

export async function listBranchOutbox(d1: D1Database, query: EpWa06Query) {
  const limit = query.limit ? Number(query.limit) : 50;
  const cursorId = decodeIdCursor(query.cursor);
  const studentId = query.student_id ? Number(query.student_id) : null;
  const relatedId = query.related_id ? Number(query.related_id) : null;
  const fromUtc = query.from ? istDayStartUtc(query.from) : null;
  const toUtc = query.to ? istDayNextStartUtc(query.to) : null;
  const searchPattern = query.q?.trim() ? `%${escapeLike(query.q.trim().toLowerCase())}%` : null;

  const res = await d1
    .prepare(
      `SELECT
         o.id, o.uid, o.job, o.template_kind, o.target_type, o.target, o.student_id, o.body,
         o.priority, o.status, o.attempts, o.last_error, o.send_after, o.expires_at,
         o.sent_at, o.delivered_at, o.created_at, o.created_by_name,
         s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
         (SELECT g.name FROM groups g
           WHERE o.target_type = 'group' AND (g.wa_group_jid = o.target OR g.invite_link = o.target)
           LIMIT 1) AS group_name
       FROM wa_outbox o
       LEFT JOIN students s ON s.id = o.student_id
       WHERE (?1 IS NULL OR o.status = ?1)
         AND (?2 IS NULL OR o.template_kind = ?2)
         AND (?3 IS NULL OR o.student_id = ?3)
         AND (?4 IS NULL OR o.related_type = ?4)
         AND (?5 IS NULL OR o.related_id = ?5)
         AND (?6 IS NULL OR o.created_at >= ?6)
         AND (?7 IS NULL OR o.created_at < ?7)
         AND (?8 IS NULL OR o.id < ?8)
         AND (
           ?9 IS NULL
           OR LOWER(COALESCE(s.name, '')) LIKE ?9 ESCAPE '\\'
           OR LOWER(COALESCE(s.code, '')) LIKE ?9 ESCAPE '\\'
           OR LOWER(o.target) LIKE ?9 ESCAPE '\\'
           OR LOWER(o.body) LIKE ?9 ESCAPE '\\'
         )
       ORDER BY o.id DESC
       LIMIT ?10`,
    )
    .bind(
      query.status ?? null, // 1
      query.template_kind ?? null, // 2
      studentId, // 3
      query.related_type ?? null, // 4
      relatedId, // 5
      fromUtc, // 6
      toUtc, // 7
      cursorId, // 8
      searchPattern, // 9
      limit + 1, // 10
    )
    .all<JoinedOutboxRow>();

  const hasMore = res.results.length > limit;
  const pageRows = hasMore ? res.results.slice(0, limit) : res.results;
  const items = pageRows.map(mapOutboxRow);
  const nextCursor = hasMore ? encodeIdCursor(pageRows[pageRows.length - 1]!.id) : null;

  return epWa06ResponseSchema.parse({
    items,
    next_cursor: nextCursor,
  });
}

export async function listStudentMessages(
  db: BranchDb,
  d1: D1Database,
  studentId: number,
  limitRaw: string | undefined,
  cursorRaw: string | undefined,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  const limit = limitRaw && /^\d+$/.test(limitRaw) ? Math.min(200, Math.max(1, Number(limitRaw))) : 50;
  const cursorId = decodeIdCursor(cursorRaw);

  const res = await d1
    .prepare(
      `SELECT
         o.id, o.uid, o.job, o.template_kind, o.target_type, o.target, o.student_id, o.body,
         o.priority, o.status, o.attempts, o.last_error, o.send_after, o.expires_at,
         o.sent_at, o.delivered_at, o.created_at, o.created_by_name,
         s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
         (SELECT g.name FROM groups g
           WHERE o.target_type = 'group' AND (g.wa_group_jid = o.target OR g.invite_link = o.target)
           LIMIT 1) AS group_name
       FROM wa_outbox o
       LEFT JOIN students s ON s.id = o.student_id
       WHERE o.student_id = ?1
         AND (?2 IS NULL OR o.id < ?2)
       ORDER BY o.id DESC
       LIMIT ?3`,
    )
    .bind(studentId, cursorId, limit + 1)
    .all<JoinedOutboxRow>();

  const hasMore = res.results.length > limit;
  const pageRows = hasMore ? res.results.slice(0, limit) : res.results;
  const items = pageRows.map(mapOutboxRow);
  const nextCursor = hasMore ? encodeIdCursor(pageRows[pageRows.length - 1]!.id) : null;

  return studentMessagesListResponseSchema.parse({
    items,
    next_cursor: nextCursor,
  });
}

export async function retryOutboxItem(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
): Promise<OutboxItem> {
  const existing = await findJoinedOutboxById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'message' });
  }
  if (existing.job !== 'message' || (existing.status !== 'failed' && existing.status !== 'expired')) {
    throw new AppError('WRONG_STATUS');
  }

  const at = nowISO();
  const nextExpires = new Date(Date.parse(at) + RETRY_LIFETIME_MS).toISOString();

  await d1.batch([
    d1
      .prepare(
        `UPDATE wa_outbox
            SET status = 'pending',
                attempts = 0,
                last_error = NULL,
                lease_token = NULL,
                leased_at = NULL,
                send_after = ?1,
                expires_at = ?2
          WHERE id = ?3`,
      )
      .bind(at, nextExpires, id),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'wa.retry', 'wa_outbox', ?5, ?6, ?7, ?8, ?9, ?10)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        id,
        existing.student_id,
        `Retried ${existing.template_kind} message (${existing.uid})`,
        JSON.stringify({ status: existing.status }),
        JSON.stringify({ status: 'pending', expires_at: nextExpires }),
        client,
      ),
  ]);

  const updated = await findJoinedOutboxById(d1, id);
  if (!updated) throw new AppError('INTERNAL');
  return mapOutboxRow(updated);
}

export async function cancelOutboxItem(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
): Promise<OutboxItem> {
  const existing = await findJoinedOutboxById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'message' });
  }
  if (existing.job !== 'message' || existing.status !== 'pending') {
    throw new AppError('WRONG_STATUS');
  }

  const at = nowISO();
  await d1.batch([
    d1
      .prepare(
        `UPDATE wa_outbox
            SET status = 'cancelled',
                lease_token = NULL,
                leased_at = NULL
          WHERE id = ?1 AND status = 'pending'`,
      )
      .bind(id),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'wa.cancel', 'wa_outbox', ?5, ?6, ?7, ?8, ?9, ?10)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        id,
        existing.student_id,
        `Cancelled ${existing.template_kind} message (${existing.uid})`,
        JSON.stringify({ status: existing.status }),
        JSON.stringify({ status: 'cancelled' }),
        client,
      ),
  ]);

  const updated = await findJoinedOutboxById(d1, id);
  if (!updated) throw new AppError('INTERNAL');
  return mapOutboxRow(updated);
}

export async function markOutboxItemSent(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
): Promise<OutboxItem> {
  const existing = await findJoinedOutboxById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'message' });
  }
  if (
    existing.job !== 'message' ||
    (existing.status !== 'pending' &&
      existing.status !== 'failed' &&
      existing.status !== 'expired')
  ) {
    throw new AppError('WRONG_STATUS');
  }

  const at = nowISO();
  await d1.batch([
    d1
      .prepare(
        `UPDATE wa_outbox
            SET status = 'sent_manual',
                sent_at = COALESCE(sent_at, ?1),
                lease_token = NULL,
                leased_at = NULL
          WHERE id = ?2`,
      )
      .bind(at, id),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'wa.mark_sent', 'wa_outbox', ?5, ?6, ?7, ?8, ?9, ?10)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        id,
        existing.student_id,
        `Marked ${existing.template_kind} message (${existing.uid}) sent manually`,
        JSON.stringify({ status: existing.status }),
        JSON.stringify({ status: 'sent_manual', sent_at: at }),
        client,
      ),
  ]);

  const updated = await findJoinedOutboxById(d1, id);
  if (!updated) throw new AppError('INTERNAL');
  return mapOutboxRow(updated);
}
