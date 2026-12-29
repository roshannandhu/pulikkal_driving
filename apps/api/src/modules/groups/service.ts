import { deriveGroupState, genderRequiredMessage } from '../../lib/group-rules';
import { todayIST } from '@pulikkal/shared/dates';
import {
  epGrp01ResponseSchema,
  epGrp02ResponseSchema,
  epGrp03ResponseSchema,
  epGrp04ResponseSchema,
  epGrp05ResponseSchema,
  epGrp08ResponseSchema,
  epGrp09ResponseSchema,
  epGrp10ResponseSchema,
  epGrp11ResponseSchema,
  epGrp12DryRunResponseSchema,
  epGrp12RunResponseSchema,
  epGrp13DryRunResponseSchema,
  epGrp13RunResponseSchema,
} from '@pulikkal/shared/schemas/groups';
import type {
  BringInSkip,
  ClientKind,
  EpGrp01Query,
  EpGrp02Request,
  EpGrp04Request,
  EpGrp05Request,
  EpGrp08Request,
  EpGrp09Request,
  EpGrp10Request,
  EpGrp12Request,
  EpGrp13Request,
  Estimate,
  GroupGender,
  GroupMember,
  GroupStep,
  SkipReason,
  StudentRef,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { BranchContext, IdempotencyContext } from '../../env';
import { AppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { now, nowISO, todayBusinessDate } from '../../lib/time';
import {
  prepareEnqueue,
  prepareEnqueueAddMemberJob,
  prepareEnqueueCheckMembersJob,
} from '../../wa/enqueue';
import {
  estimateSendWindow,
  getAllSenderCounts,
  istDayHourMin,
  type SenderCountSnapshot,
  type SenderLimitConfig,
} from '../../wa/limits';
import { getBranchSettings } from '../settings/service';
import { validateCalendarDate } from '../students/service';
import {
  cancelPendingAddMemberForStudentStatement,
  getGroupCountsMap,
  incrementSenderAddsToday,
  isGroupUsableStatus,
  loadExistingAddOutboxStatusMap,
  loadInviteKeysOfDay,
  loadSenderDirectAddContext,
  mapGroupRow,
  prepareBringMemberIntoGroup,
  releaseEndedAddKeyStatement,
  type GroupRawRow,
} from './placement';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

interface GroupMemberJoinedRow {
  member_id: number;
  group_id: number;
  group_gender: string;
  student_id: number;
  student_uid: string;
  student_code: string;
  student_name: string;
  student_whatsapp: string;
  student_status: string;
  student_gender: string | null;
  wa_blocked: number;
  wa_invalid: number;
  source: string;
  added_at: string;
  added_by_name: string;
  invite_sent_at: string | null;
  wa_added_at: string | null;
  add_queued_at: string | null;
  add_error: string | null;
}

interface BranchStudentRow {
  id: number;
  uid: string;
  code: string;
  name: string;
  whatsapp: string;
  gender: string | null;
  status: string;
  wa_blocked: number;
  wa_invalid: number;
}

function buildGroupName(
  pattern: string,
  shortName: string,
  gender: 'male' | 'female',
  startDate: string,
): string {
  const [year, month] = startDate.split('-');
  const monthShort = SHORT_MONTHS[Number(month) - 1] ?? '';
  return pattern
    .replaceAll('{branch}', shortName)
    .replaceAll('{gender}', gender === 'male' ? 'Boys' : 'Girls')
    .replaceAll('{month}', monthShort)
    .replaceAll('{year}', year ?? '')
    .trim()
    .slice(0, 60);
}

function toStudentRefRow(s: {
  id: number;
  code: string;
  name: string;
  whatsapp: string;
}): StudentRef {
  return {
    id: s.id,
    code: s.code,
    name: s.name,
    whatsapp: s.whatsapp,
  };
}

function mapMemberRow(row: GroupMemberJoinedRow): GroupMember {
  return {
    student: {
      id: row.student_id,
      code: row.student_code,
      name: row.student_name,
      whatsapp: row.student_whatsapp,
    },
    source:
      row.source === 'learners_passed'
        ? 'learners_passed'
        : row.source === 'enrolment'
          ? 'enrolment'
          : 'manual',
    added_at: row.added_at,
    added_by_name: row.added_by_name,
    invite_sent_at: row.invite_sent_at,
    wa_added_at: row.wa_added_at,
    add_queued_at: row.add_queued_at,
    add_error:
      row.add_error === 'refused' || row.add_error === 'not_admin' || row.add_error === 'failed'
        ? row.add_error
        : null,
    // BR-GRP-17, D-129: the chip and the "Wrong group" mark, from the same function the student rows use.
    ...deriveGroupState(row, row.student_gender as GroupGender | null, row.group_gender as GroupGender),
  };
}

async function findGroupRawOrThrow(d1: D1Database, id: number): Promise<GroupRawRow> {
  const row = await d1.prepare('SELECT * FROM groups WHERE id = ?1 LIMIT 1').bind(id).first<GroupRawRow>();
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'group' });
  }
  return row;
}

async function loadGroupMembersJoined(d1: D1Database, groupId: number): Promise<GroupMemberJoinedRow[]> {
  const res = await d1
    .prepare(
      `SELECT
         gm.id AS member_id, gm.group_id, g.gender AS group_gender, gm.student_id, gm.source, gm.added_at, gm.added_by_name,
         gm.invite_sent_at, gm.wa_added_at, gm.add_queued_at, gm.add_error,
         s.uid AS student_uid, s.code AS student_code, s.name AS student_name,
         s.whatsapp AS student_whatsapp, s.status AS student_status, s.gender AS student_gender,
         s.wa_blocked, s.wa_invalid
       FROM group_members gm
       INNER JOIN groups g ON g.id = gm.group_id
       INNER JOIN students s ON s.id = gm.student_id
       WHERE gm.group_id = ?1
       ORDER BY (gm.wa_added_at IS NOT NULL) ASC, gm.added_at DESC, gm.id DESC`,
    )
    .bind(groupId)
    .all<GroupMemberJoinedRow>();
  return res.results;
}

async function loadSenderLimitRow(
  centralD1: D1Database,
  waSenderId: number | null,
): Promise<SenderLimitConfig | null> {
  if (waSenderId === null) return null;
  const row = await centralD1
    .prepare(
      `SELECT id, status, paused, paused_reason, per_hour, per_day, adds_per_day,
              gap_min_s, gap_max_s, send_from_min, send_to_min
       FROM wa_senders
       WHERE id = ?1
       LIMIT 1`,
    )
    .bind(waSenderId)
    .first<SenderLimitConfig>();
  return row ?? null;
}

