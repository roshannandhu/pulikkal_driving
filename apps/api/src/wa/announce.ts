import { todayIST } from '@pulikkal/shared/dates';
import { epWa10ResponseSchema, epWa11ResponseSchema } from '@pulikkal/shared/schemas/wa';
import type {
  ClientKind,
  EpWa10Request,
  EpWa11Request,
  SkipReason,
  StudentRef,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../db/client';
import type { BranchContext, IdempotencyContext } from '../env';
import { AppError } from '../lib/errors';
import { buildIdempotencyD1Insert, storeIdempotencySummary } from '../lib/http';
import { uid } from '../lib/ids';
import { now, nowISO } from '../lib/time';
import { isGroupUsableStatus } from '../modules/groups/placement';
import { getBranchSettings } from '../modules/settings/service';
import { prepareEnqueue, prepareEnqueueAnnouncement } from './enqueue';
import { estimateSendWindow, getAllSenderCounts, type SenderLimitConfig } from './limits';

interface TargetStudentRow {
  id: number;
  uid: string;
  code: string;
  name: string;
  whatsapp: string;
  status: string;
  wa_blocked: number;
  wa_invalid: number;
}

async function loadSenderConfig(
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

async function buildEstimate(
  centralD1: D1Database,
  d1: D1Database,
  waSenderId: number | null,
  newCount: number,
  at: string,
) {
  const [sender, countsMap, pendingRow] = await Promise.all([
    loadSenderConfig(centralD1, waSenderId),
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

// EP-WA-10: POST /api/wa/announce (Idem)
export async function announceBranchWa(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: EpWa10Request,
) {
  const at = nowISO();
  const settings = await getBranchSettings(db);

  if (req.to_group_chat) {
    if (req.scope !== 'group' || !req.group_id) {
      throw new AppError('VALIDATION', {
        fields: { group_id: 'Choose a group when posting directly to a WhatsApp group chat.' },
      });
    }
    const group = await d1
      .prepare('SELECT id, uid, name, wa_status, wa_group_jid, invite_link FROM groups WHERE id = ?1 LIMIT 1')
      .bind(req.group_id)
      .first<{
        id: number;
        uid: string;
        name: string;
        wa_status: string;
        wa_group_jid: string | null;
        invite_link: string | null;
      }>();
    if (!group) {
      throw new AppError('NOT_FOUND', { entity: 'group' });
    }
    if (!isGroupUsableStatus(group.wa_status, group.invite_link)) {
      throw new AppError('GROUP_NOT_READY');
    }

    const groupTarget = group.wa_group_jid ?? group.invite_link;
    if (!groupTarget) {
      throw new AppError('GROUP_NOT_READY');
    }

    const estimate = await buildEstimate(centralD1, d1, branch.wa_sender_id, 1, at);
    if (req.dry_run) {
      return epWa10ResponseSchema.parse({ queued: 0, skipped: [], estimate });
    }

    const annUid = uid();
    const prep = prepareEnqueueAnnouncement({
      d1,
      waSenderId: branch.wa_sender_id,
      body: req.body,
      branchName: settings.profile.name,
      branchPhone: settings.profile.phone,
      target: { type: 'group', groupId: group.id, groupJid: groupTarget },
      announcementUid: annUid,
      actor,
      at,
    });

    const stmts: D1PreparedStatement[] = [];
    let queued = 0;
    if (prep.statement) {
      queued = 1;
      stmts.push(prep.statement);
    }
    stmts.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, 'wa.announce', 'groups', ?5, NULL, ?6, NULL, ?7, ?8)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          group.id,
          `Queued group chat announcement for ${group.name}`,
          JSON.stringify({ to_group_chat: true, queued }),
          client,
        ),
    );
    if (idem) {
      stmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, annUid, at));
    }
    await d1.batch(stmts);
    const responseBody = epWa10ResponseSchema.parse({ queued, skipped: [], estimate });
    if (idem) await storeIdempotencySummary(d1, idem, responseBody, 200);
    return responseBody;
  }

  let targetStudents: TargetStudentRow[] = [];
  let relatedGroupId: number | null = null;

  if (req.scope === 'students') {
    if (!req.student_ids || req.student_ids.length === 0) {
      throw new AppError('VALIDATION', { fields: { student_ids: 'Choose at least one student.' } });
    }
    const uniqueIds = Array.from(new Set(req.student_ids));
    const res = await d1
      .prepare(
        `SELECT id, uid, code, name, whatsapp, status, wa_blocked, wa_invalid
         FROM students
         WHERE id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(JSON.stringify(uniqueIds))
      .all<TargetStudentRow>();
    targetStudents = res.results;
  } else if (req.scope === 'group') {
    if (!req.group_id) {
      throw new AppError('VALIDATION', { fields: { group_id: 'Choose a group.' } });
    }
    const groupExists = await d1
      .prepare('SELECT id FROM groups WHERE id = ?1 LIMIT 1')
      .bind(req.group_id)
      .first<{ id: number }>();
    if (!groupExists) {
      throw new AppError('NOT_FOUND', { entity: 'group' });
    }
    relatedGroupId = req.group_id;
    const res = await d1
      .prepare(
        `SELECT s.id, s.uid, s.code, s.name, s.whatsapp, s.status, s.wa_blocked, s.wa_invalid
         FROM group_members gm
         INNER JOIN students s ON s.id = gm.student_id
         WHERE gm.group_id = ?1
         ORDER BY s.id ASC`,
      )
      .bind(req.group_id)
      .all<TargetStudentRow>();
    targetStudents = res.results;
  } else {
    const res = await d1
      .prepare(
        `SELECT id, uid, code, name, whatsapp, status, wa_blocked, wa_invalid
         FROM students WHERE status = 'active' ORDER BY id ASC`,
      )
      .all<TargetStudentRow>();
    targetStudents = res.results;
  }

  const skipped: Array<{ student: StudentRef; reason: SkipReason }> = [];
  const annUid = uid();
  const stmts: D1PreparedStatement[] = [];
  let eligibleCount = 0;
  let queued = 0;

  for (const s of targetStudents) {
    const ref: StudentRef = { id: s.id, code: s.code, name: s.name, whatsapp: s.whatsapp };
    if (s.status === 'archived') {
      skipped.push({ student: ref, reason: 'archived' });
      continue;
    }
    if (s.wa_invalid === 1) {
      skipped.push({ student: ref, reason: 'invalid_number' });
      continue;
    }
    if (s.wa_blocked === 1) {
      skipped.push({ student: ref, reason: 'blocked' });
      continue;
    }
    eligibleCount += 1;
    if (!req.dry_run) {
      const prep = prepareEnqueueAnnouncement({
        d1,
        waSenderId: branch.wa_sender_id,
        body: req.body,
        branchName: settings.profile.name,
        branchPhone: settings.profile.phone,
        target: { type: 'phone', student: s, relatedGroupId },
        announcementUid: annUid,
        actor,
        at,
      });
      if (prep.statement) {
        queued += 1;
        stmts.push(prep.statement);
      }
    }
  }

  const estimate = await buildEstimate(
    centralD1,
    d1,
    branch.wa_sender_id,
    req.dry_run ? eligibleCount : queued,
    at,
  );
  if (req.dry_run) {
    return epWa10ResponseSchema.parse({ queued: 0, skipped, estimate });
  }

  stmts.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'wa.announce', 'wa_outbox', NULL, NULL, ?5, NULL, ?6, ?7)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        `Queued announcement (${req.scope}) for ${queued} recipient(s)`,
        JSON.stringify({ scope: req.scope, queued, skipped: skipped.length }),
        client,
      ),
  );
  if (idem) {
    stmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, annUid, at));
  }
  await d1.batch(stmts);
  const responseBody = epWa10ResponseSchema.parse({ queued, skipped, estimate });
  if (idem) await storeIdempotencySummary(d1, idem, responseBody, 200);
  return responseBody;
}

// EP-WA-11: POST /api/wa/send-template (Idem)
export async function sendBranchTemplateBatch(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: EpWa11Request,
) {
  const at = nowISO();
  const today = todayIST(now());
  const settings = await getBranchSettings(db);

  let groupRow: {
    id: number;
    uid: string;
    name: string;
    wa_status: string;
    invite_link: string | null;
  } | null = null;

  if (req.kind === 'group_invite') {
    if (!req.group_id) {
      throw new AppError('VALIDATION', { fields: { group_id: 'Choose a group.' } });
    }
    groupRow = await d1
      .prepare('SELECT id, uid, name, wa_status, invite_link FROM groups WHERE id = ?1 LIMIT 1')
      .bind(req.group_id)
      .first();
    if (!groupRow) {
      throw new AppError('NOT_FOUND', { entity: 'group' });
    }
    if (!isGroupUsableStatus(groupRow.wa_status, groupRow.invite_link)) {
      throw new AppError('GROUP_NOT_READY');
    }
  }

  let targetStudents: Array<
    TargetStudentRow & {
      total_fee_paise: number;
      paid_paise: number;
    }
  > = [];

  if (req.student_ids && req.student_ids.length > 0) {
    const uniqueIds = Array.from(new Set(req.student_ids));
    const res = await d1
      .prepare(
        `SELECT id, uid, code, name, whatsapp, status, wa_blocked, wa_invalid, total_fee_paise, paid_paise
         FROM students
         WHERE id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(JSON.stringify(uniqueIds))
      .all<TargetStudentRow & { total_fee_paise: number; paid_paise: number }>();
    targetStudents = res.results;
  } else if (req.group_id) {
    const res = await d1
      .prepare(
        `SELECT s.id, s.uid, s.code, s.name, s.whatsapp, s.status, s.wa_blocked, s.wa_invalid, s.total_fee_paise, s.paid_paise
         FROM group_members gm
         INNER JOIN students s ON s.id = gm.student_id
         WHERE gm.group_id = ?1
         ORDER BY s.id ASC`,
      )
      .bind(req.group_id)
      .all<TargetStudentRow & { total_fee_paise: number; paid_paise: number }>();
    targetStudents = res.results;
  } else {
    throw new AppError('VALIDATION', {
      fields: { student_ids: 'Choose students or a group.' },
    });
  }

  const dedupeKeyFor = (sid: number) =>
    req.kind === 'group_invite' ? `invite:${groupRow!.id}:${sid}:${today}` : `welcome:${sid}:${today}`;
  const dedupeKeys = targetStudents.map((s) => dedupeKeyFor(s.id));
  const existingRows =
    dedupeKeys.length > 0
      ? await d1
          .prepare(
            `SELECT dedupe_key FROM wa_outbox
             WHERE dedupe_key IN (SELECT value FROM json_each(?1)) AND status != 'cancelled'`,
          )
          .bind(JSON.stringify(dedupeKeys))
          .all<{ dedupe_key: string }>()
      : { results: [] as { dedupe_key: string }[] };
  const sentTodaySet = new Set(existingRows.results.map((r) => r.dedupe_key));

  const templateRow = await d1
    .prepare('SELECT body, enabled FROM wa_templates WHERE kind = ?1 LIMIT 1')
    .bind(req.kind)
    .first<{ body: string; enabled: number }>();

  const skipped: Array<{ student: StudentRef; reason: SkipReason }> = [];
  const stmts: D1PreparedStatement[] = [];
  let eligibleCount = 0;
  let queued = 0;

  for (const s of targetStudents) {
    const ref: StudentRef = { id: s.id, code: s.code, name: s.name, whatsapp: s.whatsapp };
    if (s.status === 'archived') {
      skipped.push({ student: ref, reason: 'archived' });
      continue;
    }
    if (s.wa_invalid === 1) {
      skipped.push({ student: ref, reason: 'invalid_number' });
      continue;
    }
    if (s.wa_blocked === 1) {
      skipped.push({ student: ref, reason: 'blocked' });
      continue;
    }
    const dedupeKey = dedupeKeyFor(s.id);
    if (sentTodaySet.has(dedupeKey)) {
      skipped.push({ student: ref, reason: 'already_today' });
      continue;
    }

    eligibleCount += 1;
    if (!req.dry_run) {
      const prepared = await prepareEnqueue({
        d1,
        waSenderId: branch.wa_sender_id,
        kind: req.kind,
        student: s,
        values:
          req.kind === 'group_invite'
            ? {
                branch_name: settings.profile.name,
                branch_phone: settings.profile.phone,
                group_name: groupRow!.name,
                group_link: groupRow!.invite_link ?? '',
              }
            : {
                branch_name: settings.profile.name,
                branch_phone: settings.profile.phone,
                total_fee_paise: s.total_fee_paise,
                total_paid_paise: s.paid_paise,
                balance_paise: Math.max(0, s.total_fee_paise - s.paid_paise),
                mock_test_link: settings.welcome.mock_test_link,
              },
        dedupeKey,
        actor,
        relatedType: req.kind === 'group_invite' ? 'group' : 'student',
        relatedId: req.kind === 'group_invite' ? groupRow!.id : s.id,
        at,
        templateOverride: templateRow ?? null,
      });
      if (prepared.statement) {
        queued += 1;
        stmts.push(prepared.statement);
        if (req.kind === 'group_invite') {
          stmts.push(
            d1
              .prepare('UPDATE group_members SET invite_sent_at = ?1 WHERE group_id = ?2 AND student_id = ?3')
              .bind(at, groupRow!.id, s.id),
          );
        }
      }
    }
  }

  const estimate = await buildEstimate(
    centralD1,
    d1,
    branch.wa_sender_id,
    req.dry_run ? eligibleCount : queued,
    at,
  );
  if (req.dry_run) {
    return epWa11ResponseSchema.parse({ queued: 0, skipped, estimate });
  }

  stmts.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'wa.send_template', 'wa_outbox', NULL, NULL, ?5, NULL, ?6, ?7)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        `Queued ${req.kind} template for ${queued} student(s)`,
        JSON.stringify({ kind: req.kind, queued, skipped: skipped.length }),
        client,
      ),
  );
  if (idem) {
    stmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, groupRow?.uid ?? null, at));
  }
  await d1.batch(stmts);
  const responseBody = epWa11ResponseSchema.parse({ queued, skipped, estimate });
  if (idem) await storeIdempotencySummary(d1, idem, responseBody, 200);
  return responseBody;
}
