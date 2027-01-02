import {
  epGw01RequestSchema,
  epGw01ResponseSchema,
  epGw02RequestSchema,
  epGw02ResponseSchema,
  epGw03ResponseSchema,
  epGw04RequestSchema,
  epGw04ResponseSchema,
  gatewayJobSchema,
} from '@pulikkal/shared/schemas/gateway';
import { z } from 'zod';

type EpGw01Response = z.infer<typeof epGw01ResponseSchema>;
type GatewayJob = z.infer<typeof gatewayJobSchema>;
import { todayIST } from '@pulikkal/shared/dates';
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { branches, waSenders } from '../db/central.schema';
import { createBranchDb, createCentralDb } from '../db/client';
import type { AppEnv, Env } from '../env';
import { AppError, parseWithSchema } from '../lib/errors';
import { parsePositiveId, readJsonBody } from '../lib/http';
import { uid } from '../lib/ids';
import { now } from '../lib/time';
import { openBranchD1ByBinding, openBranchFilesByBinding } from '../middleware/branch';
import { gatewayAuthMiddleware } from '../middleware/gateway-auth';
import { registerRouteMetadata } from '../middleware/role';
import { getBranchSettings } from '../modules/settings/service';
import { prepareEnqueue } from './enqueue';
import { ANY_HOUR_TEMPLATE_KINDS } from '@pulikkal/shared/templates';
import { canSendNow, getAllSenderCounts, istDayHourMin } from './limits';
import { findUploadedReceipt } from './receipt-file';
import { buildReceiptPdf, receiptFileName } from './receipt-pdf';

export const gatewayRoutes = new Hono<AppEnv>();

const LINK_QR_TTL_MS = 60_000;
const RETRY_BASE_DELAY_MS = 5 * 60_000;

interface CandidateOutboxRow {
  id: number;
  uid: string;
  job: string;
  target_type: string;
  target: string;
  student_id: number | null;
  body: string;
  priority: number;
  send_after: string;
  expires_at: string | null;
  student_status: string | null;
  wa_blocked: number | null;
  wa_invalid: number | null;
  attachment_kind: string | null;
  payment_uid: string | null;
  receipt_no: string | null;
}

function mapGatewayStateToDbStatus(
  state: 'idle' | 'pairing' | 'connected' | 'disconnected' | 'logged_out',
): string {
  return state === 'idle' ? 'unlinked' : state;
}

