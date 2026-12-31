import {
  epSaf01ResponseSchema,
  epSaf02ResponseSchema,
  epSaf03ResponseSchema,
  epSaf04ResponseSchema,
  epSaf06ResponseSchema,
  epSaf08ResponseSchema,
  epSaf09ResponseSchema,
  epSaf10ResponseSchema,
} from '@pulikkal/shared/schemas/safety';
import type {
  Attendance,
  ClientKind,
  EpSaf01Query,
  EpSaf02Request,
  EpSaf04Request,
  EpSaf05Request,
  EpSaf06Request,
  EpSaf08Request,
  EpSaf09Request,
  EpSaf10Query,
  Queued,
  Reminder,
  SafetyClass,
  SafetyLeftOut,
  StudentRef,
  User,
} from '@pulikkal/shared/types';
import type { TemplateValueInput } from '@pulikkal/shared/templates';
import type { BranchDb } from '../../db/client';
import type { BranchContext, IdempotencyContext } from '../../env';
import { AppError } from '../../lib/errors';
import {
  buildIdempotencyD1Insert,
  escapeLike,
  parseOffsetCursor,
  storeIdempotencySummary,
} from '../../lib/http';
import { uid } from '../../lib/ids';
import { now, nowISO, todayBusinessDate } from '../../lib/time';
import {
  CLASS_ID_TOKEN,
  prepareEnqueueSafetyGroupMessage,
  prepareRewriteWaitingSafetyFirstMessages,
} from '../../wa/enqueue';
import { estimateSendWindow, getAllSenderCounts, type SenderLimitConfig } from '../../wa/limits';
import { isGroupUsableStatus } from '../groups/placement';
import { getBranchSettings } from '../settings/service';
import { validateCalendarDate } from '../students/service';

const IST_OFFSET_MS = 330 * 60_000;

interface SafetyClassRawRow {
  id: number;
  uid: string;
  name: string;
  class_date: string;
  start_time: string;
  place: string | null;
  note: string | null;
  reminders_json: string;
  status: string;
  change_stamp: number;
  copied_from_id: number | null;
  invited_count: number;
  present_count: number;
  absent_count: number;
  groups_json: string | null;
}

/** A group row as the Road Safety messages need it. */
export interface SafetyGroupRow {
  id: number;
  name: string;
  wa_status: string;
  wa_group_jid: string | null;
  invite_link: string | null;
}

function parseGroupsJson(raw: string | null): Array<{ id: number; name: string }> {
  try {
    const parsed = raw ? (JSON.parse(raw) as Array<{ id: number; name: string }>) : [];
    return Array.isArray(parsed) ? parsed.slice().sort((a, b) => a.id - b.id) : [];
  } catch {
    return [];
  }
}

/** The start of a class as a UTC instant; `class_date` and `start_time` are IST. */
export function safetyClassStartMs(classDate: string, startTime: string): number {
  return Date.parse(`${classDate}T${startTime}:00.000Z`) - IST_OFFSET_MS;
}

/** BR-WA-47: where a group's messages go, or null when it has no WhatsApp link. */
export function safetyGroupTarget(group: SafetyGroupRow): string | null {
  const target = group.wa_group_jid ?? group.invite_link;
  return target && isGroupUsableStatus(group.wa_status, group.invite_link) ? target : null;
}

/** BR-SAF-10: the groups of `group_ids` that exist and are not archived. Any other id is ignored. */
async function loadLinkableGroups(d1: D1Database, groupIds: number[] | undefined): Promise<SafetyGroupRow[]> {
  if (!groupIds || groupIds.length === 0) return [];
  const res = await d1
    .prepare(
      `SELECT id, name, wa_status, wa_group_jid, invite_link
         FROM groups
        WHERE archived = 0
          AND id IN (SELECT value FROM json_each(?1))
        ORDER BY id`,
    )
    .bind(JSON.stringify(groupIds))
    .all<SafetyGroupRow>();
  return res.results;
}

/** The groups linked to a class that are not archived, with the moment each was linked (BR-WA-47). */
export async function loadSafetyClassGroups(
  d1: D1Database,
  classId: number,
): Promise<Array<SafetyGroupRow & { linked_at: string }>> {
  const res = await d1
    .prepare(
      `SELECT g.id, g.name, g.wa_status, g.wa_group_jid, g.invite_link, scg.created_at AS linked_at
         FROM safety_class_groups scg
         INNER JOIN groups g ON g.id = scg.group_id
        WHERE scg.safety_class_id = ?1
          AND g.archived = 0
        ORDER BY g.id`,
    )
    .bind(classId)
    .all<SafetyGroupRow & { linked_at: string }>();
  return res.results;
}

function loadSafetyTemplate(d1: D1Database, kind: string) {
  return d1
    .prepare('SELECT body, enabled FROM wa_templates WHERE kind = ?1 LIMIT 1')
    .bind(kind)
    .first<{ body: string; enabled: number }>();
}

/** The values of the three Road Safety texts. They are posted in a group, so there is no student (D-143). */
export function safetyMessageValues(
  profile: { name: string; phone: string },
  cls: { name: string; class_date: string; start_time: string; place: string | null },
): TemplateValueInput {
  return {
    branch_name: profile.name,
    branch_phone: profile.phone,
    class_name: cls.name,
    class_date: cls.class_date,
    class_time: cls.start_time,
    class_place: cls.place ?? '',
  };
}

/**
 * BR-WA-47 (D-143): the first message, one for each group that has a link, and only while the class has not
 * started. The key has no change stamp, so a group gets it once for a class. `cls.id` null means the class
 * is inserted earlier in the caller's batch.
 */
