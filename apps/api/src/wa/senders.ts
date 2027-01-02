import {
  epAdm10ResponseSchema,
  epAdm16ResponseSchema,
  epWa01ResponseSchema,
  estimateSchema,
  linkStateSchema,
  senderSchema,
} from '@pulikkal/shared/schemas/wa';
import type {
  EpAdm11Request,
  EpAdm13Request,
  EpAdm14Request,
  EpAdm16Request,
  EpWa13Request,
  LinkState,
  Sender,
  User,
} from '@pulikkal/shared/types';
import { branches, systemKv, waSendCounts, waSenders } from '../db/central.schema';
import { createCentralDb } from '../db/client';
import type { BranchContext, Env } from '../env';
import { insertAdminAuditQuery } from '../lib/audit';
import { AppError } from '../lib/errors';
import { now, nowISO } from '../lib/time';
import { openBranchD1ByBinding } from '../middleware/branch';
import { eq } from 'drizzle-orm';
import { getAllSenderCounts, getSenderCounts, type SenderCountSnapshot } from './limits';
import { estimateSendWindow } from './limits';

type SenderRow = typeof waSenders.$inferSelect;

const ONLINE_WINDOW_MS = 60_000;

function toPublicSender(
  row: SenderRow,
  counts: SenderCountSnapshot,
  assignedBranches: { id: number; slug: string; name: string; code_prefix: string }[],
): Sender {
  return senderSchema.parse({
    id: row.id,
    label: row.label,
    phone: row.phone,
    status: row.status,
    desired: row.desired,
    link_method: row.link_method,
    qr_payload: row.qr_payload,
    pairing_code: row.pairing_code,
    link_expires_at: row.link_expires_at,
    last_seen_at: row.last_seen_at,
    connected_at: row.connected_at,
    last_error: row.last_error,
    per_hour: row.per_hour,
    per_day: row.per_day,
    gap_min_s: row.gap_min_s,
    gap_max_s: row.gap_max_s,
    send_from_min: row.send_from_min,
    send_to_min: row.send_to_min,
    autopause_failures: row.autopause_failures,
    consecutive_failures: row.consecutive_failures,
    paused: row.paused === 1,
    paused_reason: row.paused_reason,
    sent_this_hour: counts.sent_this_hour,
    sent_today: counts.sent_today,
    adds_per_day: row.adds_per_day,
    added_today: counts.added_today,
    branches: assignedBranches,
  });
}

function toLinkState(row: SenderRow): LinkState {
  return linkStateSchema.parse({
    status: row.status,
    link_method: row.link_method,
    qr_payload: row.qr_payload,
    pairing_code: row.pairing_code,
    link_expires_at: row.link_expires_at,
    phone: row.phone,
    last_error: row.last_error,
  });
}

const NO_LINK_STATE: LinkState = {
  status: 'none',
  link_method: null,
  qr_payload: null,
  pairing_code: null,
  link_expires_at: null,
  phone: null,
  last_error: null,
};

async function loadGatewayHealth(env: Env) {
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const kvRows = await centralDb.select().from(systemKv);
  const map = new Map(kvRows.map((r) => [r.key, r.value]));
  const lastPullAt = map.get('gateway.last_pull_at') ?? null;
  const version = map.get('gateway.version') ?? null;
  const online =
    lastPullAt !== null && now().getTime() - Date.parse(lastPullAt) <= ONLINE_WINDOW_MS;
  return {
    last_pull_at: lastPullAt,
    version,
    online,
  };
}

async function hydrateSenders(env: Env, rows: SenderRow[]): Promise<Sender[]> {
  if (rows.length === 0) return [];
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const [countsMap, branchRows] = await Promise.all([
    getAllSenderCounts(env.DB_CENTRAL, now()),
    centralDb.select().from(branches),
  ]);

  const branchesBySender = new Map<
    number,
    { id: number; slug: string; name: string; code_prefix: string }[]
  >();
  for (const b of branchRows) {
    if (b.wa_sender_id === null) continue;
    const list = branchesBySender.get(b.wa_sender_id) ?? [];
    list.push({
      id: b.id,
      slug: b.slug,
      name: b.name,
      code_prefix: b.code_prefix,
    });
    branchesBySender.set(b.wa_sender_id, list);
  }

  return rows.map((r) =>
    toPublicSender(
      r,
      countsMap.get(r.id) ?? { sent_this_hour: 0, sent_today: 0, added_today: 0 },
      branchesBySender.get(r.id) ?? [],
    ),
  );
}