async function upsertSystemKv(centralD1: D1Database, key: string, value: string, at: string) {
  await centralD1
    .prepare(
      `INSERT INTO system_kv (key, value, updated_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(key, value, at)
    .run();
}

// EP-GW-01: POST /api/gateway/pull
registerRouteMetadata('EP-GW-01', 'POST', '/api/gateway/pull', false);
gatewayRoutes.post('/api/gateway/pull', gatewayAuthMiddleware, async (c) => {
  const req = parseWithSchema(epGw01RequestSchema, await readJsonBody(c));
  const env = c.env;
  const currentNow = now();
  const at = currentNow.toISOString();
  const linkExpiresAt = new Date(currentNow.getTime() + LINK_QR_TTL_MS).toISOString();
  const centralDb = createCentralDb(env.DB_CENTRAL);
  // D-134: the receipt address is on the host the gateway reached with its secret, so the secret goes nowhere new.
  const apiOrigin = new URL(c.req.url).origin;

  await Promise.all([
    upsertSystemKv(env.DB_CENTRAL, 'gateway.last_pull_at', at, at),
    upsertSystemKv(env.DB_CENTRAL, 'gateway.version', req.version, at),
  ]);

  // Apply reported sender states cleanly without overwriting desired unnecessarily.
  const allSendersBefore = await centralDb.select().from(waSenders);
  const senderById = new Map(allSendersBefore.map((s) => [s.id, s]));

  for (const report of req.senders) {
    const existing = senderById.get(report.sender_id);
    if (!existing) continue;

    const dbStatus = mapGatewayStateToDbStatus(report.state);
    let nextDesired = existing.desired;
    let nextPhone = report.phone !== undefined ? report.phone : existing.phone;
    let nextQr = report.qr ?? existing.qr_payload;
    let nextCode = report.pairing_code ?? existing.pairing_code;
    let nextLinkExpires = existing.link_expires_at;
    let nextConnectedAt = existing.connected_at;
    let nextPaused = existing.paused;
    let nextPausedReason = existing.paused_reason;
    let nextError = report.error ?? null;

    if (report.state === 'connected') {
      nextDesired = existing.desired === 'logout' ? 'logout' : 'idle';
      // BR-WA-05 (D-148): the number is linked again, so a pause for logged_out has lost its cause.
      if (existing.paused === 1 && existing.paused_reason === 'logged_out') {
        nextPaused = 0;
        nextPausedReason = null;
      }
      nextQr = null;
      nextCode = null;
      nextLinkExpires = null;
      nextError = null;
      nextConnectedAt = existing.connected_at ?? at;
    } else if (report.state === 'pairing') {
      if (report.qr) {
        nextQr = report.qr;
        nextCode = null;
        nextLinkExpires = linkExpiresAt;
      } else if (report.pairing_code) {
        nextCode = report.pairing_code;
        nextQr = null;
        nextLinkExpires = linkExpiresAt;
      }
    } else if (report.state === 'logged_out') {
      nextDesired = 'idle';
      nextQr = null;
      nextCode = null;
      nextLinkExpires = null;
      nextPaused = 1;
      nextPausedReason = 'logged_out';
      nextError = report.error ?? 'Logged out by WhatsApp';
    } else if (report.state === 'idle') {
      if (existing.desired === 'logout') {
        nextDesired = 'idle';
        nextPhone = null;
      } else if (existing.desired === 'link' && report.error) {
        nextDesired = 'idle';
      }
      nextQr = null;
      nextCode = null;
      nextLinkExpires = null;
    }

    await centralDb
      .update(waSenders)
      .set({
        status: dbStatus,
        desired: nextDesired,
        phone: nextPhone,
        qr_payload: nextQr,
        pairing_code: nextCode,
        link_expires_at: nextLinkExpires,
        connected_at: nextConnectedAt,
        last_seen_at: at,
        last_error: nextError,
        paused: nextPaused,
        paused_reason: nextPausedReason,
      })
      .where(eq(waSenders.id, report.sender_id));
  }

  const allBranches = await centralDb.select().from(branches);
  const activeBranchBySlug = new Map(allBranches.filter((b) => b.active === 1).map((b) => [b.slug, b]));

  // Apply delivery receipts if reported.
  if (req.receipts && req.receipts.length > 0) {
    const receiptsBySlug = new Map<string, { uid: string; at: string }[]>();
    for (const r of req.receipts) {
      const list = receiptsBySlug.get(r.branch) ?? [];
      list.push({ uid: r.uid, at: r.at });
      receiptsBySlug.set(r.branch, list);
    }
    for (const [slug, list] of receiptsBySlug.entries()) {
      const branch = activeBranchBySlug.get(slug);
      if (!branch) continue;
      const d1 = openBranchD1ByBinding(env, branch.db_binding);
      if (!d1) continue;
      await d1.batch(
        list.map((item) =>
          d1
            .prepare(
              `UPDATE wa_outbox
                  SET delivered_at = COALESCE(delivered_at, ?1)
                WHERE uid = ?2`,
            )
            .bind(item.at, item.uid),
        ),
      );
    }
  }

  const [updatedSenders, countsMap] = await Promise.all([
    centralDb.select().from(waSenders),
    getAllSenderCounts(env.DB_CENTRAL, currentNow),
  ]);

  const reportBySenderId = new Map(req.senders.map((r) => [r.sender_id, r]));
  updatedSenders.sort((a, b) => a.id - b.id);

  let hasLinkingSender = false;
  for (const s of updatedSenders) {
    if (s.desired === 'link' || s.status === 'pairing') {
      hasLinkingSender = true;
      break;
    }
  }

  const senderCommands: EpGw01Response['senders'] = [];

  for (const dbSender of updatedSenders) {
    const report = reportBySenderId.get(dbSender.id);
    const jobs: GatewayJob[] = [];
    const assignedBranches = allBranches.filter(
      (b) => b.active === 1 && b.wa_sender_id === dbSender.id,
    );

    if (
      report?.ready &&
      dbSender.status === 'connected' &&
      dbSender.desired === 'idle' &&
      dbSender.paused === 0 &&
      assignedBranches.length > 0
    ) {
      const counts = countsMap.get(dbSender.id) ?? {
        sent_this_hour: 0,
        sent_today: 0,
        added_today: 0,
      };

      let leasedAcrossBranches = 0;
      const branchConnections: { slug: string; d1: D1Database }[] = [];
      for (const b of assignedBranches) {
        const branchD1 = openBranchD1ByBinding(env, b.db_binding);
        if (!branchD1) continue;
        branchConnections.push({ slug: b.slug, d1: branchD1 });
        const leasedRow = await branchD1
          .prepare(`SELECT COUNT(*) AS c FROM wa_outbox WHERE status = 'leased'`)
          .first<{ c: number }>();
        leasedAcrossBranches += Number(leasedRow?.c ?? 0);
      }

      const quota = canSendNow(
        dbSender,
        counts.sent_this_hour,
        counts.sent_today,
        leasedAcrossBranches,
        currentNow,
      );
      const maxLeasedTotal = Math.max(
        0,
        Math.min(dbSender.per_hour - counts.sent_this_hour, dbSender.per_day - counts.sent_today),
      );

      if (quota.allowed && quota.remaining > 0) {
        const targetCount = Math.min(req.max_jobs, quota.remaining);
        const candidates: Array<{
          slug: string;
          d1: D1Database;
          row: CandidateOutboxRow;
        }> = [];

        for (const conn of branchConnections) {
          // Expire any stale pending rows before pulling (and clear add_queued_at on expired add_member rows, BR-WA-54).
          await conn.d1.batch([
            conn.d1
              .prepare(
                `UPDATE group_members
                    SET add_queued_at = NULL,
                        add_error = 'failed'
                  WHERE EXISTS (
                    SELECT 1 FROM wa_outbox o
                     WHERE o.job = 'add_member'
                       AND o.status = 'pending'
                       AND o.expires_at IS NOT NULL
                       AND o.expires_at <= ?1
                       AND o.related_id = group_members.group_id
                       AND o.student_id = group_members.student_id
                  )`,
              )
              .bind(at),
            conn.d1
              .prepare(
                `UPDATE wa_outbox
                    SET status = 'expired'
                  WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= ?1`,
              )
              .bind(at),
          ]);

          const res = await conn.d1
            .prepare(
              `SELECT
                 o.id, o.uid, o.job, o.target_type, o.target, o.student_id, o.body,
                 o.priority, o.send_after, o.expires_at,
                 s.status AS student_status, s.wa_blocked, s.wa_invalid,
                 o.attachment_kind, o.payment_uid, p.receipt_no
               FROM wa_outbox o
               LEFT JOIN students s ON s.id = o.student_id
               LEFT JOIN payments p ON p.uid = o.payment_uid
               WHERE o.status = 'pending'
                 AND o.job IN ('message', 'add_member', 'check_members')
                 AND o.send_after <= ?1
                 AND (?2 = 0 OR (o.job = 'message' AND o.template_kind IN (SELECT value FROM json_each(?3))))
               ORDER BY o.priority ASC, o.send_after ASC, o.id ASC
               LIMIT 50`,
            )
            // D-137, BR-WA-34: outside the sending hours only the money messages are handed out.
            // D-139: the list is bound as one JSON value, so a kind added to ANY_HOUR_TEMPLATE_KINDS cannot break the pull.
            .bind(at, quota.anyHourOnly ? 1 : 0, JSON.stringify(ANY_HOUR_TEMPLATE_KINDS))
            .all<CandidateOutboxRow>();

          const skipStmts: D1PreparedStatement[] = [];
          for (const row of res.results) {
            if (row.target_type === 'phone' && row.student_id !== null) {
              if (row.student_status === 'archived' || row.wa_blocked === 1 || row.wa_invalid === 1) {
                const skipReason =
                  row.student_status === 'archived'
                    ? 'Student archived'
                    : row.wa_blocked === 1
                      ? 'Do not message is on'
                      : 'Invalid WhatsApp number';
                skipStmts.push(
                  conn.d1
                    .prepare(
                      `UPDATE wa_outbox
                          SET status = 'skipped',
                              last_error = ?1
                        WHERE id = ?2 AND status = 'pending'`,
                    )
                    .bind(skipReason, row.id),
                );
                if (row.job === 'add_member') {
                  skipStmts.push(
                    conn.d1
                      .prepare(
                        `UPDATE group_members
                            SET add_queued_at = NULL
                          WHERE student_id = ?1`,
                      )
                      .bind(row.student_id),
                  );
                }
                continue;
              }
            }
            candidates.push({ slug: conn.slug, d1: conn.d1, row });
          }
          if (skipStmts.length > 0) {
            await conn.d1.batch(skipStmts);
          }
        }

        candidates.sort((a, b) => {
          if (a.row.priority !== b.row.priority) return a.row.priority - b.row.priority;
          if (a.row.send_after !== b.row.send_after) {
            return a.row.send_after < b.row.send_after ? -1 : 1;
          }
          return a.row.id - b.row.id;
        });

        for (const cand of candidates) {
          if (jobs.length >= targetCount) break;
          const leaseToken = uid();
          const updateRes = await cand.d1
            .prepare(
              `UPDATE wa_outbox
                  SET status = 'leased',
                      lease_token = ?1,
                      leased_at = ?2
                WHERE id = ?3
                  AND status = 'pending'
                  AND (SELECT COUNT(*) FROM wa_outbox WHERE status = 'leased') < ?4`,
            )
            .bind(leaseToken, at, cand.row.id, maxLeasedTotal)
            .run();

          if ((updateRes.meta?.changes ?? 0) === 1) {
            jobs.push({
              uid: cand.row.uid,
              branch: cand.slug,
              lease_token: leaseToken,
              job:
                cand.row.job === 'check_members'
                  ? 'check_members'
                  : cand.row.job === 'add_member'
                    ? 'add_member'
                    : 'message',
              target_type: cand.row.target_type === 'group' ? 'group' : 'phone',
              target: cand.row.target,
              body: cand.row.body,
              expires_at: cand.row.expires_at,
              // D-134, BR-WA-65: the receipt PDF is drawn only when the gateway fetches this address.
              attachment:
                cand.row.attachment_kind === 'receipt' && cand.row.payment_uid && cand.row.receipt_no
                  ? {
                      url: `${apiOrigin}/api/gateway/media/${encodeURIComponent(cand.row.uid)}?${new URLSearchParams({
                        branch: cand.slug,
                        lease_token: leaseToken,
                      })}`,
                      filename: receiptFileName(cand.row.receipt_no),
                      mime: 'application/pdf',
                    }
                  : null,
            });
          }
        }
      }
    }

    senderCommands.push({
      sender_id: dbSender.id,
      desired: dbSender.desired as 'idle' | 'link' | 'logout',
      link_method: dbSender.link_method as 'qr' | 'code' | null,
      link_phone: dbSender.link_phone,
      gap_min_s: dbSender.gap_min_s,
      gap_max_s: dbSender.gap_max_s,
      jobs,
    });
  }

  return c.json(
    epGw01ResponseSchema.parse({
      server_time: at,
      poll_after_s: hasLinkingSender ? 2 : 15,
      senders: senderCommands,
    }),
    200,
  );
});

async function handleSenderFailureCount(
  env: Env,
  senderId: number | null,
  increment: boolean,
): Promise<void> {
  if (senderId === null) return;
  if (!increment) return;

  const sender = await env.DB_CENTRAL.prepare(
    'SELECT id, consecutive_failures, autopause_failures FROM wa_senders WHERE id = ?1',
  )
    .bind(senderId)
    .first<{ id: number; consecutive_failures: number; autopause_failures: number }>();

  if (!sender) return;
  const nextFailures = sender.consecutive_failures + 1;
  const shouldPause = nextFailures >= sender.autopause_failures ? 1 : 0;

  await env.DB_CENTRAL.prepare(
    `UPDATE wa_senders
        SET consecutive_failures = ?1,
            paused = CASE WHEN ?2 = 1 THEN 1 ELSE paused END,
            paused_reason = CASE
              WHEN ?2 = 1 AND paused = 0 THEN 'failures'
              WHEN ?2 = 1 AND paused = 1 AND paused_reason IS NULL THEN 'failures'
              ELSE paused_reason
            END
      WHERE id = ?3`,
  )
    .bind(nextFailures, shouldPause, sender.id)
    .run();
}

// EP-GW-02: POST /api/gateway/ack
registerRouteMetadata('EP-GW-02', 'POST', '/api/gateway/ack', false);
gatewayRoutes.post('/api/gateway/ack', gatewayAuthMiddleware, async (c) => {
  const req = parseWithSchema(epGw02RequestSchema, await readJsonBody(c));
  const env = c.env;
  const currentNow = now();
  const at = currentNow.toISOString();
  const centralDb = createCentralDb(env.DB_CENTRAL);

  const branchRows = await centralDb
    .select()
    .from(branches)
    .where(eq(branches.slug, req.branch))
    .limit(1);
  const branch = branchRows[0];
  if (!branch) {
    throw new AppError('NOT_FOUND', { entity: 'branch' });
  }
  const branchD1 = openBranchD1ByBinding(env, branch.db_binding);
  if (!branchD1) {
    throw new AppError('UNKNOWN_BINDING');
  }

  const outboxRow = await branchD1
    .prepare(
      `SELECT id, uid, job, status, attempts, lease_token, student_id, template_kind, related_type, related_id, target
       FROM wa_outbox
       WHERE uid = ?1`,
    )
    .bind(req.uid)
    .first<{
      id: number;
      uid: string;
      job: string;
      status: string;
      attempts: number;
      lease_token: string | null;
      student_id: number | null;
      template_kind: string;
      related_type: string | null;
      related_id: number | null;
      target: string;
    }>();

  // Stale lease or already acknowledged: ignore safely with 200 { ok: true } (BR-WA-16).
  if (!outboxRow || outboxRow.status !== 'leased' || outboxRow.lease_token !== req.lease_token) {
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  const branchDb = createBranchDb(branchD1);

  if (req.result === 'sent') {
    const sentStmts: D1PreparedStatement[] = [
      branchD1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'sent',
                  sent_at = COALESCE(sent_at, ?1),
                  wa_message_id = COALESCE(?2, wa_message_id),
                  last_error = NULL,
                  lease_token = NULL,
                  leased_at = NULL
            WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
        )
        .bind(at, req.wa_message_id ?? null, outboxRow.id, req.lease_token),
    ];

    if (outboxRow.job === 'check_members' && outboxRow.related_id !== null) {
      const toLast10 = (raw: string): string => {
        const digits = raw.replace(/\D+/g, '');
        return digits.length >= 10 ? digits.slice(-10) : digits;
      };
      const memberPhoneSet = new Set(
        (req.members ?? []).map(toLast10).filter((d) => d.length > 0),
      );
      const [groupRow, memberRows] = await Promise.all([
        branchD1
          .prepare('SELECT id, name FROM groups WHERE id = ?1 LIMIT 1')
          .bind(outboxRow.related_id)
          .first<{ id: number; name: string }>(),
        branchD1
          .prepare(
            `SELECT gm.student_id, gm.wa_added_at, s.whatsapp
               FROM group_members gm
               INNER JOIN students s ON s.id = gm.student_id
              WHERE gm.group_id = ?1`,
          )
          .bind(outboxRow.related_id)
          .all<{ student_id: number; wa_added_at: string | null; whatsapp: string }>(),
      ]);

      let found = 0;
      let missing = 0;
      for (const m of memberRows.results) {
        const present = memberPhoneSet.has(toLast10(m.whatsapp));
        if (present) {
          if (m.wa_added_at === null) {
            found += 1;
            sentStmts.push(
              branchD1
                .prepare(
                  `UPDATE group_members
                      SET wa_added_at = ?1,
                          add_queued_at = NULL,
                          add_error = NULL
                    WHERE group_id = ?2 AND student_id = ?3`,
                )
                .bind(at, outboxRow.related_id, m.student_id),
              branchD1
                .prepare(
                  `UPDATE wa_outbox
                      SET status = 'cancelled',
                          last_error = 'Already joined WhatsApp group'
                    WHERE job = 'add_member'
                      AND related_id = ?1
                      AND student_id = ?2
                      AND status = 'pending'`,
                )
                .bind(outboxRow.related_id, m.student_id),
            );
          }
        } else {
          missing += 1;
          if (m.wa_added_at !== null) {
            sentStmts.push(
              branchD1
                .prepare(
                  `UPDATE group_members
                      SET wa_added_at = NULL
                    WHERE group_id = ?1 AND student_id = ?2`,
                )
                .bind(outboxRow.related_id, m.student_id),
            );
          }
        }
      }

      sentStmts.push(
        branchD1
          .prepare(
            `UPDATE groups
                SET members_checked_at = ?1,
                    wa_error = NULL
              WHERE id = ?2`,
          )
          .bind(at, outboxRow.related_id),
        branchD1
          .prepare(
            `INSERT INTO audit_log (
              at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
              summary, before_json, after_json, client
            ) VALUES (
              ?1, NULL, 'WhatsApp Gateway', 'gateway', 'group.members_checked', 'groups',
              ?2, NULL, ?3, NULL, ?4, NULL
            )`,
          )
          .bind(
            at,
            outboxRow.related_id,
            `Checked who joined ${groupRow?.name ?? `group #${outboxRow.related_id}`}: ${found} newly found, ${missing} still to add`,
            JSON.stringify({ found, missing }),
          ),
      );
    }

    if (
      outboxRow.job === 'add_member' &&
      outboxRow.related_id !== null &&
      outboxRow.student_id !== null
    ) {
      sentStmts.push(
        branchD1
          .prepare(
            `UPDATE group_members
                SET wa_added_at = COALESCE(wa_added_at, ?1),
                    add_queued_at = NULL,
                    add_error = NULL
              WHERE group_id = ?2 AND student_id = ?3`,
          )
          .bind(at, outboxRow.related_id, outboxRow.student_id),
      );
    }

    const batchResults = await branchD1.batch(sentStmts);
    const outboxChanges = batchResults[0]?.meta?.changes ?? 0;

    if (outboxChanges === 1 && branch.wa_sender_id !== null) {
      if (outboxRow.job === 'check_members') {
        await env.DB_CENTRAL.prepare(
          `UPDATE wa_senders
              SET consecutive_failures = 0
            WHERE id = ?1`,
        )
          .bind(branch.wa_sender_id)
          .run();
      } else {
        const { day, hour } = istDayHourMin(currentNow);
        await env.DB_CENTRAL.batch([
          env.DB_CENTRAL.prepare(
            `INSERT INTO wa_send_counts (sender_id, day, hour, count, adds)
             VALUES (?1, ?2, ?3, 1, 0)
             ON CONFLICT(sender_id, day, hour) DO UPDATE SET count = wa_send_counts.count + 1`,
          ).bind(branch.wa_sender_id, day, hour),
          env.DB_CENTRAL.prepare(
            `UPDATE wa_senders
                SET consecutive_failures = 0
              WHERE id = ?1`,
          ).bind(branch.wa_sender_id),
        ]);
      }
    }
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  // Handle failed result according to error_code (docs/06 §4.2, BR-WA-15, BR-WA-19, BR-WA-54).
  const errCode = req.error_code ?? 'UNKNOWN';
  const errText = req.error?.trim() || errCode;
  const nextAttempts = outboxRow.attempts + 1;

  if (
    errCode === 'NOT_GROUP_ADMIN' &&
    outboxRow.job === 'check_members' &&
    outboxRow.related_id !== null
  ) {
    await branchD1.batch([
      branchD1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'failed',
                  attempts = ?1,
                  last_error = ?2,
                  lease_token = NULL,
                  leased_at = NULL
            WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
        )
        .bind(nextAttempts, errText, outboxRow.id, req.lease_token),
      branchD1
        .prepare(
          `UPDATE groups
              SET wa_error = ?1
            WHERE id = ?2`,
        )
        .bind(
          "The school's number cannot read this group. Check the link and that the number is an admin.",
          outboxRow.related_id,
        ),
    ]);
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  if (errCode === 'NOT_GROUP_ADMIN' && outboxRow.job === 'message') {
    await branchD1
      .prepare(
        `UPDATE wa_outbox
            SET status = 'failed',
                attempts = ?1,
                last_error = ?2,
                lease_token = NULL,
                leased_at = NULL
          WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
      )
      .bind(nextAttempts, errText, outboxRow.id, req.lease_token)
      .run();
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  if (
    (errCode === 'ADD_REFUSED' || errCode === 'NOT_GROUP_ADMIN') &&
    outboxRow.job === 'add_member' &&
    outboxRow.related_id !== null &&
    outboxRow.student_id !== null
  ) {
    const addErr = errCode === 'NOT_GROUP_ADMIN' ? 'not_admin' : 'refused';
    const failStmts: D1PreparedStatement[] = [
      branchD1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'failed',
                  attempts = ?1,
                  last_error = ?2,
                  lease_token = NULL,
                  leased_at = NULL
            WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
        )
        .bind(nextAttempts, errText, outboxRow.id, req.lease_token),
      branchD1
        .prepare(
          `UPDATE group_members
              SET add_queued_at = NULL,
                  add_error = ?1
            WHERE group_id = ?2 AND student_id = ?3`,
        )
        .bind(addErr, outboxRow.related_id, outboxRow.student_id),
    ];

    const [studentRow, groupRow, settings] = await Promise.all([
      branchD1
        .prepare('SELECT id, uid, code, name, whatsapp, wa_blocked, wa_invalid FROM students WHERE id = ?1')
        .bind(outboxRow.student_id)
        .first<{
          id: number;
          uid: string;
          code: string;
          name: string;
          whatsapp: string;
          wa_blocked: number;
          wa_invalid: number;
        }>(),
      branchD1
        .prepare('SELECT id, name, invite_link FROM groups WHERE id = ?1')
        .bind(outboxRow.related_id)
        .first<{ id: number; name: string; invite_link: string | null }>(),
      getBranchSettings(branchDb),
    ]);

    if (studentRow && groupRow?.invite_link) {
      const today = todayIST(currentNow);
      const invite = await prepareEnqueue({
        d1: branchD1,
        waSenderId: branch.wa_sender_id,
        kind: 'group_invite',
        student: studentRow,
        values: {
          branch_name: settings.profile.name,
          branch_phone: settings.profile.phone,
          group_name: groupRow.name,
          group_link: groupRow.invite_link,
        },
        dedupeKey: `invite:${groupRow.id}:${studentRow.id}:${today}`,
        actor: { id: null, name: 'WhatsApp Gateway' },
        relatedType: 'group',
        relatedId: groupRow.id,
        at,
      });
      if (invite.statement) {
        failStmts.push(
          invite.statement,
          branchD1
            .prepare(
              `UPDATE group_members
                  SET invite_sent_at = COALESCE(invite_sent_at, ?1)
                WHERE group_id = ?2 AND student_id = ?3`,
            )
            .bind(at, groupRow.id, studentRow.id),
        );
      }
    }

    await branchD1.batch(failStmts);
    // Final direct-add refusals never count against consecutive_failures (BR-WA-54).
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  if (errCode === 'NOT_ON_WHATSAPP') {
    const stmts: D1PreparedStatement[] = [
      branchD1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'failed',
                  attempts = ?1,
                  last_error = ?2,
                  lease_token = NULL,
                  leased_at = NULL
            WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
        )
        .bind(nextAttempts, errText, outboxRow.id, req.lease_token),
    ];

    if (
      outboxRow.job === 'add_member' &&
      outboxRow.related_id !== null &&
      outboxRow.student_id !== null
    ) {
      stmts.push(
        branchD1
          .prepare(
            `UPDATE group_members
                SET add_queued_at = NULL,
                    add_error = 'failed'
              WHERE group_id = ?1 AND student_id = ?2`,
          )
          .bind(outboxRow.related_id, outboxRow.student_id),
      );
    }

    if (outboxRow.student_id !== null) {
      stmts.push(
        branchD1
          .prepare(`UPDATE students SET wa_invalid = 1, updated_at = ?1 WHERE id = ?2`)
          .bind(at, outboxRow.student_id),
        branchD1
          .prepare(
            `UPDATE wa_outbox
                SET status = 'cancelled',
                    last_error = 'Invalid WhatsApp number'
              WHERE student_id = ?1 AND status = 'pending' AND id != ?2`,
          )
          .bind(outboxRow.student_id, outboxRow.id),
        branchD1
          .prepare(
            `INSERT INTO audit_log (
              at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
              summary, before_json, after_json, client
            ) VALUES (
              ?1, NULL, 'WhatsApp Gateway', 'gateway', 'wa.number_invalid', 'students',
              ?2, ?2, ?3, ?4, ?5, NULL
            )`,
          )
          .bind(
            at,
            outboxRow.student_id,
            `Marked WhatsApp number invalid after NOT_ON_WHATSAPP (${outboxRow.uid})`,
            JSON.stringify({ wa_invalid: false }),
            JSON.stringify({ wa_invalid: true, outbox_uid: outboxRow.uid }),
          ),
      );
    }

    await branchD1.batch(stmts);
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  if (errCode === 'EXPIRED') {
    const expStmts: D1PreparedStatement[] = [
      branchD1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'expired',
                  attempts = ?1,
                  last_error = ?2,
                  lease_token = NULL,
                  leased_at = NULL
            WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
        )
        .bind(nextAttempts, errText, outboxRow.id, req.lease_token),
    ];
    if (
      outboxRow.job === 'add_member' &&
      outboxRow.related_id !== null &&
      outboxRow.student_id !== null
    ) {
      expStmts.push(
        branchD1
          .prepare(
            `UPDATE group_members
                SET add_queued_at = NULL,
                    add_error = 'failed'
              WHERE group_id = ?1 AND student_id = ?2`,
          )
          .bind(outboxRow.related_id, outboxRow.student_id),
      );
    }
    await branchD1.batch(expStmts);
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  if (errCode === 'REJECTED') {
    const rejStmts: D1PreparedStatement[] = [
      branchD1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'failed',
                  attempts = ?1,
                  last_error = ?2,
                  lease_token = NULL,
                  leased_at = NULL
            WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
        )
        .bind(nextAttempts, errText, outboxRow.id, req.lease_token),
    ];
    if (
      outboxRow.job === 'add_member' &&
      outboxRow.related_id !== null &&
      outboxRow.student_id !== null
    ) {
      rejStmts.push(
        branchD1
          .prepare(
            `UPDATE group_members
                SET add_queued_at = NULL,
                    add_error = 'failed'
              WHERE group_id = ?1 AND student_id = ?2`,
          )
          .bind(outboxRow.related_id, outboxRow.student_id),
      );
    }
    await branchD1.batch(rejStmts);
    await handleSenderFailureCount(env, branch.wa_sender_id, true);
    return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
  }

  // Retryable codes: DISCONNECTED, TIMEOUT, UNKNOWN (BR-WA-15: up to 3 attempts total).
  if (nextAttempts < 3) {
    const nextSendAfter = new Date(currentNow.getTime() + nextAttempts * RETRY_BASE_DELAY_MS).toISOString();
    await branchD1
      .prepare(
        `UPDATE wa_outbox
            SET status = 'pending',
                attempts = ?1,
                last_error = ?2,
                send_after = ?3,
                lease_token = NULL,
                leased_at = NULL
          WHERE id = ?4 AND status = 'leased' AND lease_token = ?5`,
      )
      .bind(nextAttempts, errText, nextSendAfter, outboxRow.id, req.lease_token)
      .run();
  } else {
    const finalFailStmts: D1PreparedStatement[] = [
      branchD1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'failed',
                  attempts = ?1,
                  last_error = ?2,
                  lease_token = NULL,
                  leased_at = NULL
            WHERE id = ?3 AND status = 'leased' AND lease_token = ?4`,
        )
        .bind(nextAttempts, errText, outboxRow.id, req.lease_token),
    ];
    if (
      outboxRow.job === 'add_member' &&
      outboxRow.related_id !== null &&
      outboxRow.student_id !== null
    ) {
      finalFailStmts.push(
        branchD1
          .prepare(
            `UPDATE group_members
                SET add_queued_at = NULL,
                    add_error = 'failed'
              WHERE group_id = ?1 AND student_id = ?2`,
          )
          .bind(outboxRow.related_id, outboxRow.student_id),
      );
    }
    await branchD1.batch(finalFailStmts);
  }

  await handleSenderFailureCount(env, branch.wa_sender_id, true);
  return c.json(epGw02ResponseSchema.parse({ ok: true }), 200);
});

// EP-GW-03: GET /api/gateway/state (D-128). Every stored row of every sender, as ciphertext.
registerRouteMetadata('EP-GW-03', 'GET', '/api/gateway/state', false);
gatewayRoutes.get('/api/gateway/state', gatewayAuthMiddleware, async (c) => {
  const { results } = await c.env.DB_CENTRAL.prepare(
    'SELECT sender_id, type, id, value FROM gateway_auth_state ORDER BY sender_id',
  ).all<{ sender_id: number; type: string; id: string; value: string }>();

  const bySender = new Map<number, Array<{ type: string; id: string; value: string }>>();
  for (const row of results) {
    const rows = bySender.get(row.sender_id) ?? [];
    rows.push({ type: row.type, id: row.id, value: row.value });
    bySender.set(row.sender_id, rows);
  }
  return c.json(
    epGw03ResponseSchema.parse({
      senders: Array.from(bySender, ([sender_id, rows]) => ({ sender_id, rows })),
    }),
    200,
  );
});

// EP-GW-04: PUT /api/gateway/state/:sender_id (D-128). clear, then delete, then set, in one batch.
registerRouteMetadata('EP-GW-04', 'PUT', '/api/gateway/state/:sender_id', false);
gatewayRoutes.put('/api/gateway/state/:sender_id', gatewayAuthMiddleware, async (c) => {
  const senderId = parsePositiveId(c.req.param('sender_id'), 'sender_id');
  const req = parseWithSchema(epGw04RequestSchema, await readJsonBody(c));
  const d1 = c.env.DB_CENTRAL;
  const ok = () => c.json(epGw04ResponseSchema.parse({ ok: true }), 200);

  // An unknown sender stores nothing and still answers 200, as EP-GW-02 does for a missing row.
  const sender = await d1.prepare('SELECT id FROM wa_senders WHERE id = ?1').bind(senderId).first();
  if (!sender) return ok();

  const at = now().toISOString();
  const statements: D1PreparedStatement[] = [];
  if (req.clear) {
    statements.push(d1.prepare('DELETE FROM gateway_auth_state WHERE sender_id = ?1').bind(senderId));
  }
  for (const key of req.delete) {
    statements.push(
      d1
        .prepare('DELETE FROM gateway_auth_state WHERE sender_id = ?1 AND type = ?2 AND id = ?3')
        .bind(senderId, key.type, key.id),
    );
  }
  for (const row of req.set) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO gateway_auth_state (sender_id, type, id, value, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT(sender_id, type, id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        )
        .bind(senderId, row.type, row.id, row.value, at),
    );
  }
  if (statements.length > 0) await d1.batch(statements);
  return ok();
});

// EP-GW-05: GET /api/gateway/media/:uid (D-134, D-138, BR-WA-65, S32). The receipt PDF of a message the gateway
// holds a lease for, in the branch named by the row: the browser's upload (EP-PAY-16) when there is one, else the
// D-134 drawing, stored nowhere. Every refusal is 404, so the gateway sends the text alone.
registerRouteMetadata('EP-GW-05', 'GET', '/api/gateway/media/:uid', false);
gatewayRoutes.get('/api/gateway/media/:uid', gatewayAuthMiddleware, async (c) => {
  const notFound = () => new AppError('NOT_FOUND', { entity: 'media' });
  const slug = c.req.query('branch') ?? '';
  const leaseToken = c.req.query('lease_token') ?? '';
  if (!slug || !leaseToken) throw notFound();

  const branch = (
    await createCentralDb(c.env.DB_CENTRAL).select().from(branches).where(eq(branches.slug, slug)).limit(1)
  )[0];
  const branchD1 = branch ? openBranchD1ByBinding(c.env, branch.db_binding) : null;
  if (!branchD1) throw notFound();
  const files = branch ? openBranchFilesByBinding(c.env, branch.r2_binding) : null;

  const row = await branchD1
    .prepare('SELECT status, lease_token, attachment_kind, payment_uid FROM wa_outbox WHERE uid = ?1')
    .bind(c.req.param('uid'))
    .first<{ status: string; lease_token: string | null; attachment_kind: string | null; payment_uid: string | null }>();
  if (!row || row.status !== 'leased' || row.lease_token !== leaseToken || row.attachment_kind !== 'receipt' || !row.payment_uid) {
    throw notFound();
  }

  const payment = await branchD1
    .prepare('SELECT receipt_no, created_at FROM payments WHERE uid = ?1')
    .bind(row.payment_uid)
    .first<{ receipt_no: string; created_at: string }>();
  if (!payment) throw notFound();
  const headers = {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${receiptFileName(payment.receipt_no)}"`,
    'Cache-Control': 'no-store',
  };

  // D-138: the app's own receipt, uploaded by the screen that saved the payment.
  const uploaded = files ? await findUploadedReceipt(files, row.payment_uid, payment.created_at) : null;
  if (uploaded) return new Response(uploaded.body, { status: 200, headers });

  const pdf = await buildReceiptPdf(branchD1, row.payment_uid);
  if (!pdf) throw notFound();
  return new Response(pdf.bytes, { status: 200, headers });
});