function prepareSafetyFirstMessages(opts: {
  d1: D1Database;
  waSenderId: number | null;
  template: { body: string; enabled: number } | null;
  values: TemplateValueInput;
  cls: { id: number | null; uid: string; class_date: string; start_time: string };
  groups: SafetyGroupRow[];
  actor: User;
  at: string;
}): D1PreparedStatement[] {
  const startMs = safetyClassStartMs(opts.cls.class_date, opts.cls.start_time);
  if (startMs <= Date.parse(opts.at)) return [];
  const statements: D1PreparedStatement[] = [];
  for (const group of opts.groups) {
    const target = safetyGroupTarget(group);
    if (!target) continue;
    const prepared = prepareEnqueueSafetyGroupMessage({
      d1: opts.d1,
      waSenderId: opts.waSenderId,
      kind: 'safety_class_reminder',
      template: opts.template,
      group: { id: group.id, target },
      classId: opts.cls.id,
      classUid: opts.cls.uid,
      values: opts.values,
      dedupeKey: `safety:${opts.cls.id ?? CLASS_ID_TOKEN}:new:g${group.id}`,
      expiresAt: new Date(startMs).toISOString(),
      actor: opts.actor,
      at: opts.at,
    });
    if (prepared.statement) statements.push(prepared.statement);
  }
  return statements;
}

interface AttendanceJoinedRow {
  student_id: number;
  student_uid: string;
  student_code: string;
  student_name: string;
  student_whatsapp: string;
  student_status: string;
  wa_blocked: number;
  wa_invalid: number;
  status: string;
  marked_at: string | null;
  marked_by_name: string | null;
}

function parseRemindersJson(raw: string): Reminder[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Reminder[]) : [];
  } catch {
    return [];
  }
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function mapSafetyClassRow(row: SafetyClassRawRow): SafetyClass {
  return {
    id: row.id,
    name: row.name,
    class_date: row.class_date,
    start_time: row.start_time,
    place: row.place,
    note: row.note,
    reminders: parseRemindersJson(row.reminders_json),
    status: row.status as 'scheduled' | 'cancelled' | 'done',
    copied_from_id: row.copied_from_id,
    counts: {
      invited: Number(row.invited_count ?? 0),
      present: Number(row.present_count ?? 0),
      absent: Number(row.absent_count ?? 0),
    },
    groups: parseGroupsJson(row.groups_json),
  };
}

function mapAttendanceRow(row: AttendanceJoinedRow): Attendance {
  return {
    student: {
      id: row.student_id,
      code: row.student_code,
      name: row.student_name,
      whatsapp: row.student_whatsapp,
    },
    status: row.status as 'invited' | 'present' | 'absent',
    marked_at: row.marked_at,
    marked_by_name: row.marked_by_name,
  };
}

// D-143, BR-SAF-10: `groups_json` is a subquery, not a join. A second join would multiply the attendance
// counts. The same subquery is in the list query below.
async function findSafetyClassJoinedOrThrow(d1: D1Database, id: number): Promise<SafetyClassRawRow> {
  const row = await d1
    .prepare(
      `SELECT
         sc.*,
         COALESCE(SUM(CASE WHEN sca.status = 'invited' THEN 1 ELSE 0 END), 0) AS invited_count,
         COALESCE(SUM(CASE WHEN sca.status = 'present' THEN 1 ELSE 0 END), 0) AS present_count,
         COALESCE(SUM(CASE WHEN sca.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent_count,
         (SELECT json_group_array(json_object('id', g.id, 'name', g.name))
            FROM safety_class_groups scg
            INNER JOIN groups g ON g.id = scg.group_id
           WHERE scg.safety_class_id = sc.id) AS groups_json
       FROM safety_classes sc
       LEFT JOIN safety_class_attendance sca ON sca.safety_class_id = sc.id
       WHERE sc.id = ?1
       GROUP BY sc.id
       LIMIT 1`,
    )
    .bind(id)
    .first<SafetyClassRawRow>();
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'safety_class' });
  }
  return row;
}

async function loadAttendanceJoined(d1: D1Database, classId: number): Promise<AttendanceJoinedRow[]> {
  const rows = await d1
    .prepare(
      `SELECT
         sca.student_id, sca.status, sca.marked_at, sca.marked_by_name,
         s.uid AS student_uid, s.code AS student_code, s.name AS student_name,
         s.whatsapp AS student_whatsapp, s.status AS student_status,
         s.wa_blocked, s.wa_invalid
       FROM safety_class_attendance sca
       INNER JOIN students s ON s.id = sca.student_id
       WHERE sca.safety_class_id = ?1
       ORDER BY s.name ASC, sca.id ASC`,
    )
    .bind(classId)
    .all<AttendanceJoinedRow>();
  return rows.results;
}

async function loadSenderLimitConfig(
  centralD1: D1Database,
  waSenderId: number | null,
): Promise<SenderLimitConfig | null> {
  if (waSenderId === null) return null;
  const row = await centralD1
    .prepare(
      `SELECT id, status, paused, paused_reason, per_hour, per_day, adds_per_day,
              gap_min_s, gap_max_s, send_from_min, send_to_min
       FROM wa_senders WHERE id = ?1 LIMIT 1`,
    )
    .bind(waSenderId)
    .first<SenderLimitConfig>();
  return row ?? null;
}

