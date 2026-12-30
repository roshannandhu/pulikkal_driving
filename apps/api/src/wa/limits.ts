import { todayIST } from '@pulikkal/shared/dates';
import { isWithinSendingHours } from '@pulikkal/shared/templates';
import type { Estimate } from '@pulikkal/shared/types';

const IST_OFFSET_MS = 330 * 60_000;
const HOUR_MS = 3_600_000;

export interface SenderLimitConfig {
  id: number;
  status: string;
  paused: number;
  paused_reason: string | null;
  per_hour: number;
  per_day: number;
  adds_per_day: number;
  gap_min_s: number;
  gap_max_s: number;
  send_from_min: number;
  send_to_min: number;
}

export interface SenderCountSnapshot {
  sent_this_hour: number;
  sent_today: number;
  added_today: number;
}

export function istDayHourMin(at: Date): { day: string; hour: number; minOfDay: number } {
  const ist = new Date(at.getTime() + IST_OFFSET_MS);
  const day = todayIST(at);
  const hour = ist.getUTCHours();
  const minOfDay = hour * 60 + ist.getUTCMinutes();
  return { day, hour, minOfDay };
}

function istDayStartUtcMs(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS;
}

/**
 * Whether the sender may be handed jobs now, and how many. Outside the sending hours the answer is still
 * "allowed", with `anyHourOnly`: only the money messages of ANY_HOUR_TEMPLATE_KINDS may be handed out (D-137).
 * The hour and day caps count them as usual.
 */
export function canSendNow(
  sender: SenderLimitConfig,
  sentThisHour: number,
  sentToday: number,
  leasedCount: number,
  at: Date,
): {
  allowed: boolean;
  remaining: number;
  anyHourOnly?: boolean;
  reason?: 'paused' | 'disconnected' | 'hours' | 'hour_cap' | 'day_cap';
} {
  if (sender.paused === 1) {
    return { allowed: false, remaining: 0, reason: 'paused' };
  }
  if (sender.status !== 'connected') {
    return { allowed: false, remaining: 0, reason: 'disconnected' };
  }
  const hourRemaining = sender.per_hour - (sentThisHour + leasedCount);
  if (hourRemaining <= 0) {
    return { allowed: false, remaining: 0, reason: 'hour_cap' };
  }
  const dayRemaining = sender.per_day - (sentToday + leasedCount);
  if (dayRemaining <= 0) {
    return { allowed: false, remaining: 0, reason: 'day_cap' };
  }
  const remaining = Math.min(hourRemaining, dayRemaining);
  if (!isWithinSendingHours(sender, at)) {
    return { allowed: true, remaining, anyHourOnly: true, reason: 'hours' };
  }
  return { allowed: true, remaining };
}

/**
 * Estimates completion time accounting for queue depth, current hour/day counts,
 * hourly & daily caps, sending window (IST), and average gap between messages (docs/06 §7.1).
 */