/** The time for `count` messages to go out (BR-WA-38): `minutes` is -1 when the branch has no sender. */
function queueEstimate(
  sender: SenderLimitConfig | null,
  countsMap: Map<number, SenderCountSnapshot>,
  pendingAhead: number,
  count: number,
  at: string,
): Estimate {
  if (!sender) return { count, minutes: -1, finishes_at: at, spills_to_next_day: false };
  return estimateSendWindow(
    sender,
    countsMap.get(sender.id) ?? { sent_this_hour: 0, sent_today: 0, added_today: 0 },
    pendingAhead,
    count,
    now(),
  );
}

async function loadTemplateRow(d1: D1Database, kind: string): Promise<{ body: string; enabled: number } | null> {
  const row = await d1
    .prepare('SELECT body, enabled FROM wa_templates WHERE kind = ?1 LIMIT 1')
    .bind(kind)
    .first<{ body: string; enabled: number }>();
  return row ?? null;
}

async function checkOverlap(
  d1: D1Database,
  startDate: string,
  endDate: string,
  excludeIds: number[] = [],
): Promise<boolean> {
  const existing = await d1
    .prepare('SELECT id, start_date, end_date FROM groups WHERE archived = 0')
    .all<{ id: number; start_date: string; end_date: string }>();
  const excluded = new Set(excludeIds);
  return existing.results.some(
    (g) => !excluded.has(g.id) && startDate <= g.end_date && endDate >= g.start_date,
  );
}

// EP-GRP-01: GET /api/groups
export async function listBranchGroups(
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  query: EpGrp01Query,
) {
  const archivedFlag = query.archived === 'yes' ? 1 : 0;
  const [groupRows, unplacedRow, senderCtx] = await Promise.all([
    d1
      .prepare(
        `SELECT * FROM groups
         WHERE archived = ?1
         ORDER BY start_date DESC, gender ASC, id DESC`,
      )
      .bind(archivedFlag)
      .all<GroupRawRow>(),
    d1
      .prepare(
        `SELECT COUNT(*) AS c
         FROM students
         WHERE status = 'active'
           AND NOT (
             (category IN ('learning_licence', 'licence_only') AND stage = 'licence_issued')
             OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
           )
           AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = students.id)`,
      )
      .first<{ c: number }>(),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
  ]);

  const countsMap = await getGroupCountsMap(
    d1,
    groupRows.results.map((r) => r.id),
  );
  const addsPerDay = senderCtx.sender?.adds_per_day ?? 0;

  return epGrp01ResponseSchema.parse({
    items: groupRows.results.map((r) => mapGroupRow(r, countsMap.get(r.id), addsPerDay)),
    unplaced: Number(unplacedRow?.c ?? 0),
  });
}

// EP-GRP-02: POST /api/groups/batch (Idem)
export async function createBatchGroupPeriod(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: EpGrp02Request,
) {
  validateCalendarDate(req.start_date, 'start_date', { label: 'Start date' });
  validateCalendarDate(req.end_date, 'end_date', { minDate: req.start_date, label: 'End date' });

  if (await checkOverlap(d1, req.start_date, req.end_date)) {
    throw new AppError('GROUP_PERIOD_OVERLAP');
  }

  const [settings, senderCtx, groupInviteTpl, unplacedCandidates] = await Promise.all([
    getBranchSettings(db),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
    loadTemplateRow(d1, 'group_invite'),
    d1
      .prepare(
        `SELECT id, uid, code, name, whatsapp, gender, status, wa_blocked, wa_invalid
         FROM students
         WHERE status = 'active'
           AND enrol_date >= ?1
           AND enrol_date <= ?2
           AND gender IN ('male', 'female')
           AND NOT (
             (category IN ('learning_licence', 'licence_only') AND stage = 'licence_issued')
             OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
           )
           AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = students.id)
         ORDER BY id ASC`,
      )
      .bind(req.start_date, req.end_date)
      .all<BranchStudentRow>(),
  ]);

  const at = nowISO();
  const today = todayBusinessDate();
  const maleUid = uid();
  const femaleUid = uid();
  const maleName = buildGroupName(
    settings.groups.name_pattern,
    settings.profile.short_name,
    'male',
    req.start_date,
  );
  const femaleName = buildGroupName(
    settings.groups.name_pattern,
    settings.profile.short_name,
    'female',
    req.start_date,
  );

  const insertGroupSql = `INSERT INTO groups (
    uid, name, gender, start_date, end_date, wa_status, wa_group_jid, invite_link, wa_error,
    archived, created_at, created_by, created_by_name
  ) VALUES (?1, ?2, ?3, ?4, ?5, 'manual', NULL, ?6, NULL, 0, ?7, ?8, ?9)`;

  const batchStmts: D1PreparedStatement[] = [
    d1
      .prepare(insertGroupSql)
      .bind(
        maleUid,
        maleName,
        'male',
        req.start_date,
        req.end_date,
        req.male_invite_link,
        at,
        actor.id,
        actor.name,
      ),
    d1
      .prepare(insertGroupSql)
      .bind(
        femaleUid,
        femaleName,
        'female',
        req.start_date,
        req.end_date,
        req.female_invite_link,
        at,
        actor.id,
        actor.name,
      ),
  ];

  let placed = 0;
  let totalAddIncrements = 0;
  const addsState = { addedToday: senderCtx.addedToday };

  for (const s of unplacedCandidates.results) {
    const isMale = s.gender === 'male';
    const isFemale = s.gender === 'female';
    if (!isMale && !isFemale) continue;

    const targetUid = isMale ? maleUid : femaleUid;
    const targetName = isMale ? maleName : femaleName;
    const targetLink = isMale ? req.male_invite_link : req.female_invite_link;
    placed += 1;

    batchStmts.push(
      d1
        .prepare(
          `INSERT OR IGNORE INTO group_members (
            group_id, student_id, source, added_at, added_by, added_by_name
          ) VALUES ((SELECT id FROM groups WHERE uid = ?1), ?2, 'enrolment', ?3, ?4, ?5)`,
        )
        .bind(targetUid, s.id, at, actor.id, actor.name),
    );

    const res = await prepareBringMemberIntoGroup({
      d1,
      group: {
        id: null,
        uid: targetUid,
        name: targetName,
        wa_status: 'manual',
        wa_group_jid: null,
        invite_link: targetLink,
      },
      member: { wa_added_at: null, add_queued_at: null, invite_sent_at: null },
      student: s,
      sender: senderCtx.sender,
      addsState,
      branchName: settings.profile.name,
      branchPhone: settings.profile.phone,
      groupInviteTemplate: groupInviteTpl,
      actor,
      today,
      at,
    });
    batchStmts.push(...res.statements);
    totalAddIncrements += res.addQueuedIncrement;
  }

  batchStmts.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'group.batch_create', 'groups', (SELECT id FROM groups WHERE uid = ?5), NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        maleUid,
        `Created batch groups ${maleName} and ${femaleName} (${req.start_date} to ${req.end_date})`,
        JSON.stringify({ start_date: req.start_date, end_date: req.end_date, maleName, femaleName, placed }),
        client,
      ),
  );

  if (idem) {
    batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, maleUid, at));
  }

  await d1.batch(batchStmts);

  if (totalAddIncrements > 0 && branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(centralD1, branch.wa_sender_id, totalAddIncrements);
  }

  const [maleRow, femaleRow] = await Promise.all([
    d1.prepare('SELECT * FROM groups WHERE uid = ?1 LIMIT 1').bind(maleUid).first<GroupRawRow>(),
    d1.prepare('SELECT * FROM groups WHERE uid = ?1 LIMIT 1').bind(femaleUid).first<GroupRawRow>(),
  ]);

  if (!maleRow || !femaleRow) {
    throw new AppError('INTERNAL');
  }

  const countsMap = await getGroupCountsMap(d1, [maleRow.id, femaleRow.id]);
  const addsPerDay = senderCtx.sender?.adds_per_day ?? 0;

  const responseBody = epGrp02ResponseSchema.parse({
    groups: [
      mapGroupRow(maleRow, countsMap.get(maleRow.id), addsPerDay),
      mapGroupRow(femaleRow, countsMap.get(femaleRow.id), addsPerDay),
    ],
    placed,
  });

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}

