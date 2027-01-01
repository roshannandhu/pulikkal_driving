import { todayIST } from '@pulikkal/shared/dates';
import { collectBranchDailyPushes, collectDailySummaryPushes } from './daily';
import {
  collectBranchEventPushes,
  collectCentralEventPushes,
  isPushQuietHours,
} from './events';
import { setSystemKvValues } from './kv';
import {
  expandQueuedPushesToTokens,
  sendExpoPushMessages,
  type PushLogFn,
  type QueuedUserPush,
} from './send';
import { collectBranchStateChangePushes, collectGatewayStatePushes } from './state';

export interface PushScanBranch {
  id: number;
  slug: string;
  wa_sender_id: number | null;
}

export interface PushScanOptions {
  pushFetch?: typeof fetch;
  logError?: PushLogFn;
}

/**
 * Runs the D-119 push scan for a single branch. During IST quiet hours (21:00 to 07:00) it
 * sends nothing and leaves every cursor and state key untouched (BR-PSH-07).
 */
export async function runBranchPushScan(
  centralD1: D1Database,
  branchD1: D1Database,
  branch: PushScanBranch,
  currentNow: Date,
  options: PushScanOptions = {},
): Promise<void> {
  if (isPushQuietHours(currentNow)) return;

  const at = currentNow.toISOString();
  const today = todayIST(currentNow);

  const [eventRes, stateRes, dailyRes] = await Promise.all([
    collectBranchEventPushes({
      centralD1,
      branchD1,
      branchId: branch.id,
      branchSlug: branch.slug,
      at,
    }),
    collectBranchStateChangePushes({
      centralD1,
      branchD1,
      branchId: branch.id,
      branchSlug: branch.slug,
      waSenderId: branch.wa_sender_id,
      currentNow,
      today,
    }),
    collectBranchDailyPushes({
      centralD1,
      branchD1,
      branchId: branch.id,
      branchSlug: branch.slug,
      currentNow,
      today,
    }),
  ]);

  const queued: QueuedUserPush[] = [
    ...eventRes.pushes,
    ...stateRes.pushes,
    ...dailyRes.pushes,
  ];
  const kvUpdates = [
    ...(eventRes.nextCursorKv ? [eventRes.nextCursorKv] : []),
    ...stateRes.kvUpdates,
    ...dailyRes.kvUpdates,
  ];

  // Expand to active tokens before updating cursors/state; then commit cursors regardless of
  // whether Expo succeeds so a transient failure never replays old alerts (BR-PSH-08).
  const messages = await expandQueuedPushesToTokens(centralD1, queued);
  await setSystemKvValues(centralD1, kvUpdates, at);
  await sendExpoPushMessages({
    centralD1,
    messages,
    branchSlug: branch.slug,
    at,
    pushFetch: options.pushFetch,
    logError: options.logError,
  });
}

/**
 * Runs the central push scan (central admin events, the 20:00 daily summary and the WhatsApp
 * server's state, D-146) once per scheduler run.
 */
export async function runCentralPushScan(
  centralD1: D1Database,
  currentNow: Date,
  options: PushScanOptions = {},
): Promise<void> {
  if (isPushQuietHours(currentNow)) return;

  const at = currentNow.toISOString();
  const today = todayIST(currentNow);

  const [eventRes, summaryRes, gatewayRes] = await Promise.all([
    collectCentralEventPushes({ centralD1, at }),
    collectDailySummaryPushes({ centralD1, currentNow, today }),
    collectGatewayStatePushes({ centralD1, currentNow }),
  ]);

  const queued = [...eventRes.pushes, ...summaryRes.pushes, ...gatewayRes.pushes];
  const kvUpdates = [
    ...(eventRes.nextCursorKv ? [eventRes.nextCursorKv] : []),
    ...summaryRes.kvUpdates,
    ...gatewayRes.kvUpdates,
  ];

  const messages = await expandQueuedPushesToTokens(centralD1, queued);
  await setSystemKvValues(centralD1, kvUpdates, at);
  await sendExpoPushMessages({
    centralD1,
    messages,
    at,
    pushFetch: options.pushFetch,
    logError: options.logError,
  });
}
