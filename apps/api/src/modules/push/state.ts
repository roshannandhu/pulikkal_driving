import { getSystemKvMap } from './kv';
import { findActiveBranchStaffIds } from './receivers';
import type { QueuedUserPush } from './send';
import { PUSH_TEXT } from './text';

const DAY_MS = 24 * 60 * 60 * 1000;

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