// EP-GRP-03: GET /api/groups/:id
export async function getBranchGroupDetail(
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  groupId: number,
) {
  const [groupRow, memberRows, countsMap, senderCtx] = await Promise.all([
    findGroupRawOrThrow(d1, groupId),
    loadGroupMembersJoined(d1, groupId),
    getGroupCountsMap(d1, [groupId]),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
  ]);

  return epGrp03ResponseSchema.parse({
    group: mapGroupRow(groupRow, countsMap.get(groupId), senderCtx.sender?.adds_per_day ?? 0),
    members: memberRows.map(mapMemberRow),
  });
}

// EP-GRP-04: PATCH /api/groups/:id
export async function updateBranchGroup(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  groupId: number,
  req: EpGrp04Request,
) {
  const existing = await findGroupRawOrThrow(d1, groupId);

  const nextStart = req.start_date ?? existing.start_date;
  const nextEnd = req.end_date ?? existing.end_date;
  if (req.start_date !== undefined) {
    validateCalendarDate(nextStart, 'start_date', { label: 'Start date' });
  }
  if (req.end_date !== undefined || req.start_date !== undefined) {
    validateCalendarDate(nextEnd, 'end_date', { minDate: nextStart, label: 'End date' });
  }

  const nextArchived = req.archived !== undefined ? (req.archived ? 1 : 0) : existing.archived;
  if (
    nextArchived === 0 &&
    (req.start_date !== undefined || req.end_date !== undefined || (req.archived === false && existing.archived === 1))
  ) {
    if (await checkOverlap(d1, nextStart, nextEnd, [existing.id])) {
      throw new AppError('GROUP_PERIOD_OVERLAP');
    }
  }

  const nextName = req.name ?? existing.name;
  let nextWaStatus = existing.wa_status;
  let nextInviteLink = existing.invite_link;
  let nextWaError = existing.wa_error;
  let linkBecameManual = false;

  if (req.invite_link !== undefined) {
    if (req.invite_link === null) {
      throw new AppError('VALIDATION', {
        fields: { invite_link: 'Enter a valid https://chat.whatsapp.com/ group link.' },
      });
    }
    nextInviteLink = req.invite_link;
    nextWaStatus = 'manual';
    nextWaError = null;
    linkBecameManual = true;
  }

  const at = nowISO();
  const batchStmts: D1PreparedStatement[] = [
    d1
      .prepare(
        `UPDATE groups
            SET name = ?1,
                start_date = ?2,
                end_date = ?3,
                wa_status = ?4,
                invite_link = ?5,
                wa_error = ?6,
                archived = ?7
          WHERE id = ?8`,
      )
      .bind(nextName, nextStart, nextEnd, nextWaStatus, nextInviteLink, nextWaError, nextArchived, groupId),
  ];

  let broughtIn = 0;
  let totalAddIncrements = 0;
  if (linkBecameManual) {
    const prep = await prepareBringWaitingMembersStatements({
      db,
      centralD1,
      d1,
      branch,
      group: {
        ...existing,
        name: nextName,
        start_date: nextStart,
        end_date: nextEnd,
        wa_status: nextWaStatus,
        invite_link: nextInviteLink,
        wa_error: nextWaError,
        archived: nextArchived,
      },
      actor,
      at,
    });
    broughtIn = prep.broughtIn;
    totalAddIncrements = prep.totalAddIncrements;
    batchStmts.push(...prep.statements);
  }

  batchStmts.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'group.update', 'groups', ?5, NULL, ?6, ?7, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        groupId,
        `Updated group ${nextName}`,
        JSON.stringify({
          name: existing.name,
          start_date: existing.start_date,
          end_date: existing.end_date,
          wa_status: existing.wa_status,
          invite_link: existing.invite_link,
          archived: existing.archived === 1,
        }),
        JSON.stringify({
          name: nextName,
          start_date: nextStart,
          end_date: nextEnd,
          wa_status: nextWaStatus,
          invite_link: nextInviteLink,
          archived: nextArchived === 1,
        }),
        client,
      ),
  );

  await d1.batch(batchStmts);
  if (totalAddIncrements > 0 && branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(centralD1, branch.wa_sender_id, totalAddIncrements);
  }

  const [updatedRow, countsMap, senderCtx] = await Promise.all([
    findGroupRawOrThrow(d1, groupId),
    getGroupCountsMap(d1, [groupId]),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
  ]);

  return epGrp04ResponseSchema.parse({
    group: mapGroupRow(updatedRow, countsMap.get(groupId), senderCtx.sender?.adds_per_day ?? 0),
    brought_in: broughtIn,
  });
}