async function computeEstimateForCount(
  centralD1: D1Database,
  d1: D1Database,
  waSenderId: number | null,
  newCount: number,
  at: string,
) {
  const [sender, countsMap, pendingRow] = await Promise.all([
    loadSenderLimitConfig(centralD1, waSenderId),
    getAllSenderCounts(centralD1, now()),
    d1.prepare(`SELECT COUNT(*) AS c FROM wa_outbox WHERE status IN ('pending', 'leased')`).first<{ c: number }>(),
  ]);

  if (!sender) {
    return {
      count: newCount,
      minutes: -1,
      finishes_at: at,
      spills_to_next_day: false,
    };
  }
  return estimateSendWindow(
    sender,
    countsMap.get(sender.id) ?? { sent_this_hour: 0, sent_today: 0, added_today: 0 },
    Number(pendingRow?.c ?? 0),
    newCount,
    now(),
  );
}

async function collectSafetyCandidates(
  d1: D1Database,
  classId: number | null,
  args: { group_ids?: number[]; student_ids?: number[]; include_attended?: boolean },
): Promise<{
  toInvite: Array<{ id: number; ref: StudentRef }>;
  leftOut: SafetyLeftOut[];
}> {
  const candidateIds = new Set<number>();
  if (args.group_ids && args.group_ids.length > 0) {
    const gmRows = await d1
      .prepare(
        `SELECT DISTINCT student_id
         FROM group_members
         WHERE group_id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(JSON.stringify(args.group_ids))
      .all<{ student_id: number }>();
    for (const r of gmRows.results) candidateIds.add(r.student_id);
  }
  for (const sid of args.student_ids ?? []) {
    candidateIds.add(sid);
  }

  if (candidateIds.size === 0) {
    return { toInvite: [], leftOut: [] };
  }

  const orderedIds = Array.from(candidateIds);
  const orderedIdsJson = JSON.stringify(orderedIds);

  const [studentsRes, existingRes, attendedRes] = await Promise.all([
    d1
      .prepare(
        `SELECT id, code, name, whatsapp, status
         FROM students
         WHERE id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(orderedIdsJson)
      .all<{ id: number; code: string; name: string; whatsapp: string; status: string }>(),
    classId !== null
      ? d1
          .prepare('SELECT student_id FROM safety_class_attendance WHERE safety_class_id = ?1')
          .bind(classId)
          .all<{ student_id: number }>()
      : Promise.resolve({ results: [] as { student_id: number }[] }),
    !args.include_attended
      ? d1
          .prepare(
            `SELECT DISTINCT sca.student_id
             FROM safety_class_attendance sca
             INNER JOIN safety_classes sc ON sc.id = sca.safety_class_id
             WHERE sca.student_id IN (SELECT value FROM json_each(?1))
               AND sca.status = 'present'
               AND sc.status != 'cancelled'`,
          )
          .bind(orderedIdsJson)
          .all<{ student_id: number }>()
      : Promise.resolve({ results: [] as { student_id: number }[] }),
  ]);

  const studentById = new Map(studentsRes.results.map((s) => [s.id, s]));
  const alreadyInvited = new Set(existingRes.results.map((r) => r.student_id));
  const attendedBefore = new Set(attendedRes.results.map((r) => r.student_id));

  const toInvite: Array<{ id: number; ref: StudentRef }> = [];
  const leftOut: SafetyLeftOut[] = [];

  for (const sid of orderedIds) {
    const s = studentById.get(sid);
    if (!s || alreadyInvited.has(sid)) continue;
    const ref: StudentRef = { id: s.id, code: s.code, name: s.name, whatsapp: s.whatsapp };
    if (s.status === 'archived') {
      leftOut.push({ student: ref, reason: 'archived' });
      continue;
    }
    if (!args.include_attended && attendedBefore.has(sid)) {
      leftOut.push({ student: ref, reason: 'attended' });
      continue;
    }
    toInvite.push({ id: s.id, ref });
  }

  return { toInvite, leftOut };
}

/**
 * BR-WA-48 (D-143): the changed or cancelled notice, one message in each group of the class that has a link.
 * Nothing is queued once the class has started: the row would be born expired.
 */
async function queueSafetyNoticeForGroups(opts: {
  db: BranchDb;
  centralD1: D1Database;
  d1: D1Database;
  branch: BranchContext;
  kind: 'safety_class_changed' | 'safety_class_cancelled';
  safetyClass: {
    id: number;
    name: string;
    class_date: string;
    start_time: string;
    place: string | null;
    change_stamp: number;
  };
  actor: User;
  at: string;
}): Promise<{ statements: D1PreparedStatement[]; result: Queued }> {
  const [settings, template, groups] = await Promise.all([
    getBranchSettings(opts.db),
    loadSafetyTemplate(opts.d1, opts.kind),
    loadSafetyClassGroups(opts.d1, opts.safetyClass.id),
  ]);

  const statements: D1PreparedStatement[] = [];
  const startMs = safetyClassStartMs(opts.safetyClass.class_date, opts.safetyClass.start_time);
  if (startMs > Date.parse(opts.at)) {
    for (const group of groups) {
      const target = safetyGroupTarget(group);
      if (!target) continue;
      const prepared = prepareEnqueueSafetyGroupMessage({
        d1: opts.d1,
        waSenderId: opts.branch.wa_sender_id,
        kind: opts.kind,
        template: template ?? null,
        group: { id: group.id, target },
        classId: opts.safetyClass.id,
        values: safetyMessageValues(settings.profile, opts.safetyClass),
        dedupeKey:
          opts.kind === 'safety_class_changed'
            ? `safetychg:${opts.safetyClass.id}:${opts.safetyClass.change_stamp}:g${group.id}`
            : `safetycxl:${opts.safetyClass.id}:g${group.id}`,
        expiresAt: new Date(startMs).toISOString(),
        actor: opts.actor,
        at: opts.at,
      });
      if (prepared.statement) statements.push(prepared.statement);
    }
  }

  const estimate = await computeEstimateForCount(
    opts.centralD1,
    opts.d1,
    opts.branch.wa_sender_id,
    statements.length,
    opts.at,
  );
  return { statements, result: { queued: statements.length, skipped: [], estimate } };
}