export function estimateSendWindow(
  sender: SenderLimitConfig,
  counts: SenderCountSnapshot,
  pendingAhead: number,
  newCount: number,
  at: Date,
): Estimate {
  if (sender.paused === 1) {
    return {
      count: newCount,
      minutes: -1,
      finishes_at: at.toISOString(),
      spills_to_next_day: false,
    };
  }
  if (newCount <= 0) {
    return {
      count: 0,
      minutes: 0,
      finishes_at: at.toISOString(),
      spills_to_next_day: false,
    };
  }

  const avgGapSec = Math.max(1, (sender.gap_min_s + sender.gap_max_s) / 2);
  const perHourEffective = Math.max(1, Math.min(sender.per_hour, Math.floor(3600 / avgGapSec)));
  let remainingToSchedule = Math.max(0, pendingAhead) + newCount;

  const startMs = at.getTime();
  const startInfo = istDayHourMin(at);
  let curDay = startInfo.day;
  let dayUsed = counts.sent_today;
  let hourStartMs = istDayStartUtcMs(curDay) + startInfo.hour * HOUR_MS;
  let finishesMs = startMs;

  // Walk hour by hour in IST per docs/06 §7.1.
  for (let step = 0; step < 50_000 && remainingToSchedule > 0; step += 1) {
    const curHourEndMs = hourStartMs + HOUR_MS;
    const hourInfo = istDayHourMin(new Date(hourStartMs));
    if (hourInfo.day !== curDay) {
      curDay = hourInfo.day;
      dayUsed = 0;
    }

    const dayStartMs = istDayStartUtcMs(curDay);
    const windowStartMs = dayStartMs + sender.send_from_min * 60_000;
    const windowEndMs = dayStartMs + sender.send_to_min * 60_000;

    const activeStartMs = Math.max(hourStartMs, windowStartMs, startMs);
    const activeEndMs = Math.min(curHourEndMs, windowEndMs);

    if (activeEndMs > activeStartMs && dayUsed < sender.per_day) {
      const shareOfHour = (activeEndMs - activeStartMs) / HOUR_MS;
      const timeCap = Math.floor(shareOfHour * perHourEffective);
      const hourAllowance =
        step === 0
          ? Math.max(0, Math.min(perHourEffective - counts.sent_this_hour, timeCap))
          : Math.min(perHourEffective, timeCap);
      const dayAllowance = Math.max(0, sender.per_day - dayUsed);
      const cap = Math.min(hourAllowance, dayAllowance);

      if (cap > 0) {
        if (remainingToSchedule <= cap) {
          const fraction = remainingToSchedule / cap;
          finishesMs = Math.round(activeStartMs + fraction * (activeEndMs - activeStartMs));
          remainingToSchedule = 0;
          break;
        }
        remainingToSchedule -= cap;
        dayUsed += cap;
        finishesMs = activeEndMs;
      }
    }

    hourStartMs = curHourEndMs;
  }

  const finishesAt = new Date(Math.max(startMs, finishesMs));
  const diffMin = Math.ceil((finishesAt.getTime() - startMs) / 60_000);
  const minutes = Math.max(1, diffMin);

  return {
    count: newCount,
    minutes,
    finishes_at: finishesAt.toISOString(),
    spills_to_next_day: todayIST(finishesAt) !== todayIST(at),
  };
}

export async function getSenderCounts(
  centralD1: D1Database,
  senderId: number,
  at: Date,
): Promise<SenderCountSnapshot> {
  const { day, hour } = istDayHourMin(at);
  const row = await centralD1
    .prepare(
      `SELECT
         COALESCE(SUM(count), 0) AS sent_today,
         COALESCE(SUM(CASE WHEN hour = ?3 THEN count ELSE 0 END), 0) AS sent_this_hour,
         COALESCE(SUM(adds), 0) AS added_today
       FROM wa_send_counts
       WHERE sender_id = ?1 AND day = ?2`,
    )
    .bind(senderId, day, hour)
    .first<{ sent_today: number; sent_this_hour: number; added_today: number }>();

  return {
    sent_this_hour: Number(row?.sent_this_hour ?? 0),
    sent_today: Number(row?.sent_today ?? 0),
    added_today: Number(row?.added_today ?? 0),
  };
}

export async function getAllSenderCounts(
  centralD1: D1Database,
  at: Date,
): Promise<Map<number, SenderCountSnapshot>> {
  const { day, hour } = istDayHourMin(at);
  const res = await centralD1
    .prepare(
      `SELECT
         sender_id,
         COALESCE(SUM(count), 0) AS sent_today,
         COALESCE(SUM(CASE WHEN hour = ?2 THEN count ELSE 0 END), 0) AS sent_this_hour,
         COALESCE(SUM(adds), 0) AS added_today
       FROM wa_send_counts
       WHERE day = ?1
       GROUP BY sender_id`,
    )
    .bind(day, hour)
    .all<{ sender_id: number; sent_today: number; sent_this_hour: number; added_today: number }>();

  const map = new Map<number, SenderCountSnapshot>();
  for (const row of res.results) {
    map.set(row.sender_id, {
      sent_this_hour: Number(row.sent_this_hour),
      sent_today: Number(row.sent_today),
      added_today: Number(row.added_today),
    });
  }
  return map;
}