async function prepareBringWaitingMembersStatements(opts: {
  db: BranchDb;
  centralD1: D1Database;
  d1: D1Database;
  branch: { wa_sender_id: number | null };
  group: GroupRawRow;
  actor: { id: number | null; name: string | null };
  at?: string;
}): Promise<{ broughtIn: number; totalAddIncrements: number; statements: D1PreparedStatement[] }> {
  if (!isGroupUsableStatus(opts.group.wa_status, opts.group.invite_link)) {
    return { broughtIn: 0, totalAddIncrements: 0, statements: [] };
  }

  const today = todayBusinessDate();
  const at = opts.at ?? nowISO();
  const [members, settings, senderCtx, groupInviteTpl] = await Promise.all([
    loadGroupMembersJoined(opts.d1, opts.group.id),
    getBranchSettings(opts.db),
    loadSenderDirectAddContext(opts.centralD1, opts.branch.wa_sender_id),
    loadTemplateRow(opts.d1, 'group_invite'),
  ]);

  const waitingMembers = members.filter((m) => !m.wa_added_at && !m.add_queued_at && !m.invite_sent_at);
  const existingAddStatusByKey =
    senderCtx.sender && senderCtx.sender.adds_per_day > 0
      ? await loadExistingAddOutboxStatusMap(
          opts.d1,
          opts.group.id,
          waitingMembers.map((m) => m.student_id),
          today,
        )
      : new Map<string, string>();

  const addsState = { addedToday: senderCtx.addedToday };
  const statements: D1PreparedStatement[] = [];
  let broughtIn = 0;
  let totalAddIncrements = 0;

  for (const m of waitingMembers) {
    const res = await prepareBringMemberIntoGroup({
      d1: opts.d1,
      group: opts.group,
      member: m,
      student: {
        id: m.student_id,
        uid: m.student_uid,
        code: m.student_code,
        name: m.student_name,
        whatsapp: m.student_whatsapp,
        status: m.student_status,
        wa_blocked: m.wa_blocked,
        wa_invalid: m.wa_invalid,
      },
      sender: senderCtx.sender,
      addsState,
      branchName: settings.profile.name,
      branchPhone: settings.profile.phone,
      groupInviteTemplate: groupInviteTpl,
      actor: opts.actor,
      existingAddStatusByKey,
      today,
      at,
    });
    if (res.step === 'adding' || res.step === 'link_sent') {
      broughtIn += 1;
      statements.push(...res.statements);
      totalAddIncrements += res.addQueuedIncrement;
    }
  }

  return { broughtIn, totalAddIncrements, statements };
}

/**
 * Shared helper called when a group becomes `ready` (`EP-GW-02`) or `manual` (`EP-GRP-04`).
 * Brings in every member waiting for the group (`BR-GRP-02`, `BR-GRP-04`).
 */
export async function bringWaitingMembersIntoGroup(opts: {
  db: BranchDb;
  centralD1: D1Database;
  d1: D1Database;
  branch: { wa_sender_id: number | null };
  groupId: number;
  actor: { id: number | null; name: string | null };
  at?: string;
}): Promise<number> {
  const group = await findGroupRawOrThrow(opts.d1, opts.groupId);
  const prep = await prepareBringWaitingMembersStatements({
    db: opts.db,
    centralD1: opts.centralD1,
    d1: opts.d1,
    branch: opts.branch,
    group,
    actor: opts.actor,
    at: opts.at,
  });

  if (prep.statements.length > 0) {
    await opts.d1.batch(prep.statements);
  }
  if (prep.totalAddIncrements > 0 && opts.branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(opts.centralD1, opts.branch.wa_sender_id, prep.totalAddIncrements);
  }
  return prep.broughtIn;
}

// EP-GRP-05: POST /api/groups/:id/members (Idem)
export async function addMembersToBranchGroup(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  groupId: number,
  req: EpGrp05Request,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  if (group.archived === 1) {
    throw new AppError('WRONG_STATUS');
  }

  const uniqueIds = Array.from(new Set(req.student_ids));
  const idsJson = JSON.stringify(uniqueIds);
  const [studentRows, existingMemberRows, settings, senderCtx, groupInviteTpl] = await Promise.all([
    d1
      .prepare(
        `SELECT id, uid, code, name, whatsapp, gender, status, wa_blocked, wa_invalid
         FROM students
         WHERE id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(idsJson)
      .all<BranchStudentRow>(),
    d1
      .prepare(
        `SELECT student_id, group_id
         FROM group_members
         WHERE student_id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(idsJson)
      .all<{ student_id: number; group_id: number }>(),
    getBranchSettings(db),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
    loadTemplateRow(d1, 'group_invite'),
  ]);

  const studentById = new Map(studentRows.results.map((s) => [s.id, s]));
  const membershipByStudent = new Map(existingMemberRows.results.map((m) => [m.student_id, m.group_id]));

  const mismatches: StudentRef[] = [];
  const toProcess: BranchStudentRow[] = [];
  for (const sid of uniqueIds) {
    const student = studentById.get(sid);
    if (!student) {
      throw new AppError('NOT_FOUND', { entity: 'student' });
    }
    if (student.status === 'archived') {
      throw new AppError('STUDENT_ARCHIVED');
    }
    if (membershipByStudent.get(sid) === groupId) {
      continue;
    }
    toProcess.push(student);
    if (student.gender && student.gender !== group.gender) {
      mismatches.push(toStudentRefRow(student));
    }
  }

  // BR-GRP-05 (1), D-129: a student with no gender can never be added or moved into a group. The whole request
  // is refused, before the soft rule, and staff set the gender first.
  const noGender = toProcess.filter((s) => !s.gender);
  if (noGender.length > 0) {
    throw new AppError('GENDER_REQUIRED', { message: genderRequiredMessage(noGender.map((s) => s.name)) });
  }

  if (mismatches.length > 0 && !req.confirm?.includes('GENDER_MISMATCH')) {
    throw new AppError('CONFIRM_REQUIRED', {
      confirm: [
        {
          code: 'GENDER_MISMATCH',
          message: `${mismatches.length} selected ${mismatches.length === 1 ? 'student has' : 'students have'} a different gender from this group (${group.gender}).`,
          data: { students: mismatches },
        },
      ],
    });
  }

  const at = nowISO();
  const today = todayBusinessDate();
  const usableGroup = isGroupUsableStatus(group.wa_status, group.invite_link);
  const existingAddStatusByKey =
    toProcess.length > 0 && usableGroup && senderCtx.sender && senderCtx.sender.adds_per_day > 0
      ? await loadExistingAddOutboxStatusMap(
          d1,
          groupId,
          toProcess.map((s) => s.id),
          today,
        )
      : new Map<string, string>();

  let added = 0;
  let moved = 0;
  let totalAddIncrements = 0;
  const addsState = { addedToday: senderCtx.addedToday };
  const batchStmts: D1PreparedStatement[] = [];

  for (const s of toProcess) {
    const prevGroupId = membershipByStudent.get(s.id);
    if (prevGroupId !== undefined) {
      moved += 1;
      batchStmts.push(
        d1.prepare('DELETE FROM group_members WHERE student_id = ?1').bind(s.id),
        cancelPendingAddMemberForStudentStatement(d1, s.id, 'Member moved to another group'),
      );
    } else {
      added += 1;
    }
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO group_members (
            group_id, student_id, source, added_at, added_by, added_by_name
          ) VALUES (?1, ?2, 'manual', ?3, ?4, ?5)`,
        )
        .bind(groupId, s.id, at, actor.id, actor.name),
    );
    if (usableGroup) {
      const res = await prepareBringMemberIntoGroup({
        d1,
        group,
        member: { wa_added_at: null, add_queued_at: null, invite_sent_at: null },
        student: s,
        sender: senderCtx.sender,
        addsState,
        branchName: settings.profile.name,
        branchPhone: settings.profile.phone,
        groupInviteTemplate: groupInviteTpl,
        actor,
        existingAddStatusByKey,
        today,
        at,
      });
      batchStmts.push(...res.statements);
      totalAddIncrements += res.addQueuedIncrement;
    }
  }

  if (toProcess.length > 0) {
    const actionName = added === 0 && moved > 0 ? 'group.member_move' : 'group.member_add';
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, ?5, 'groups', ?6, NULL, ?7, NULL, ?8, ?9)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          actionName,
          groupId,
          // BR-GRP-05 (2): the students kept in a group of the other gender, 0 when none.
          `Added ${added} and moved ${moved} member(s) into ${group.name}${
            mismatches.length > 0 ? `, ${mismatches.length} of the other gender` : ''
          }`,
          JSON.stringify({
            added,
            moved,
            student_ids: toProcess.map((s) => s.id),
            gender_mismatch: mismatches.length,
          }),
          client,
        ),
    );
  }

  const responseBody = epGrp05ResponseSchema.parse({ added, moved });
  if (idem) {
    batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, group.uid, at));
  }
  if (batchStmts.length > 0) {
    await d1.batch(batchStmts);
  }
  if (totalAddIncrements > 0 && branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(centralD1, branch.wa_sender_id, totalAddIncrements);
  }

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}

// EP-GRP-06: DELETE /api/groups/:id/members/:studentId
export async function removeMemberFromBranchGroup(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  groupId: number,
  studentId: number,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  const existing = await d1
    .prepare('SELECT id FROM group_members WHERE group_id = ?1 AND student_id = ?2 LIMIT 1')
    .bind(groupId, studentId)
    .first<{ id: number }>();
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'group_member' });
  }

  const at = nowISO();
  await d1.batch([
    d1.prepare('DELETE FROM group_members WHERE group_id = ?1 AND student_id = ?2').bind(groupId, studentId),
    cancelPendingAddMemberForStudentStatement(d1, studentId, 'Removed from group'),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'group.member_remove', 'groups', ?5, ?6, ?7, NULL, NULL, ?8)`,
      )
      .bind(at, actor.id, actor.name, actor.role, groupId, studentId, `Removed student #${studentId} from ${group.name}`, client),
  ]);
}