// EP-SAF-01: GET /api/safety-classes
export async function listBranchSafetyClasses(d1: D1Database, query: EpSaf01Query) {
  const today = todayBusinessDate();
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);

  const rows = await d1
    .prepare(
      `SELECT
         sc.*,
         COALESCE(SUM(CASE WHEN sca.status = 'invited' THEN 1 ELSE 0 END), 0) AS invited_count,
         COALESCE(SUM(CASE WHEN sca.status = 'present' THEN 1 ELSE 0 END), 0) AS present_count,
         COALESCE(SUM(CASE WHEN sca.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent_count,
         (SELECT json_group_array(json_object('id', g.id, 'name', g.name))
            FROM safety_class_groups scg
            INNER JOIN groups g ON g.id = scg.group_id
           WHERE scg.safety_class_id = sc.id) AS groups_json
       FROM safety_classes sc
       LEFT JOIN safety_class_attendance sca ON sca.safety_class_id = sc.id
       WHERE (?1 IS NULL OR sc.status = ?1)
         AND (?2 IS NULL OR sc.class_date >= ?2)
         AND (?3 IS NULL OR sc.class_date <= ?3)
       GROUP BY sc.id
       ORDER BY
         CASE WHEN sc.status = 'scheduled' AND sc.class_date >= ?4 THEN 0 ELSE 1 END ASC,
         CASE WHEN sc.status = 'scheduled' AND sc.class_date >= ?4 THEN sc.class_date END ASC,
         CASE WHEN sc.status = 'scheduled' AND sc.class_date >= ?4 THEN sc.start_time END ASC,
         sc.class_date DESC,
         sc.start_time DESC,
         sc.id DESC
       LIMIT ?5 OFFSET ?6`,
    )
    .bind(query.status ?? null, query.from ?? null, query.to ?? null, today, limit + 1, offset)
    .all<SafetyClassRawRow>();
  const hasMore = rows.results.length > limit;
  const page = hasMore ? rows.results.slice(0, limit) : rows.results;
  const nextCursor = hasMore ? String(offset + limit) : null;

  return epSaf01ResponseSchema.parse({
    items: page.map(mapSafetyClassRow),
    next_cursor: nextCursor,
  });
}

// EP-SAF-02: POST /api/safety-classes (Idem)
export async function createBranchSafetyClass(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: EpSaf02Request,
) {
  const today = todayBusinessDate();
  validateCalendarDate(req.class_date, 'class_date', { minDate: today, label: 'Class date' });

  const settings = await getBranchSettings(db);
  const name = req.name?.trim() || settings.safety_class.default_name;
  const place =
    req.place !== undefined ? req.place.trim() || null : settings.safety_class.default_place.trim() || null;
  const note = req.note?.trim() || null;
  const reminders = req.reminders ?? settings.safety_class.reminders;

  const [{ toInvite, leftOut }, classGroups, template] = await Promise.all([
    collectSafetyCandidates(d1, null, {
      group_ids: req.group_ids,
      student_ids: req.student_ids,
      include_attended: req.include_attended,
    }),
    loadLinkableGroups(d1, req.group_ids),
    loadSafetyTemplate(d1, 'safety_class_reminder'),
  ]);

  const at = nowISO();
  const classUid = uid();
  // D-143, BR-SAF-10: the ticked groups become the class's groups and each is told at once (BR-WA-47).
  const firstMessages = prepareSafetyFirstMessages({
    d1,
    waSenderId: branch.wa_sender_id,
    template: template ?? null,
    values: safetyMessageValues(settings.profile, {
      name,
      class_date: req.class_date,
      start_time: req.start_time,
      place,
    }),
    cls: { id: null, uid: classUid, class_date: req.class_date, start_time: req.start_time },
    groups: classGroups,
    actor,
    at,
  });
  const estimate = await computeEstimateForCount(
    centralD1,
    d1,
    branch.wa_sender_id,
    firstMessages.length,
    at,
  );

  const batch1: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO safety_classes (
          uid, name, class_date, start_time, place, note, reminders_json,
          status, change_stamp, copied_from_id, created_at, created_by, created_by_name, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'scheduled', 0, NULL, ?8, ?9, ?10, ?8)`,
      )
      .bind(
        classUid,
        name,
        req.class_date,
        req.start_time,
        place,
        note,
        JSON.stringify(reminders),
        at,
        actor.id,
        actor.name,
      ),
    ...toInvite.map((inv) =>
      d1
        .prepare(
          `INSERT OR IGNORE INTO safety_class_attendance (safety_class_id, student_id, status)
           VALUES ((SELECT id FROM safety_classes WHERE uid = ?1), ?2, 'invited')`,
        )
        .bind(classUid, inv.id),
    ),
    ...classGroups.map((group) =>
      d1
        .prepare(
          `INSERT OR IGNORE INTO safety_class_groups (safety_class_id, group_id, created_at)
           VALUES ((SELECT id FROM safety_classes WHERE uid = ?1), ?2, ?3)`,
        )
        .bind(classUid, group.id, at),
    ),
    ...firstMessages,
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'safety.created', 'safety_classes', (SELECT id FROM safety_classes WHERE uid = ?5), NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        classUid,
        `Created Road Safety Class "${name}" on ${req.class_date} (${toInvite.length} invited, ${classGroups.length} group(s))`,
        JSON.stringify({
          name,
          class_date: req.class_date,
          start_time: req.start_time,
          invited: toInvite.length,
          group_ids: classGroups.map((g) => g.id),
        }),
        client,
      ),
  ];

  if (idem) {
    batch1.push(buildIdempotencyD1Insert(d1, idem, actor.id, classUid, at));
  }

  await d1.batch(batch1);

  const createdRow = await d1
    .prepare('SELECT id FROM safety_classes WHERE uid = ?1 LIMIT 1')
    .bind(classUid)
    .first<{ id: number }>();
  if (!createdRow) throw new AppError('INTERNAL');

  const fullRow = await findSafetyClassJoinedOrThrow(d1, createdRow.id);

  const responseBody = epSaf02ResponseSchema.parse({
    safety_class: mapSafetyClassRow(fullRow),
    invited: toInvite.length,
    left_out: leftOut,
    estimate,
  });

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}

// EP-SAF-03: GET /api/safety-classes/:id
export async function getBranchSafetyClassDetail(d1: D1Database, classId: number) {
  const [row, attendanceRows] = await Promise.all([
    findSafetyClassJoinedOrThrow(d1, classId),
    loadAttendanceJoined(d1, classId),
  ]);

  const reminders = parseRemindersJson(row.reminders_json);
  const remindersSent = [];
  for (let i = 0; i < reminders.length; i += 1) {
    const prefix = `safety:${classId}:${row.change_stamp}:${i}:`;
    const stats = await d1
      .prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status IN ('sent', 'sent_manual') THEN 1 ELSE 0 END), 0) AS sent,
           COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed,
           COALESCE(SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END), 0) AS expired
         FROM wa_outbox
         WHERE dedupe_key LIKE ?1 ESCAPE '\\'`,
      )
      .bind(`${escapeLike(prefix)}%`)
      .first<{ total: number; sent: number; failed: number; expired: number }>();

    remindersSent.push({
      index: i,
      queued: Number(stats?.total ?? 0),
      sent: Number(stats?.sent ?? 0),
      failed: Number(stats?.failed ?? 0),
      expired: Number(stats?.expired ?? 0),
    });
  }

  return epSaf03ResponseSchema.parse({
    safety_class: mapSafetyClassRow(row),
    attendance: attendanceRows.map(mapAttendanceRow),
    reminders_sent: remindersSent,
  });
}