async function findSenderRowOrThrow(env: Env, senderId: number): Promise<SenderRow> {
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const rows = await centralDb.select().from(waSenders).where(eq(waSenders.id, senderId)).limit(1);
  if (!rows[0]) {
    throw new AppError('NOT_FOUND', { entity: 'sender' });
  }
  return rows[0];
}

export async function listSendersForAdmin(env: Env) {
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const rows = await centralDb.select().from(waSenders);
  rows.sort((a, b) => a.id - b.id);
  const [items, gateway] = await Promise.all([hydrateSenders(env, rows), loadGatewayHealth(env)]);
  return epAdm10ResponseSchema.parse({ items, gateway });
}

export async function createSenderForAdmin(env: Env, actor: User, req: EpAdm11Request): Promise<Sender> {
  const at = nowISO();
  await env.DB_CENTRAL.batch([
    env.DB_CENTRAL.prepare(
      `INSERT INTO wa_senders (
        label, status, desired, per_hour, per_day, adds_per_day,
        gap_min_s, gap_max_s, send_from_min, send_to_min, autopause_failures,
        consecutive_failures, paused, created_at
      ) VALUES (?1, 'unlinked', 'idle', 30, 150, 20, 10, 30, 480, 1260, 5, 0, 0, ?2)`,
    ).bind(req.label, at),
    env.DB_CENTRAL.prepare(
      `INSERT INTO admin_audit_log (
        at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json
      ) VALUES (?1, ?2, ?3, 'sender.create', 'wa_senders', last_insert_rowid(), ?4, NULL, ?5)`,
    ).bind(
      at,
      actor.id,
      actor.name,
      `Added WhatsApp number ${req.label}`,
      JSON.stringify({ label: req.label }),
    ),
  ]);

  const created = await env.DB_CENTRAL.prepare('SELECT * FROM wa_senders ORDER BY id DESC LIMIT 1').first<SenderRow>();
  if (!created) {
    throw new AppError('INTERNAL');
  }
  const hydrated = await hydrateSenders(env, [created]);
  return hydrated[0]!;
}

export async function getSenderForAdmin(env: Env, senderId: number): Promise<Sender> {
  const row = await findSenderRowOrThrow(env, senderId);
  const hydrated = await hydrateSenders(env, [row]);
  return hydrated[0]!;
}