// EP-GRP-08: POST /api/groups/:id/send-invites (Idem)
export async function sendGroupInvites(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  groupId: number,
  req: EpGrp08Request,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  if (!isGroupUsableStatus(group.wa_status, group.invite_link)) {
    throw new AppError('GROUP_NOT_READY');
  }
  if (!req.dry_run && branch.wa_sender_id === null) {
    throw new AppError('WA_NO_SENDER');
  }

  const uniqueIds = Array.from(new Set(req.student_ids));
  const [memberRows, settings, sender, groupInviteTpl, pendingAheadRow, countsMap] = await Promise.all([
    loadGroupMembersJoined(d1, groupId),
    getBranchSettings(db),
    loadSenderLimitRow(centralD1, branch.wa_sender_id),
    loadTemplateRow(d1, 'group_invite'),
    d1.prepare(`SELECT COUNT(*) AS c FROM wa_outbox WHERE status IN ('pending', 'leased')`).first<{ c: number }>(),
    getAllSenderCounts(centralD1, now()),
  ]);

  const memberByStudentId = new Map(memberRows.map((m) => [m.student_id, m]));
  for (const sid of uniqueIds) {
    if (!memberByStudentId.has(sid)) {
      throw new AppError('VALIDATION', {
        fields: { student_ids: `Student #${sid} is not a member of this group.` },
      });
    }
  }

  const today = todayIST(now());
  const at = nowISO();
  const dedupeKeys = uniqueIds.map((sid) => `invite:${groupId}:${sid}:${today}`);
  const existingKeysRows =
    dedupeKeys.length > 0
      ? await d1
          .prepare(
            `SELECT dedupe_key FROM wa_outbox
             WHERE dedupe_key IN (SELECT value FROM json_each(?1)) AND status != 'cancelled'`,
          )
          .bind(JSON.stringify(dedupeKeys))
          .all<{ dedupe_key: string }>()
      : { results: [] as { dedupe_key: string }[] };
  const sentTodaySet = new Set(existingKeysRows.results.map((r) => r.dedupe_key));

  const skipped: Array<{ student: StudentRef; reason: SkipReason }> = [];
  const batchStmts: D1PreparedStatement[] = [];
  let queued = 0;

  for (const sid of uniqueIds) {
    const m = memberByStudentId.get(sid)!;
    const ref: StudentRef = {
      id: m.student_id,
      code: m.student_code,
      name: m.student_name,
      whatsapp: m.student_whatsapp,
    };
    if (m.student_status === 'archived') {
      skipped.push({ student: ref, reason: 'archived' });
      continue;
    }
    if (m.wa_invalid === 1) {
      skipped.push({ student: ref, reason: 'invalid_number' });
      continue;
    }
    if (m.wa_blocked === 1) {
      skipped.push({ student: ref, reason: 'blocked' });
      continue;
    }
    const dedupeKey = `invite:${groupId}:${sid}:${today}`;
    if (sentTodaySet.has(dedupeKey)) {
      skipped.push({ student: ref, reason: 'already_today' });
      continue;
    }

    if (req.dry_run) {
      queued += 1;
      continue;
    }

    const prepared = await prepareEnqueue({
      d1,
      waSenderId: branch.wa_sender_id,
      kind: 'group_invite',
      student: {
        id: m.student_id,
        uid: m.student_uid,
        code: m.student_code,
        name: m.student_name,
        whatsapp: m.student_whatsapp,
        wa_blocked: m.wa_blocked,
        wa_invalid: m.wa_invalid,
      },
      values: {
        branch_name: settings.profile.name,
        branch_phone: settings.profile.phone,
        group_name: group.name,
        group_link: group.invite_link ?? '',
      },
      dedupeKey,
      actor,
      relatedType: 'group',
      relatedId: groupId,
      at,
      templateOverride: groupInviteTpl,
    });

    if (prepared.statement) {
      queued += 1;
      batchStmts.push(
        prepared.statement,
        d1
          .prepare('UPDATE group_members SET invite_sent_at = ?1 WHERE group_id = ?2 AND student_id = ?3')
          .bind(at, groupId, sid),
      );
    }
  }

  const estimate = queueEstimate(sender, countsMap, Number(pendingAheadRow?.c ?? 0), queued, at);

  const responseBody = epGrp08ResponseSchema.parse({
    queued: req.dry_run ? 0 : queued,
    skipped,
    estimate,
  });

  if (!req.dry_run) {
    if (queued > 0) {
      batchStmts.push(
        d1
          .prepare(
            `INSERT INTO audit_log (
              at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
              summary, before_json, after_json, client
            ) VALUES (?1, ?2, ?3, ?4, 'group.invites_sent', 'groups', ?5, NULL, ?6, NULL, ?7, ?8)`,
          )
          .bind(
            at,
            actor.id,
            actor.name,
            actor.role,
            groupId,
            `Queued ${queued} invite link(s) for ${group.name}`,
            JSON.stringify({ queued, skipped: skipped.length }),
            client,
          ),
      );
    }
    if (idem) {
      batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, group.uid, at));
    }
    if (batchStmts.length > 0) {
      await d1.batch(batchStmts);
    }
    if (idem) {
      await storeIdempotencySummary(d1, idem, responseBody, 200);
    }
  }

  return responseBody;
}