// EP-SAF-04: PATCH /api/safety-classes/:id
export async function updateBranchSafetyClass(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  classId: number,
  req: EpSaf04Request,
) {
  const existing = await findSafetyClassJoinedOrThrow(d1, classId);
  if (existing.status === 'cancelled' || existing.status === 'done') {
    throw new AppError('CLASS_NOT_EDITABLE');
  }

  const today = todayBusinessDate();
  if (req.class_date !== undefined) {
    validateCalendarDate(req.class_date, 'class_date', { minDate: today, label: 'Class date' });
  }

  const nextName = req.name?.trim() || existing.name;
  const nextDate = req.class_date ?? existing.class_date;
  const nextTime = req.start_time ?? existing.start_time;
  const nextPlace = req.place !== undefined ? req.place.trim() || null : existing.place;
  const nextNote = req.note !== undefined ? req.note.trim() || null : existing.note;
  const nextReminders =
    req.reminders !== undefined ? JSON.stringify(req.reminders) : existing.reminders_json;

  const scheduleOrPlaceChanged =
    nextDate !== existing.class_date ||
    nextTime !== existing.start_time ||
    nextPlace !== existing.place;

  let nextChangeStamp = existing.change_stamp;
  if (scheduleOrPlaceChanged) {
    const priorReminder = await d1
      .prepare(`SELECT id FROM wa_outbox WHERE dedupe_key LIKE ?1 ESCAPE '\\' LIMIT 1`)
      .bind(`${escapeLike(`safety:${classId}:`)}%`)
      .first<{ id: number }>();
    if (priorReminder) {
      nextChangeStamp = existing.change_stamp + 1;
    }
  }

  const at = nowISO();
  const batchStmts: D1PreparedStatement[] = [
    d1
      .prepare(
        `UPDATE safety_classes
            SET name = ?1,
                class_date = ?2,
                start_time = ?3,
                place = ?4,
                note = ?5,
                reminders_json = ?6,
                change_stamp = ?7,
                updated_at = ?8
          WHERE id = ?9`,
      )
      .bind(nextName, nextDate, nextTime, nextPlace, nextNote, nextReminders, nextChangeStamp, at, classId),
  ];

  if (scheduleOrPlaceChanged) {
    // Unsent reminders are cancelled. The first message is not: it is rewritten below (BR-WA-48).
    batchStmts.push(
      d1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'cancelled',
                  last_error = 'Road Safety Class updated'
            WHERE status = 'pending'
              AND dedupe_key LIKE ?1 ESCAPE '\\'
              AND dedupe_key NOT LIKE ?2 ESCAPE '\\'`,
        )
        .bind(`${escapeLike(`safety:${classId}:`)}%`, `${escapeLike(`safety:${classId}:new:`)}%`),
    );
  }

  // BR-WA-48 (D-143): a first message still waiting takes the new details and stays queued.
  const [settings, reminderTemplate] = await Promise.all([
    getBranchSettings(db),
    loadSafetyTemplate(d1, 'safety_class_reminder'),
  ]);
  const rewrite = prepareRewriteWaitingSafetyFirstMessages({
    d1,
    classId,
    template: reminderTemplate ?? null,
    values: safetyMessageValues(settings.profile, {
      name: nextName,
      class_date: nextDate,
      start_time: nextTime,
      place: nextPlace,
    }),
    expiresAt: new Date(safetyClassStartMs(nextDate, nextTime)).toISOString(),
  });
  if (rewrite) batchStmts.push(rewrite);

  let notified: Queued | null = null;
  if (req.notify) {
    const noticeRes = await queueSafetyNoticeForGroups({
      db,
      centralD1,
      d1,
      branch,
      kind: 'safety_class_changed',
      safetyClass: {
        id: classId,
        name: nextName,
        class_date: nextDate,
        start_time: nextTime,
        place: nextPlace,
        change_stamp: nextChangeStamp,
      },
      actor,
      at,
    });
    batchStmts.push(...noticeRes.statements);
    notified = noticeRes.result;
  }

  batchStmts.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'safety.updated', 'safety_classes', ?5, NULL, ?6, ?7, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        classId,
        `Updated Road Safety Class "${nextName}"`,
        JSON.stringify({
          class_date: existing.class_date,
          start_time: existing.start_time,
          place: existing.place,
          change_stamp: existing.change_stamp,
        }),
        JSON.stringify({
          class_date: nextDate,
          start_time: nextTime,
          place: nextPlace,
          change_stamp: nextChangeStamp,
        }),
        client,
      ),
  );

  await d1.batch(batchStmts);
  const updated = await findSafetyClassJoinedOrThrow(d1, classId);
  return epSaf04ResponseSchema.parse({
    safety_class: mapSafetyClassRow(updated),
    notified,
  });
}

// EP-SAF-05: POST /api/safety-classes/:id/cancel
export async function cancelBranchSafetyClass(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  classId: number,
  req: EpSaf05Request,
) {
  const existing = await findSafetyClassJoinedOrThrow(d1, classId);
  if (existing.status === 'cancelled' || existing.status === 'done') {
    throw new AppError('CLASS_NOT_EDITABLE');
  }

  const at = nowISO();
  const batchStmts: D1PreparedStatement[] = [
    d1
      .prepare(`UPDATE safety_classes SET status = 'cancelled', updated_at = ?1 WHERE id = ?2`)
      .bind(at, classId),
    d1
      .prepare(
        `UPDATE wa_outbox
            SET status = 'cancelled',
                last_error = 'Road Safety Class cancelled'
          WHERE status = 'pending'
            AND dedupe_key LIKE ?1 ESCAPE '\\'`,
      )
      .bind(`${escapeLike(`safety:${classId}:`)}%`),
  ];

  let notified: Queued | null = null;
  if (req.notify) {
    const noticeRes = await queueSafetyNoticeForGroups({
      db,
      centralD1,
      d1,
      branch,
      kind: 'safety_class_cancelled',
      safetyClass: existing,
      actor,
      at,
    });
    batchStmts.push(...noticeRes.statements);
    notified = noticeRes.result;
  }

  batchStmts.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'safety.cancelled', 'safety_classes', ?5, NULL, ?6, ?7, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        classId,
        `Cancelled Road Safety Class "${existing.name}"`,
        JSON.stringify({ status: existing.status }),
        JSON.stringify({ status: 'cancelled' }),
        client,
      ),
  );

  await d1.batch(batchStmts);
  const updated = await findSafetyClassJoinedOrThrow(d1, classId);
  return epSaf04ResponseSchema.parse({
    safety_class: mapSafetyClassRow(updated),
    notified,
  });
}

// EP-SAF-06: POST /api/safety-classes/:id/invitees (Idem)
export async function addSafetyClassInvitees(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  classId: number,
  req: EpSaf06Request,
) {
  const existing = await findSafetyClassJoinedOrThrow(d1, classId);
  if (existing.status === 'cancelled' || existing.status === 'done') {
    throw new AppError('CLASS_NOT_EDITABLE');
  }

  const [{ toInvite, leftOut }, requestedGroups, linkedGroups, toldRows] = await Promise.all([
    collectSafetyCandidates(d1, classId, {
      group_ids: req.group_ids,
      student_ids: req.student_ids,
      include_attended: req.include_attended,
    }),
    loadLinkableGroups(d1, req.group_ids),
    d1
      .prepare('SELECT group_id FROM safety_class_groups WHERE safety_class_id = ?1')
      .bind(classId)
      .all<{ group_id: number }>(),
    d1
      .prepare(
        `SELECT dedupe_key FROM wa_outbox
          WHERE related_type = 'safety_class' AND related_id = ?1 AND dedupe_key LIKE ?2`,
      )
      .bind(classId, `safety:${classId}:new:g%`)
      .all<{ dedupe_key: string }>(),
  ]);
  // D-143, BR-SAF-10: a group ticked here joins the class's groups, and a group not told yet is told at once.
  // That covers a group that was linked while it could not be told (no link, the message off, no number).
  const alreadyLinked = new Set(linkedGroups.results.map((r) => r.group_id));
  const newGroups = requestedGroups.filter((g) => !alreadyLinked.has(g.id));
  const told = new Set(toldRows.results.map((r) => r.dedupe_key));
  const untoldGroups = requestedGroups.filter((g) => !told.has(`safety:${classId}:new:g${g.id}`));

  const at = nowISO();
  const batchStmts: D1PreparedStatement[] = toInvite.map((inv) =>
    d1
      .prepare(
        `INSERT OR IGNORE INTO safety_class_attendance (safety_class_id, student_id, status)
         VALUES (?1, ?2, 'invited')`,
      )
      .bind(classId, inv.id),
  );
  batchStmts.push(
    ...newGroups.map((group) =>
      d1
        .prepare(
          `INSERT OR IGNORE INTO safety_class_groups (safety_class_id, group_id, created_at)
           VALUES (?1, ?2, ?3)`,
        )
        .bind(classId, group.id, at),
    ),
  );

  let firstMessages: D1PreparedStatement[] = [];
  if (untoldGroups.length > 0) {
    const [settings, template] = await Promise.all([
      getBranchSettings(db),
      loadSafetyTemplate(d1, 'safety_class_reminder'),
    ]);
    firstMessages = prepareSafetyFirstMessages({
      d1,
      waSenderId: branch.wa_sender_id,
      template: template ?? null,
      values: safetyMessageValues(settings.profile, existing),
      cls: existing,
      groups: untoldGroups,
      actor,
      at,
    });
    batchStmts.push(...firstMessages);
  }

  // The audit row goes with every change of this call: an invitee, a group linked, or a group told.
  if (toInvite.length > 0 || newGroups.length > 0 || firstMessages.length > 0) {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, 'safety.invitees_added', 'safety_classes', ?5, NULL, ?6, NULL, ?7, ?8)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          classId,
          `Added ${toInvite.length} invitee(s) and ${newGroups.length} group(s) to "${existing.name}" (${firstMessages.length} group(s) told)`,
          JSON.stringify({
            invited: toInvite.length,
            group_ids: newGroups.map((g) => g.id),
            told: firstMessages.length,
          }),
          client,
        ),
    );
  }

  const responseBody = epSaf06ResponseSchema.parse({
    invited: toInvite.length,
    left_out: leftOut,
  });

  if (idem) {
    batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, existing.uid, at));
  }
  if (batchStmts.length > 0) {
    await d1.batch(batchStmts);
  }
  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}

// EP-SAF-07: DELETE /api/safety-classes/:id/invitees/:studentId
export async function removeSafetyClassInvitee(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  classId: number,
  studentId: number,
) {
  const existing = await findSafetyClassJoinedOrThrow(d1, classId);
  const row = await d1
    .prepare(
      'SELECT id, status FROM safety_class_attendance WHERE safety_class_id = ?1 AND student_id = ?2 LIMIT 1',
    )
    .bind(classId, studentId)
    .first<{ id: number; status: string }>();
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'invitee' });
  }
  if (row.status !== 'invited') {
    throw new AppError('INVITEE_MARKED');
  }

  const at = nowISO();
  await d1.batch([
    d1
      .prepare('DELETE FROM safety_class_attendance WHERE safety_class_id = ?1 AND student_id = ?2')
      .bind(classId, studentId),
    // D-143: no Road Safety message is personal, so there is none to cancel (BR-SAF-09).
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'safety.invitee_removed', 'safety_classes', ?5, ?6, ?7, NULL, NULL, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        classId,
        studentId,
        `Removed student #${studentId} from "${existing.name}"`,
        client,
      ),
  ]);
}