export async function updateSenderForAdmin(
  env: Env,
  actor: User,
  senderId: number,
  req: EpAdm13Request,
): Promise<Sender> {
  const existing = await findSenderRowOrThrow(env, senderId);
  const nextLabel = req.label ?? existing.label;
  const nextPerHour = req.per_hour ?? existing.per_hour;
  const nextPerDay = req.per_day ?? existing.per_day;
  const nextAddsPerDay = req.adds_per_day ?? existing.adds_per_day;
  const nextGapMin = req.gap_min_s ?? existing.gap_min_s;
  const nextGapMax = req.gap_max_s ?? existing.gap_max_s;
  const nextSendFrom = req.send_from_min ?? existing.send_from_min;
  const nextSendTo = req.send_to_min ?? existing.send_to_min;
  const nextAutopause = req.autopause_failures ?? existing.autopause_failures;

  if (nextGapMax < nextGapMin) {
    throw new AppError('VALIDATION', {
      fields: { gap_max_s: 'Must be at least the shortest gap.' },
    });
  }
  if (nextSendTo <= nextSendFrom) {
    throw new AppError('VALIDATION', {
      fields: { send_to_min: 'Must be later than Send from.' },
    });
  }

  let nextPaused = existing.paused;
  let nextPausedReason = existing.paused_reason;
  let nextConsecutive = existing.consecutive_failures;
  if (req.paused === true) {
    nextPaused = 1;
    nextPausedReason = 'manual';
  } else if (req.paused === false) {
    nextPaused = 0;
    nextPausedReason = null;
    nextConsecutive = 0;
  }

  const centralDb = createCentralDb(env.DB_CENTRAL);
  const keys = Object.keys(req).filter((k) => req[k as keyof EpAdm13Request] !== undefined);
  const action = keys.length === 1 && keys[0] === 'paused' ? 'sender.pause' : 'sender.update';

  await centralDb.batch([
    centralDb
      .update(waSenders)
      .set({
        label: nextLabel,
        per_hour: nextPerHour,
        per_day: nextPerDay,
        adds_per_day: nextAddsPerDay,
        gap_min_s: nextGapMin,
        gap_max_s: nextGapMax,
        send_from_min: nextSendFrom,
        send_to_min: nextSendTo,
        autopause_failures: nextAutopause,
        paused: nextPaused,
        paused_reason: nextPausedReason,
        consecutive_failures: nextConsecutive,
      })
      .where(eq(waSenders.id, senderId)),
    insertAdminAuditQuery(centralDb, {
      actorId: actor.id,
      actorName: actor.name,
      action,
      entity: 'wa_senders',
      entityId: senderId,
      summary: `Updated WhatsApp number ${nextLabel}`,
      before: {
        label: existing.label,
        per_hour: existing.per_hour,
        per_day: existing.per_day,
        adds_per_day: existing.adds_per_day,
        gap_min_s: existing.gap_min_s,
        gap_max_s: existing.gap_max_s,
        send_from_min: existing.send_from_min,
        send_to_min: existing.send_to_min,
        autopause_failures: existing.autopause_failures,
        paused: existing.paused === 1,
      },
      after: req as Record<string, unknown>,
    }),
  ]);

  return getSenderForAdmin(env, senderId);
}

export async function requestSenderLinkForAdmin(
  env: Env,
  actor: User,
  senderId: number,
  req: EpAdm14Request,
): Promise<Sender> {
  const existing = await findSenderRowOrThrow(env, senderId);
  if (req.method === 'code' && !req.phone) {
    throw new AppError('VALIDATION', {
      fields: { phone: 'Enter digits only with country code' },
    });
  }

  const centralDb = createCentralDb(env.DB_CENTRAL);
  await centralDb.batch([
    centralDb
      .update(waSenders)
      .set({
        desired: 'link',
        link_method: req.method,
        link_phone: req.phone ?? null,
        qr_payload: null,
        pairing_code: null,
        link_expires_at: null,
        last_error: null,
      })
      .where(eq(waSenders.id, senderId)),
    insertAdminAuditQuery(centralDb, {
      actorId: actor.id,
      actorName: actor.name,
      action: 'sender.link',
      entity: 'wa_senders',
      entityId: senderId,
      summary: `Requested ${req.method} link for WhatsApp number ${existing.label}`,
      after: { method: req.method, ...(req.phone ? { phone: req.phone } : {}) },
    }),
  ]);

  return getSenderForAdmin(env, senderId);
}

export async function requestSenderLogoutForAdmin(
  env: Env,
  actor: User,
  senderId: number,
): Promise<Sender> {
  const existing = await findSenderRowOrThrow(env, senderId);
  const centralDb = createCentralDb(env.DB_CENTRAL);
  await centralDb.batch([
    centralDb
      .update(waSenders)
      .set({
        desired: 'logout',
      })
      .where(eq(waSenders.id, senderId)),
    insertAdminAuditQuery(centralDb, {
      actorId: actor.id,
      actorName: actor.name,
      action: 'sender.logout',
      entity: 'wa_senders',
      entityId: senderId,
      summary: `Requested logout for WhatsApp number ${existing.label}`,
    }),
  ]);

  return getSenderForAdmin(env, senderId);
}