// EP-GRP-09: POST /api/groups/:id/members/mark-added
export async function markGroupMembersAdded(
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  groupId: number,
  req: EpGrp09Request,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  const memberRows = await loadGroupMembersJoined(d1, groupId);
  const memberSet = new Set(memberRows.map((m) => m.student_id));
  const uniqueIds = Array.from(new Set(req.student_ids));
  for (const sid of uniqueIds) {
    if (!memberSet.has(sid)) {
      throw new AppError('VALIDATION', {
        fields: { student_ids: `Student #${sid} is not a member of this group.` },
      });
    }
  }

  const at = nowISO();
  const batchStmts: D1PreparedStatement[] = [];
  for (const sid of uniqueIds) {
    if (req.added) {
      batchStmts.push(
        d1
          .prepare(
            `UPDATE group_members
                SET wa_added_at = ?1,
                    add_queued_at = NULL,
                    add_error = NULL
              WHERE group_id = ?2 AND student_id = ?3`,
          )
          .bind(at, groupId, sid),
        cancelPendingAddMemberForStudentStatement(d1, sid, 'Marked as added manually'),
      );
    } else {
      batchStmts.push(
        d1
          .prepare(`UPDATE group_members SET wa_added_at = NULL WHERE group_id = ?1 AND student_id = ?2`)
          .bind(groupId, sid),
      );
    }
  }

  batchStmts.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'group.members_marked', 'groups', ?5, NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        groupId,
        `${req.added ? 'Marked as added' : 'Marked as not added'}: ${uniqueIds.length} member(s) in ${group.name}`,
        JSON.stringify({ added: req.added, count: uniqueIds.length, student_ids: uniqueIds }),
        client,
      ),
  );

  await d1.batch(batchStmts);

  const [updatedGroup, updatedMembers, countsMap, senderCtx] = await Promise.all([
    findGroupRawOrThrow(d1, groupId),
    loadGroupMembersJoined(d1, groupId),
    getGroupCountsMap(d1, [groupId]),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
  ]);

  return epGrp09ResponseSchema.parse({
    group: mapGroupRow(updatedGroup, countsMap.get(groupId), senderCtx.sender?.adds_per_day ?? 0),
    members: updatedMembers.map(mapMemberRow),
  });
}

// EP-GRP-10: POST /api/groups/:id/wa-add (Idem)
export async function queueDirectWaAddsForGroup(
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  groupId: number,
  req: EpGrp10Request,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  if (!isGroupUsableStatus(group.wa_status, group.invite_link)) {
    throw new AppError('GROUP_NOT_READY');
  }
  const senderCtx = await loadSenderDirectAddContext(centralD1, branch.wa_sender_id);
  if (!senderCtx.sender || branch.wa_sender_id === null) {
    throw new AppError('WA_NO_SENDER');
  }
  if (senderCtx.sender.adds_per_day <= 0) {
    throw new AppError('WRONG_STATUS');
  }

  const uniqueIds = Array.from(new Set(req.student_ids));
  const memberRows = await loadGroupMembersJoined(d1, groupId);
  const memberById = new Map(memberRows.map((m) => [m.student_id, m]));
  for (const sid of uniqueIds) {
    if (!memberById.has(sid)) {
      throw new AppError('VALIDATION', {
        fields: { student_ids: `Student #${sid} is not a member of this group.` },
      });
    }
  }

  const at = nowISO();
  const today = todayBusinessDate();
  const existingAddStatusByKey = await loadExistingAddOutboxStatusMap(d1, groupId, uniqueIds, today);
  const addsState = { addedToday: senderCtx.addedToday };
  const skipped: Array<{
    student: StudentRef;
    reason: 'in_group' | 'already_queued' | 'archived' | 'invalid_number' | 'blocked' | 'limit_reached';
  }> = [];
  const batchStmts: D1PreparedStatement[] = [];
  let queued = 0;

  for (const sid of uniqueIds) {
    const m = memberById.get(sid)!;
    const ref: StudentRef = {
      id: m.student_id,
      code: m.student_code,
      name: m.student_name,
      whatsapp: m.student_whatsapp,
    };
    if (m.wa_added_at) {
      skipped.push({ student: ref, reason: 'in_group' });
      continue;
    }
    if (m.add_queued_at) {
      skipped.push({ student: ref, reason: 'already_queued' });
      continue;
    }
    if (m.student_status === 'archived') {
      skipped.push({ student: ref, reason: 'archived' });
      continue;
    }
    if (m.wa_invalid === 1) {
      skipped.push({ student: ref, reason: 'invalid_number' });
      continue;
    }
    if (m.wa_blocked === 1) {
      skipped.push({ student: ref, reason: 'blocked' });
      continue;
    }
    if (addsState.addedToday >= senderCtx.sender.adds_per_day) {
      skipped.push({ student: ref, reason: 'limit_reached' });
      continue;
    }

    const addKey = `grpadd:${groupId}:${sid}:${today}`;
    const existingStatus = existingAddStatusByKey.get(addKey);
    // A job that ended (failed, expired or cancelled) does not block a new try by staff: its key is freed.
    const release = releaseEndedAddKeyStatement(d1, existingStatus, addKey);
    if (existingStatus && !release) {
      skipped.push({ student: ref, reason: 'already_queued' });
      continue;
    }

    const job = prepareEnqueueAddMemberJob({
      d1,
      waSenderId: senderCtx.sender.id,
      groupId,
      groupTarget: group.wa_group_jid ?? group.invite_link ?? '',
      student: {
        id: m.student_id,
        uid: m.student_uid,
        code: m.student_code,
        name: m.student_name,
        whatsapp: m.student_whatsapp,
        wa_blocked: m.wa_blocked,
        wa_invalid: m.wa_invalid,
      },
      day: today,
      actor,
      at,
    });

    if (job.statement) {
      queued += 1;
      addsState.addedToday += 1;
      // Keeps the ended job as history; the new job takes the key of the day.
      if (release) batchStmts.push(release);
      batchStmts.push(
        job.statement,
        d1
          .prepare(
            `UPDATE group_members
                SET add_queued_at = ?1,
                    add_error = NULL
              WHERE group_id = ?2 AND student_id = ?3`,
          )
          .bind(at, groupId, sid),
      );
    }
  }

  if (queued > 0) {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, 'group.members_add_queued', 'groups', ?5, NULL, ?6, NULL, ?7, ?8)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          groupId,
          `Queued direct WhatsApp adds for ${queued} member(s) in ${group.name}`,
          JSON.stringify({ queued, skipped: skipped.length }),
          client,
        ),
    );
  }
  if (idem) {
    batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, group.uid, at));
  }
  if (batchStmts.length > 0) {
    await d1.batch(batchStmts);
  }
  if (queued > 0) {
    await incrementSenderAddsToday(centralD1, senderCtx.sender.id, queued);
  }

  const [updatedGroup, updatedMembers, countsMap] = await Promise.all([
    findGroupRawOrThrow(d1, groupId),
    loadGroupMembersJoined(d1, groupId),
    getGroupCountsMap(d1, [groupId]),
  ]);

  const responseBody = epGrp10ResponseSchema.parse({
    group: mapGroupRow(updatedGroup, countsMap.get(groupId), senderCtx.sender.adds_per_day),
    members: updatedMembers.map(mapMemberRow),
    queued,
    skipped,
  });

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}