// EP-SAF-08: PUT /api/safety-classes/:id/attendance
export async function markSafetyClassAttendance(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  classId: number,
  req: EpSaf08Request,
) {
  const existing = await findSafetyClassJoinedOrThrow(d1, classId);
  if (existing.status === 'cancelled') {
    throw new AppError('CLASS_NOT_EDITABLE');
  }
  const today = todayBusinessDate();
  if (today < existing.class_date) {
    throw new AppError('ATTENDANCE_TOO_EARLY');
  }

  const currentAttendance = await loadAttendanceJoined(d1, classId);
  const invitedIds = new Set(currentAttendance.map((a) => a.student_id));
  for (const mark of req.marks) {
    if (!invitedIds.has(mark.student_id)) {
      throw new AppError('VALIDATION', {
        fields: { marks: `Student #${mark.student_id} is not invited to this class.` },
      });
    }
  }

  const at = nowISO();
  const statusMap = new Map(currentAttendance.map((a) => [a.student_id, a.status]));
  const stmts: D1PreparedStatement[] = [];
  for (const mark of req.marks) {
    statusMap.set(mark.student_id, mark.status);
    if (mark.status === 'invited') {
      stmts.push(
        d1
          .prepare(
            `UPDATE safety_class_attendance
                SET status = 'invited',
                    marked_at = NULL,
                    marked_by = NULL,
                    marked_by_name = NULL
              WHERE safety_class_id = ?1 AND student_id = ?2`,
          )
          .bind(classId, mark.student_id),
      );
    } else {
      stmts.push(
        d1
          .prepare(
            `UPDATE safety_class_attendance
                SET status = ?1,
                    marked_at = ?2,
                    marked_by = ?3,
                    marked_by_name = ?4
              WHERE safety_class_id = ?5 AND student_id = ?6`,
          )
          .bind(mark.status, at, actor.id, actor.name, classId, mark.student_id),
      );
    }
  }

  const stillInvitedCount = Array.from(statusMap.values()).filter((s) => s === 'invited').length;
  const nextClassStatus = stillInvitedCount === 0 && statusMap.size > 0 ? 'done' : 'scheduled';
  stmts.push(
    d1
      .prepare('UPDATE safety_classes SET status = ?1, updated_at = ?2 WHERE id = ?3')
      .bind(nextClassStatus, at, classId),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'safety.attendance', 'safety_classes', ?5, NULL, ?6, ?7, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        classId,
        `Updated attendance on "${existing.name}" (${req.marks.length} mark(s))`,
        JSON.stringify({ status: existing.status }),
        JSON.stringify({ status: nextClassStatus, marks: req.marks.length }),
        client,
      ),
  );

  await d1.batch(stmts);
  const [updatedRow, updatedAttendance] = await Promise.all([
    findSafetyClassJoinedOrThrow(d1, classId),
    loadAttendanceJoined(d1, classId),
  ]);

  return epSaf08ResponseSchema.parse({
    safety_class: mapSafetyClassRow(updatedRow),
    attendance: updatedAttendance.map(mapAttendanceRow),
  });
}