export async function pauseAllSendersForAdmin(env: Env, actor: User, req: EpAdm16Request) {
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const at = nowISO();

  if (req.paused) {
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare(
        `UPDATE wa_senders
            SET paused = 1,
                paused_reason = CASE
                  WHEN paused = 1 AND paused_reason IS NOT NULL THEN paused_reason
                  ELSE 'manual'
                END`,
      ),
      env.DB_CENTRAL.prepare(
        `INSERT INTO admin_audit_log (
          at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json
        ) VALUES (?1, ?2, ?3, 'sender.pause_all', 'wa_senders', NULL, 'Paused all WhatsApp sending', NULL, ?4)`,
      ).bind(at, actor.id, actor.name, JSON.stringify({ paused: true })),
    ]);
  } else {
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare(
        `UPDATE wa_senders
            SET paused = 0,
                paused_reason = NULL,
                consecutive_failures = 0
          WHERE paused_reason = 'manual'`,
      ),
      env.DB_CENTRAL.prepare(
        `INSERT INTO admin_audit_log (
          at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json
        ) VALUES (?1, ?2, ?3, 'sender.pause_all', 'wa_senders', NULL, 'Resumed all manually paused senders', NULL, ?4)`,
      ).bind(at, actor.id, actor.name, JSON.stringify({ paused: false })),
    ]);
  }

  const rows = await centralDb.select().from(waSenders);
  rows.sort((a, b) => a.id - b.id);
  const items = await hydrateSenders(env, rows);
  return epAdm16ResponseSchema.parse({ items });
}

export async function deleteSenderForAdmin(env: Env, actor: User, senderId: number): Promise<void> {
  const existing = await findSenderRowOrThrow(env, senderId);
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const assigned = await centralDb
    .select({ id: branches.id })
    .from(branches)
    .where(eq(branches.wa_sender_id, senderId))
    .limit(1);

  if (assigned.length > 0) {
    throw new AppError('SENDER_IN_USE');
  }

  await centralDb.batch([
    centralDb.delete(waSendCounts).where(eq(waSendCounts.sender_id, senderId)),
    centralDb.delete(waSenders).where(eq(waSenders.id, senderId)),
    insertAdminAuditQuery(centralDb, {
      actorId: actor.id,
      actorName: actor.name,
      action: 'sender.delete',
      entity: 'wa_senders',
      entityId: senderId,
      summary: `Deleted WhatsApp number ${existing.label}`,
      before: { label: existing.label, phone: existing.phone },
    }),
  ]);
}