// EP-GRP-11: POST /api/groups/:id/check-members (Idem, BR-GRP-14, BR-WA-55)
export async function checkGroupMembersJoined(
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  idem: IdempotencyContext | undefined,
  groupId: number,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  if (!isGroupUsableStatus(group.wa_status, group.invite_link)) {
    throw new AppError('GROUP_NOT_READY');
  }
  if (branch.wa_sender_id === null) {
    throw new AppError('WA_NO_SENDER');
  }

  const currentNow = now();
  const at = currentNow.toISOString();
  const { day, hour } = istDayHourMin(currentNow);
  const hourKey = `${day}-${String(hour).padStart(2, '0')}`;
  const dedupeKey = `grpcheck:${groupId}:${hourKey}`;

  const [existingCheckRow, senderCtx, countsMap] = await Promise.all([
    d1
      .prepare('SELECT id FROM wa_outbox WHERE dedupe_key = ?1 LIMIT 1')
      .bind(dedupeKey)
      .first<{ id: number }>(),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id, currentNow),
    getGroupCountsMap(d1, [groupId]),
  ]);

  let queued = false;
  const batchStmts: D1PreparedStatement[] = [];
  if (!existingCheckRow) {
    const job = prepareEnqueueCheckMembersJob({
      d1,
      waSenderId: branch.wa_sender_id,
      groupId,
      groupTarget: group.wa_group_jid ?? group.invite_link!,
      hourKey,
      actor,
      at,
    });
    if (job.statement) {
      queued = true;
      batchStmts.push(job.statement);
    }
  }
  if (idem) {
    batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, group.uid, at));
  }
  if (batchStmts.length > 0) {
    await d1.batch(batchStmts);
  }

  const responseBody = epGrp11ResponseSchema.parse({
    group: mapGroupRow(group, countsMap.get(groupId), senderCtx.sender?.adds_per_day ?? 0),
    queued,
  });

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}

// BR-GRP-15, BR-GRP-16 (D-129): the most one press places or queues.
const CALL_CAP = 200;