// EP-SAF-09: POST /api/safety-classes/:id/copy (Idem)
export async function copySafetyClassToNext(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  sourceId: number,
  req: EpSaf09Request,
) {
  const source = await findSafetyClassJoinedOrThrow(d1, sourceId);
  const today = todayBusinessDate();
  validateCalendarDate(req.class_date, 'class_date', { minDate: today, label: 'Class date' });

  const sourceAttendance = await loadAttendanceJoined(d1, sourceId);
  const inviteeIds = sourceAttendance
    .filter((a) => (a.status === 'absent' || a.status === 'invited') && a.student_status !== 'archived')
    .map((a) => a.student_id);

  const at = nowISO();
  const newUid = uid();
  // D-143, BR-SAF-05: the new class takes the source's groups and each is told at once.
  const [settings, template, sourceGroups] = await Promise.all([
    getBranchSettings(db),
    loadSafetyTemplate(d1, 'safety_class_reminder'),
    loadSafetyClassGroups(d1, sourceId),
  ]);
  const stmts: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO safety_classes (
          uid, name, class_date, start_time, place, note, reminders_json,
          status, change_stamp, copied_from_id, created_at, created_by, created_by_name, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'scheduled', 0, ?8, ?9, ?10, ?11, ?9)`,
      )
      .bind(
        newUid,
        source.name,
        req.class_date,
        req.start_time,
        source.place,
        source.note,
        source.reminders_json,
        sourceId,
        at,
        actor.id,
        actor.name,
      ),
    ...inviteeIds.map((sid) =>
      d1
        .prepare(
          `INSERT OR IGNORE INTO safety_class_attendance (safety_class_id, student_id, status)
           VALUES ((SELECT id FROM safety_classes WHERE uid = ?1), ?2, 'invited')`,
        )
        .bind(newUid, sid),
    ),
    d1
      .prepare(
        `INSERT INTO safety_class_groups (safety_class_id, group_id, created_at)
         SELECT (SELECT id FROM safety_classes WHERE uid = ?1), scg.group_id, ?2
           FROM safety_class_groups scg
          WHERE scg.safety_class_id = ?3`,
      )
      .bind(newUid, at, sourceId),
    ...prepareSafetyFirstMessages({
      d1,
      waSenderId: branch.wa_sender_id,
      template: template ?? null,
      values: safetyMessageValues(settings.profile, {
        name: source.name,
        class_date: req.class_date,
        start_time: req.start_time,
        place: source.place,
      }),
      cls: { id: null, uid: newUid, class_date: req.class_date, start_time: req.start_time },
      groups: sourceGroups,
      actor,
      at,
    }),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'safety.copied', 'safety_classes', (SELECT id FROM safety_classes WHERE uid = ?5), NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        newUid,
        `Created follow-up Road Safety Class from #${sourceId} (${inviteeIds.length} invited)`,
        JSON.stringify({ copied_from_id: sourceId, class_date: req.class_date, invited: inviteeIds.length }),
        client,
      ),
  ];

  if (idem) {
    stmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, newUid, at));
  }
  await d1.batch(stmts);

  const created = await d1
    .prepare('SELECT id FROM safety_classes WHERE uid = ?1 LIMIT 1')
    .bind(newUid)
    .first<{ id: number }>();
  if (!created) throw new AppError('INTERNAL');

  const fullRow = await findSafetyClassJoinedOrThrow(d1, created.id);
  const responseBody = epSaf09ResponseSchema.parse({
    safety_class: mapSafetyClassRow(fullRow),
    invited: inviteeIds.length,
  });

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}

