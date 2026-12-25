import type { AuditEntry, ClientKind, EpAud01Query } from '@pulikkal/shared/types';
import { AppError } from '../../lib/errors';
import { escapeLike } from '../../lib/http';

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function istDayStartUTC(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS).toISOString();
}

function istDayNextStartUTC(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + DAY_MS - IST_OFFSET_MS).toISOString();
}

interface JoinedAuditRow {
  id: number;
  at: string;
  actor_name: string;
  actor_role: string;
  action: string;
  entity: string;
  entity_id: number | null;
  student_id: number | null;
  student_code: string | null;
  student_name: string | null;
  student_whatsapp: string | null;
  summary: string;
  before_json: string | null;
  after_json: string | null;
  client: string | null;
}

export async function listBranchAudit(d1: D1Database, query: EpAud01Query) {
  const limit = query.limit ? Number(query.limit) : 50;
  let cursorId: number | null = null;
  if (query.cursor !== undefined) {
    if (!/^[1-9]\d*$/.test(query.cursor)) {
      throw new AppError('VALIDATION', { fields: { cursor: 'Invalid cursor' } });
    }
    cursorId = Number(query.cursor);
  }

  const fromUtc = query.from ? istDayStartUTC(query.from) : null;
  const toUtc = query.to ? istDayNextStartUTC(query.to) : null;
  const action = query.action ?? null;
  const entity = query.entity ?? null;
  const actorId = query.actor_id ? Number(query.actor_id) : null;
  const qPattern =
    query.q && query.q.trim().length > 0
      ? `%${escapeLike(query.q.trim().toLowerCase())}%`
      : null;

  const res = await d1
    .prepare(
      `SELECT a.id, a.at, a.actor_name, a.actor_role, a.action, a.entity, a.entity_id,
              a.student_id, s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
              a.summary, a.before_json, a.after_json, a.client
         FROM audit_log a
         LEFT JOIN students s ON s.id = a.student_id
        WHERE (?1 IS NULL OR a.at >= ?1)
          AND (?2 IS NULL OR a.at < ?2)
          AND (?3 IS NULL OR a.action = ?3)
          AND (?4 IS NULL OR a.entity = ?4)
          AND (?5 IS NULL OR a.actor_id = ?5)
          AND (?6 IS NULL OR a.id < ?6)
          AND (?7 IS NULL OR (
            LOWER(a.summary) LIKE ?7 ESCAPE '\\' OR
            LOWER(a.actor_name) LIKE ?7 ESCAPE '\\' OR
            LOWER(a.action) LIKE ?7 ESCAPE '\\' OR
            LOWER(a.entity) LIKE ?7 ESCAPE '\\' OR
            LOWER(COALESCE(s.name, '')) LIKE ?7 ESCAPE '\\'
          ))
        ORDER BY a.id DESC
        LIMIT ?8`,
    )
    .bind(fromUtc, toUtc, action, entity, actorId, cursorId, qPattern, limit + 1)
    .all<JoinedAuditRow>();

  const rows = res.results ?? [];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  const items: AuditEntry[] = page.map((row) => ({
    id: row.id,
    at: row.at,
    actor_name: row.actor_name,
    actor_role: row.actor_role as AuditEntry['actor_role'],
    action: row.action,
    entity: row.entity,
    entity_id: row.entity_id,
    student:
      row.student_id !== null &&
      row.student_code !== null &&
      row.student_name !== null &&
      row.student_whatsapp !== null
        ? {
            id: row.student_id,
            code: row.student_code,
            name: row.student_name,
            whatsapp: row.student_whatsapp,
          }
        : null,
    summary: row.summary,
    before: row.before_json ? (JSON.parse(row.before_json) as Record<string, unknown>) : null,
    after: row.after_json ? (JSON.parse(row.after_json) as Record<string, unknown>) : null,
    client: (row.client as ClientKind | null) ?? null,
  }));

  const nextCursor = hasMore && page.length > 0 ? String(page[page.length - 1].id) : null;
  return { items, next_cursor: nextCursor };
}