export async function getBranchWaStatus(
  env: Env,
  branch: BranchContext,
  branchD1: D1Database,
) {
  const currentNow = now();
  const cutoff24h = new Date(currentNow.getTime() - 24 * 3_600_000).toISOString();

  const [queueRow, gateway, senderRow] = await Promise.all([
    branchD1
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status IN ('pending', 'leased') THEN 1 ELSE 0 END), 0) AS pending,
           COALESCE(SUM(CASE WHEN status = 'failed' AND created_at >= ?1 THEN 1 ELSE 0 END), 0) AS failed_24h,
           COALESCE(SUM(CASE WHEN status = 'expired' AND created_at >= ?1 THEN 1 ELSE 0 END), 0) AS expired_24h
         FROM wa_outbox`,
      )
      .bind(cutoff24h)
      .first<{ pending: number; failed_24h: number; expired_24h: number }>(),
    loadGatewayHealth(env),
    branch.wa_sender_id !== null
      ? createCentralDb(env.DB_CENTRAL)
          .select()
          .from(waSenders)
          .where(eq(waSenders.id, branch.wa_sender_id))
          .limit(1)
      : Promise.resolve([]),
  ]);

  let senderView = null;
  if (senderRow[0]) {
    const s = senderRow[0];
    const counts = await getSenderCounts(env.DB_CENTRAL, s.id, currentNow);
    senderView = {
      label: s.label,
      phone: s.phone,
      status: s.status,
      desired: s.desired,
      paused: s.paused === 1,
      paused_reason: s.paused_reason,
      per_hour: s.per_hour,
      per_day: s.per_day,
      sent_this_hour: counts.sent_this_hour,
      sent_today: counts.sent_today,
      adds_per_day: s.adds_per_day,
      added_today: counts.added_today,
      send_from_min: s.send_from_min,
      send_to_min: s.send_to_min,
    };
  }

  return epWa01ResponseSchema.parse({
    sender: senderView,
    gateway_online: gateway.online,
    queue: {
      pending: Number(queueRow?.pending ?? 0),
      failed_24h: Number(queueRow?.failed_24h ?? 0),
      expired_24h: Number(queueRow?.expired_24h ?? 0),
    },
  });
}

/**
 * D-148 (BR-WA-07): the sender this branch uses, for EP-WA-15 and EP-WA-16. `WA_NO_SENDER` when the branch
 * has none. Branch staff are refused when another active branch uses the same sender, so one branch never
 * stops the other's messages; the Super Admin may act on it here as on the owner's page.
 */
async function branchOwnSenderId(env: Env, actor: User, branch: BranchContext): Promise<number> {
  const senderId = branch.wa_sender_id;
  if (senderId === null) {
    throw new AppError('WA_NO_SENDER');
  }
  if (actor.role !== 'super_admin') {
    const shared = await env.DB_CENTRAL.prepare(
      'SELECT 1 AS found FROM branches WHERE wa_sender_id = ?1 AND id <> ?2 AND active = 1 LIMIT 1',
    )
      .bind(senderId, branch.id)
      .first<{ found: number }>();
    if (shared?.found === 1) {
      throw new AppError('FORBIDDEN');
    }
  }
  return senderId;
}

/** EP-WA-15 (D-148): pause or resume the branch's own sender, as EP-ADM-13 with only `paused`. */
export async function setBranchSenderPaused(
  env: Env,
  actor: User,
  branch: BranchContext,
  branchD1: D1Database,
  paused: boolean,
) {
  const senderId = await branchOwnSenderId(env, actor, branch);
  await updateSenderForAdmin(env, actor, senderId, { paused });
  return getBranchWaStatus(env, branch, branchD1);
}

/** EP-WA-16 (D-148): ask the gateway to log the branch's own sender out, as EP-ADM-15. */
export async function requestBranchSenderLogout(
  env: Env,
  actor: User,
  branch: BranchContext,
  branchD1: D1Database,
) {
  const senderId = await branchOwnSenderId(env, actor, branch);
  await requestSenderLogoutForAdmin(env, actor, senderId);
  return getBranchWaStatus(env, branch, branchD1);
}

export async function getBranchWaEstimate(
  env: Env,
  branch: BranchContext,
  branchD1: D1Database,
  count: number,
) {
  if (branch.wa_sender_id === null) {
    throw new AppError('WA_NO_SENDER');
  }
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const rows = await centralDb
    .select()
    .from(waSenders)
    .where(eq(waSenders.id, branch.wa_sender_id))
    .limit(1);
  if (!rows[0]) {
    throw new AppError('WA_NO_SENDER');
  }
  const currentNow = now();
  const [counts, assignedBranches] = await Promise.all([
    getSenderCounts(env.DB_CENTRAL, rows[0].id, currentNow),
    centralDb.select().from(branches).where(eq(branches.wa_sender_id, rows[0].id)),
  ]);

  let pendingAhead = 0;
  for (const assigned of assignedBranches) {
    if (assigned.active !== 1) continue;
    const d1 = assigned.id === branch.id ? branchD1 : openBranchD1ByBinding(env, assigned.db_binding);
    if (!d1) continue;
    const pendingRow = await d1
      .prepare(`SELECT COUNT(*) AS c FROM wa_outbox WHERE status IN ('pending', 'leased')`)
      .first<{ c: number }>();
    pendingAhead += Number(pendingRow?.c ?? 0);
  }

  const estimate = estimateSendWindow(
    rows[0],
    counts,
    pendingAhead,
    count,
    currentNow,
  );
  return estimateSchema.parse(estimate);
}

export async function startBranchLink(
  env: Env,
  branch: BranchContext,
  branchD1: D1Database,
  actor: User,
  req: EpWa13Request,
): Promise<LinkState> {
  if (req.method === 'code' && !req.phone) {
    throw new AppError('VALIDATION', {
      fields: { phone: 'Enter digits only with country code' },
    });
  }

  const centralDb = createCentralDb(env.DB_CENTRAL);
  const at = nowISO();

  if (branch.wa_sender_id !== null) {
    const existingRows = await centralDb
      .select()
      .from(waSenders)
      .where(eq(waSenders.id, branch.wa_sender_id))
      .limit(1);
    const existing = existingRows[0];
    if (existing) {
      if (existing.status === 'connected' || existing.status === 'disconnected') {
        throw new AppError('WRONG_STATUS');
      }
      await centralDb.batch([
        centralDb
          .update(waSenders)
          .set({
            desired: 'link',
            link_method: req.method,
            link_phone: req.phone ?? null,
            qr_payload: null,
            pairing_code: null,
            link_expires_at: null,
            last_error: null,
          })
          .where(eq(waSenders.id, existing.id)),
        insertAdminAuditQuery(centralDb, {
          actorId: actor.id,
          actorName: actor.name,
          action: 'sender.link',
          entity: 'wa_senders',
          entityId: existing.id,
          summary: `${actor.name} started linking ${existing.label}`,
          after: { method: req.method, ...(req.phone ? { phone: req.phone } : {}) },
          at,
        }),
      ]);
      const updated = await findSenderRowOrThrow(env, existing.id);
      return toLinkState(updated);
    }
  }

  // Branch has no sender yet: create one with default limits and assign it to this branch (BR-WA-07).
  const profileRow = await branchD1
    .prepare("SELECT value_json FROM settings WHERE key = 'profile'")
    .first<{ value_json: string }>();
  let shortName = branch.name;
  if (profileRow) {
    try {
      const parsed = JSON.parse(profileRow.value_json) as { short_name?: string };
      if (parsed.short_name?.trim()) {
        shortName = parsed.short_name.trim();
      }
    } catch {
      // Fallback to branch.name
    }
  }
  const label = `${shortName} number`.slice(0, 40);

  await env.DB_CENTRAL.batch([
    env.DB_CENTRAL.prepare(
      `INSERT INTO wa_senders (
        label, status, desired, link_method, link_phone,
        per_hour, per_day, adds_per_day, gap_min_s, gap_max_s,
        send_from_min, send_to_min, autopause_failures, consecutive_failures,
        paused, created_at
      ) VALUES (?1, 'unlinked', 'link', ?2, ?3, 30, 150, 20, 10, 30, 480, 1260, 5, 0, 0, ?4)`,
    ).bind(label, req.method, req.phone ?? null, at),
    env.DB_CENTRAL.prepare(
      `UPDATE branches
          SET wa_sender_id = last_insert_rowid()
        WHERE id = ?1`,
    ).bind(branch.id),
    env.DB_CENTRAL.prepare(
      `INSERT INTO admin_audit_log (
        at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json
      ) VALUES (
        ?1, ?2, ?3, 'sender.link', 'wa_senders',
        (SELECT wa_sender_id FROM branches WHERE id = ?4),
        ?5, NULL, ?6
      )`,
    ).bind(
      at,
      actor.id,
      actor.name,
      branch.id,
      `${actor.name} started linking ${label}`,
      JSON.stringify({ label, method: req.method, branch_id: branch.id }),
    ),
  ]);

  const branchRow = await env.DB_CENTRAL.prepare('SELECT wa_sender_id FROM branches WHERE id = ?1')
    .bind(branch.id)
    .first<{ wa_sender_id: number | null }>();
  if (!branchRow?.wa_sender_id) {
    throw new AppError('INTERNAL');
  }
  const createdSender = await findSenderRowOrThrow(env, branchRow.wa_sender_id);
  return toLinkState(createdSender);
}

export async function getBranchLinkState(env: Env, branch: BranchContext): Promise<LinkState> {
  if (branch.wa_sender_id === null) {
    return NO_LINK_STATE;
  }
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const rows = await centralDb
    .select()
    .from(waSenders)
    .where(eq(waSenders.id, branch.wa_sender_id))
    .limit(1);
  if (!rows[0]) {
    return NO_LINK_STATE;
  }
  return toLinkState(rows[0]);
}