// EP-SAF-10: GET /api/safety-classes/candidates
export async function listSafetyClassCandidates(d1: D1Database, query: EpSaf10Query) {
  const groupIdsJson = query.group_ids
    ? JSON.stringify(query.group_ids.split(',').map(Number))
    : null;
  const searchLike =
    query.q && query.q.trim().length > 0
      ? `%${escapeLike(query.q.trim().toLowerCase())}%`
      : null;

  const rows = await d1
    .prepare(
      `SELECT
         s.id, s.code, s.name, s.whatsapp,
         g.id AS group_id, g.name AS group_name,
         (
           SELECT sc.class_date
           FROM safety_class_attendance sca
           INNER JOIN safety_classes sc ON sc.id = sca.safety_class_id
           WHERE sca.student_id = s.id
             AND sca.status = 'present'
             AND sc.status != 'cancelled'
           ORDER BY sc.class_date DESC
           LIMIT 1
         ) AS attended_on
       FROM students s
       LEFT JOIN group_members gm ON gm.student_id = s.id
       LEFT JOIN groups g ON g.id = gm.group_id
       WHERE s.status = 'active'
         AND (?1 IS NULL OR gm.group_id IN (SELECT value FROM json_each(?1)))
         AND (
           ?2 IS NULL
           OR LOWER(s.name) LIKE ?2 ESCAPE '\\'
           OR LOWER(s.code) LIKE ?2 ESCAPE '\\'
           OR s.whatsapp LIKE ?2 ESCAPE '\\'
         )
       ORDER BY s.name ASC, s.id ASC
       LIMIT 200`,
    )
    .bind(groupIdsJson, searchLike)
    .all<{
    id: number;
    code: string;
    name: string;
    whatsapp: string;
    group_id: number | null;
    group_name: string | null;
    attended_on: string | null;
  }>();

  return epSaf10ResponseSchema.parse({
    items: rows.results.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      whatsapp: r.whatsapp,
      group: r.group_id && r.group_name ? { id: r.group_id, name: r.group_name } : null,
      attended_on: r.attended_on,
    })),
  });
}