// EP-GRP-12: POST /api/groups/:id/place-waiting (Idem, BR-GRP-15, D-129)
export async function placeWaitingStudents(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  groupId: number,
  req: EpGrp12Request,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  if (group.archived === 1) {
    throw new AppError('WRONG_STATUS');
  }

  // Current (BR-STU-15, not a past student), not archived students in no group whose gender is the group's,
  // whatever their enrol_date; `gender = ?1` also leaves out a student with no gender. `total` is every such
  // student, before the cap of 200 rows.
  const taken = await d1
    .prepare(
      `SELECT id, uid, code, name, whatsapp, gender, status, wa_blocked, wa_invalid, COUNT(*) OVER () AS total
         FROM students
        WHERE status = 'active'
          AND gender = ?1
          AND NOT (
            (category IN ('learning_licence', 'licence_only') AND stage = 'licence_issued')
            OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
          )
          AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = students.id)
        ORDER BY enrol_date ASC, id ASC
        LIMIT ?2`,
    )
    .bind(group.gender, CALL_CAP)
    .all<BranchStudentRow & { total: number }>();
  const students = taken.results;
  const count = Number(students[0]?.total ?? 0);

  if (req.dry_run) {
    return epGrp12DryRunResponseSchema.parse({ count, students: students.map(toStudentRefRow) });
  }

  const today = todayBusinessDate();
  const at = nowISO();
  const [settings, senderCtx, groupInviteTpl] = await Promise.all([
    getBranchSettings(db),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
    loadTemplateRow(d1, 'group_invite'),
  ]);
  const existingAddStatusByKey =
    students.length > 0 && senderCtx.sender && senderCtx.sender.adds_per_day > 0
      ? await loadExistingAddOutboxStatusMap(
          d1,
          groupId,
          students.map((s) => s.id),
          today,
        )
      : new Map<string, string>();

  const steps: Record<GroupStep, number> = {
    adding: 0,
    link_sent: 0,
    waiting_for_group: 0,
    limit_reached: 0,
    needs_staff: 0,
    in_group: 0,
  };
  const addsState = { addedToday: senderCtx.addedToday };
  const batchStmts: D1PreparedStatement[] = [];
  let totalAddIncrements = 0;

  for (const s of students) {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO group_members (
            group_id, student_id, source, added_at, added_by, added_by_name
          ) VALUES (?1, ?2, 'manual', ?3, ?4, ?5)`,
        )
        .bind(groupId, s.id, at, actor.id, actor.name),
    );
    // BR-GRP-04: the step may be adding, link_sent, needs_staff or limit_reached, and
    // waiting_for_group for a group that has no link yet.
    const res = await prepareBringMemberIntoGroup({
      d1,
      group,
      member: { wa_added_at: null, add_queued_at: null, invite_sent_at: null },
      student: s,
      sender: senderCtx.sender,
      addsState,
      branchName: settings.profile.name,
      branchPhone: settings.profile.phone,
      groupInviteTemplate: groupInviteTpl,
      actor,
      existingAddStatusByKey,
      today,
      at,
    });
    steps[res.step] += 1;
    batchStmts.push(...res.statements);
    totalAddIncrements += res.addQueuedIncrement;
  }

  const remaining = count - students.length;
  if (students.length > 0) {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, 'group.place_waiting', 'groups', ?5, NULL, ?6, NULL, ?7, ?8)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          groupId,
          `Placed ${students.length} waiting student(s) in ${group.name}`,
          JSON.stringify({ placed: students.length, remaining, steps }),
          client,
        ),
    );
  }
  if (idem) {
    batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, group.uid, at));
  }
  if (batchStmts.length > 0) {
    await d1.batch(batchStmts);
  }
  if (totalAddIncrements > 0 && branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(centralD1, branch.wa_sender_id, totalAddIncrements);
  }

  const responseBody = epGrp12RunResponseSchema.parse({ placed: students.length, steps, remaining });
  await storeIdempotencySummary(d1, idem, responseBody, 200);
  return responseBody;
}

// EP-GRP-13: POST /api/groups/:id/bring-in (Idem, BR-GRP-16, D-129)
export async function bringInNotJoined(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  groupId: number,
  req: EpGrp13Request,
) {
  const group = await findGroupRawOrThrow(d1, groupId);
  if (group.archived === 1) {
    throw new AppError('WRONG_STATUS');
  }
  if (!isGroupUsableStatus(group.wa_status, group.invite_link)) {
    throw new AppError('GROUP_NOT_READY');
  }
  const senderCtx = await loadSenderDirectAddContext(centralD1, branch.wa_sender_id);
  const sender = senderCtx.sender;
  if (!sender || branch.wa_sender_id === null) {
    throw new AppError('WA_NO_SENDER');
  }

  const today = todayBusinessDate();
  const at = nowISO();
  const [memberRows, settings, groupInviteTpl] = await Promise.all([
    loadGroupMembersJoined(d1, groupId),
    getBranchSettings(db),
    loadTemplateRow(d1, 'group_invite'),
  ]);

  // Members whose state is to_add or link_sent (BR-GRP-17), oldest first.
  const notJoined = memberRows
    .filter((m) => !m.wa_added_at && !m.add_queued_at)
    .sort((a, b) => a.added_at.localeCompare(b.added_at) || a.member_id - b.member_id);
  const studentIds = notJoined.map((m) => m.student_id);
  const [addStatusByKey, inviteKeys] = await Promise.all([
    sender.adds_per_day > 0
      ? loadExistingAddOutboxStatusMap(d1, groupId, studentIds, today)
      : Promise.resolve(new Map<string, string>()),
    loadInviteKeysOfDay(d1, groupId, studentIds, today),
  ]);

  const adds: StudentRef[] = [];
  const links: StudentRef[] = [];
  const skipped: BringInSkip[] = [];
  const batchStmts: D1PreparedStatement[] = [];
  const addsState = { addedToday: senderCtx.addedToday };
  let looked = 0;

  for (const m of notJoined) {
    if (adds.length + links.length >= CALL_CAP) break;
    looked += 1;
    const ref: StudentRef = {
      id: m.student_id,
      code: m.student_code,
      name: m.student_name,
      whatsapp: m.student_whatsapp,
    };
    const target = {
      id: m.student_id,
      uid: m.student_uid,
      code: m.student_code,
      name: m.student_name,
      whatsapp: m.student_whatsapp,
      wa_blocked: m.wa_blocked,
      wa_invalid: m.wa_invalid,
    };

    // (1) Archived, not on WhatsApp or marked Do not message: staff must act.
    if (m.student_status === 'archived' || m.wa_invalid === 1 || m.wa_blocked === 1) {
      skipped.push({ student: ref, reason: 'needs_staff' });
      continue;
    }

    // (2) A direct add, while the day's adds are not used up and the last add did not end badly. A job of the
    // day that is still there and has not ended leaves the add to the link below (it cannot be queued twice).
    if (sender.adds_per_day > 0 && addsState.addedToday < sender.adds_per_day && !m.add_error) {
      const addKey = `grpadd:${groupId}:${m.student_id}:${today}`;
      const existingStatus = addStatusByKey.get(addKey);
      const release = releaseEndedAddKeyStatement(d1, existingStatus, addKey);
      if (!existingStatus || release) {
        const job = prepareEnqueueAddMemberJob({
          d1,
          waSenderId: sender.id,
          groupId,
          groupTarget: group.wa_group_jid ?? group.invite_link ?? '',
          student: target,
          day: today,
          actor,
          at,
        });
        if (job.statement) {
          adds.push(ref);
          addsState.addedToday += 1;
          if (release) batchStmts.push(release);
          batchStmts.push(
            job.statement,
            d1
              .prepare(
                `UPDATE group_members
                    SET add_queued_at = ?1,
                        add_error = NULL
                  WHERE group_id = ?2 AND student_id = ?3`,
              )
              .bind(at, groupId, m.student_id),
          );
          continue;
        }
      }
    }

    // (3) Otherwise the invite link, once on a business date (BR-GRP-06).
    const inviteKey = `invite:${groupId}:${m.student_id}:${today}`;
    if (inviteKeys.has(inviteKey) || (m.invite_sent_at !== null && todayIST(new Date(m.invite_sent_at)) === today)) {
      skipped.push({ student: ref, reason: 'already_today' });
      continue;
    }
    const prepared = await prepareEnqueue({
      d1,
      waSenderId: sender.id,
      kind: 'group_invite',
      student: target,
      values: {
        branch_name: settings.profile.name,
        branch_phone: settings.profile.phone,
        group_name: group.name,
        group_link: group.invite_link ?? '',
      },
      dedupeKey: inviteKey,
      actor,
      relatedType: 'group',
      relatedId: groupId,
      at,
      templateOverride: groupInviteTpl,
    });
    if (!prepared.statement) {
      skipped.push({ student: ref, reason: 'needs_staff' });
      continue;
    }
    links.push(ref);
    batchStmts.push(
      prepared.statement,
      d1
        .prepare('UPDATE group_members SET invite_sent_at = ?1 WHERE group_id = ?2 AND student_id = ?3')
        .bind(at, groupId, m.student_id),
    );
  }
  const remaining = notJoined.length - looked;

  if (req.dry_run) {
    const [limits, pendingAheadRow, countsMap] = await Promise.all([
      loadSenderLimitRow(centralD1, branch.wa_sender_id),
      d1.prepare(`SELECT COUNT(*) AS c FROM wa_outbox WHERE status IN ('pending', 'leased')`).first<{ c: number }>(),
      getAllSenderCounts(centralD1, now()),
    ]);
    return epGrp13DryRunResponseSchema.parse({
      adds,
      links,
      skipped,
      remaining,
      estimate: queueEstimate(limits, countsMap, Number(pendingAheadRow?.c ?? 0), adds.length + links.length, at),
    });
  }

  if (adds.length + links.length > 0) {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, 'group.bring_in', 'groups', ?5, NULL, ?6, NULL, ?7, ?8)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          groupId,
          `Brought in members of ${group.name}: ${adds.length} to add, ${links.length} sent the link, ${skipped.length} skipped`,
          JSON.stringify({ adds: adds.length, links: links.length, skipped: skipped.length, remaining }),
          client,
        ),
    );
  }
  if (idem) {
    batchStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, group.uid, at));
  }
  if (batchStmts.length > 0) {
    await d1.batch(batchStmts);
  }
  // BR-WA-52: the day's count of direct adds is raised for the adds just queued.
  if (adds.length > 0) {
    await incrementSenderAddsToday(centralD1, sender.id, adds.length);
  }

  const responseBody = epGrp13RunResponseSchema.parse({
    adds_queued: adds.length,
    links_queued: links.length,
    skipped,
    remaining,
  });
  await storeIdempotencySummary(d1, idem, responseBody, 200);
  return responseBody;
}
