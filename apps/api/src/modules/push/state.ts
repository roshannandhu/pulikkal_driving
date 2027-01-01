import { getSystemKvMap } from './kv';
import { findActiveBranchStaffIds, findActiveSuperAdminIds } from './receivers';
import type { QueuedUserPush } from './send';
import { PUSH_TEXT } from './text';

const DAY_MS = 24 * 60 * 60 * 1000;
const GATEWAY_OFFLINE_PUSH_MS = 15 * 60 * 1000;

/**
 * D-146, BR-PSH-08: every Super Admin is told once when the gateway has not pulled for 15 minutes
 * (`push.gateway`). Coming back writes `ok` and sends nothing; no pull ever recorded sends nothing.
 */
export async function collectGatewayStatePushes(options: {
  centralD1: D1Database;
  currentNow: Date;
}): Promise<{ pushes: QueuedUserPush[]; kvUpdates: Array<{ key: string; value: string }> }> {
  const { centralD1, currentNow } = options;
  const stateKey = 'push.gateway';
  const kv = await getSystemKvMap(centralD1, ['gateway.last_pull_at', stateKey]);
  const lastPullMs = Date.parse(kv.get('gateway.last_pull_at') ?? '');
  if (Number.isNaN(lastPullMs)) return { pushes: [], kvUpdates: [] };

  const nextState = currentNow.getTime() - lastPullMs > GATEWAY_OFFLINE_PUSH_MS ? 'offline' : 'ok';
  if (kv.get(stateKey) === nextState) return { pushes: [], kvUpdates: [] };

  const pushes: QueuedUserPush[] =
    nextState === 'offline'
      ? (await findActiveSuperAdminIds(centralD1)).map((userId) => ({
          userId,
          spec: PUSH_TEXT.wa_server_offline,
          count: 1,
        }))
      : [];
  return { pushes, kvUpdates: [{ key: stateKey, value: nextState }] };
}

export async function collectBranchStateChangePushes(options: {
  centralD1: D1Database;
  branchD1: D1Database;
  branchId: number;
  branchSlug: string;
  waSenderId: number | null;
  currentNow: Date;
  today: string;
}): Promise<{ pushes: QueuedUserPush[]; kvUpdates: Array<{ key: string; value: string }> }> {
  const { centralD1, branchD1, branchId, branchSlug, waSenderId, currentNow, today } = options;
  const waKey = `push.wa.${branchSlug}`;
  const failedKey = `push.wa_failed.${branchSlug}`;

  const [kv, senderRow, failedRow] = await Promise.all([
    getSystemKvMap(centralD1, [waKey, failedKey]),
    waSenderId !== null
      ? centralD1
          .prepare('SELECT status, paused FROM wa_senders WHERE id = ?1 LIMIT 1')
          .bind(waSenderId)
          .first<{ status: string; paused: number }>()
      : Promise.resolve(null),
    branchD1
      .prepare(
        `SELECT COUNT(*) AS cnt
           FROM wa_outbox
          WHERE status = 'failed'
            AND created_at >= ?1`,
      )
      .bind(new Date(currentNow.getTime() - DAY_MS).toISOString())
      .first<{ cnt: number }>(),
  ]);

  const pushes: QueuedUserPush[] = [];
  const kvUpdates: Array<{ key: string; value: string }> = [];
  let staffIds: number[] | null = null;
  const getStaffIds = async () => {
    if (staffIds === null) {
      staffIds = await findActiveBranchStaffIds(centralD1, branchId);
    }
    return staffIds;
  };

  if (senderRow) {
    const nextState =
      senderRow.status !== 'connected'
        ? 'disconnected'
        : senderRow.paused === 1
          ? 'paused'
          : 'ok';
    const prevState = kv.get(waKey);
    if (prevState !== nextState) {
      kvUpdates.push({ key: waKey, value: nextState });
      if (nextState === 'disconnected' || nextState === 'paused') {
        const spec = nextState === 'disconnected' ? PUSH_TEXT.wa_disconnected : PUSH_TEXT.wa_paused;
        for (const userId of await getStaffIds()) {
          pushes.push({ userId, spec, count: 1, branchSlug });
        }
      }
    }
  }

  const failedCount = Number(failedRow?.cnt ?? 0);
  if (failedCount > 0 && kv.get(failedKey) !== today) {
    kvUpdates.push({ key: failedKey, value: today });
    for (const userId of await getStaffIds()) {
      pushes.push({
        userId,
        spec: PUSH_TEXT.wa_failed,
        count: failedCount,
        branchSlug,
      });
    }
  }

  return { pushes, kvUpdates };
}
