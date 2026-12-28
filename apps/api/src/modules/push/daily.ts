import { addDays } from '@pulikkal/shared/dates';
import { istDayHourMin } from '../../wa/limits';
import { countOverdueDues } from '../payments/queries';
import { getSystemKvMap } from './kv';
import {
  findActiveBranchStaffIds,
  findActiveInstructorUsersByStaffIds,
  findActiveSuperAdminIds,
  findActiveVehicleIncharges,
} from './receivers';
import type { QueuedUserPush } from './send';
import { PUSH_TEXT } from './text';

const QUIET_START_MIN = 21 * 60;
const FEES_OVERDUE_MIN = 9 * 60;
const EVENING_ITEMS_MIN = 18 * 60;
const DAILY_SUMMARY_MIN = 20 * 60;

export async function collectBranchDailyPushes(options: {
  centralD1: D1Database;
  branchD1: D1Database;
  branchId: number;
  branchSlug: string;
  currentNow: Date;
  today: string;
}): Promise<{ pushes: QueuedUserPush[]; kvUpdates: Array<{ key: string; value: string }> }> {
  const { centralD1, branchD1, branchId, branchSlug, currentNow, today } = options;
  const { minOfDay } = istDayHourMin(currentNow);
  if (minOfDay >= QUIET_START_MIN) {
    return { pushes: [], kvUpdates: [] };
  }

  const feesKey = `push.daily.fees_overdue.${branchSlug}`;
  const testsKey = `push.daily.tests_tomorrow.${branchSlug}`;
  const vehicleKey = `push.daily.vehicle_log.${branchSlug}`;

  const kv = await getSystemKvMap(centralD1, [feesKey, testsKey, vehicleKey]);
  const feesDue = minOfDay >= FEES_OVERDUE_MIN && kv.get(feesKey) !== today;
  const testsDue = minOfDay >= EVENING_ITEMS_MIN && kv.get(testsKey) !== today;
  const vehicleDue = minOfDay >= EVENING_ITEMS_MIN && kv.get(vehicleKey) !== today;

  if (!feesDue && !testsDue && !vehicleDue) {
    return { pushes: [], kvUpdates: [] };
  }

  const pushes: QueuedUserPush[] = [];
  const kvUpdates: Array<{ key: string; value: string }> = [];
  let staffIds: number[] | null = null;
  const getStaffIds = async () => {
    if (staffIds === null) {
      staffIds = await findActiveBranchStaffIds(centralD1, branchId);
    }
    return staffIds;
  };

  if (feesDue) {
    kvUpdates.push({ key: feesKey, value: today });
    const overdueCount = await countOverdueDues(branchD1, today);
    if (overdueCount > 0) {
      for (const userId of await getStaffIds()) {
        pushes.push({
          userId,
          spec: PUSH_TEXT.fees_overdue,
          count: overdueCount,
          branchSlug,
        });
      }
    }
  }

  if (testsDue) {
    kvUpdates.push({ key: testsKey, value: today });
    const tomorrow = addDays(today, 1);
    const rowsRes = await branchD1
      .prepare(
        `SELECT instructor_staff_id, COUNT(*) AS cnt
           FROM students
          WHERE status = 'active'
            AND test_date = ?1
            AND NOT (
              (category IN ('learning_licence', 'licence_only') AND stage = 'licence_issued')
              OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
            )
          GROUP BY instructor_staff_id`,
      )
      .bind(tomorrow)
      .all<{ instructor_staff_id: number | null; cnt: number }>();

    const rows = rowsRes.results ?? [];
    let totalCount = 0;
    const byInstructor = new Map<number, number>();
    for (const row of rows) {
      const cnt = Number(row.cnt ?? 0);
      totalCount += cnt;
      if (row.instructor_staff_id !== null && cnt > 0) {
        byInstructor.set(
          row.instructor_staff_id,
          (byInstructor.get(row.instructor_staff_id) ?? 0) + cnt,
        );
      }
    }

    if (totalCount > 0) {
      for (const userId of await getStaffIds()) {
        pushes.push({
          userId,
          spec: PUSH_TEXT.tests_tomorrow_staff,
          count: totalCount,
          branchSlug,
        });
      }
      if (byInstructor.size > 0) {
        const instUsers = await findActiveInstructorUsersByStaffIds(
          centralD1,
          branchId,
          Array.from(byInstructor.keys()),
        );
        for (const [instStaffId, cnt] of byInstructor.entries()) {
          for (const userId of instUsers.get(instStaffId) ?? []) {
            pushes.push({
              userId,
              spec: PUSH_TEXT.instructor_test_tomorrow,
              count: cnt,
              branchSlug,
            });
          }
        }
      }
    }
  }

  if (vehicleDue) {
    kvUpdates.push({ key: vehicleKey, value: today });
    const incharges = await findActiveVehicleIncharges(centralD1, branchId);
    if (incharges.length > 0) {
      const loggedRes = await branchD1
        .prepare(
          `SELECT DISTINCT driver_staff_id
             FROM vehicle_logs
            WHERE log_date = ?1
              AND voided_at IS NULL`,
        )
        .bind(today)
        .all<{ driver_staff_id: number }>();
      const loggedStaffIds = new Set((loggedRes.results ?? []).map((r) => r.driver_staff_id));
      for (const vi of incharges) {
        if (vi.staffId === null || !loggedStaffIds.has(vi.staffId)) {
          pushes.push({
            userId: vi.userId,
            spec: PUSH_TEXT.vehicle_no_log,
            count: 1,
            branchSlug,
          });
        }
      }
    }
  }

  return { pushes, kvUpdates };
}

export async function collectDailySummaryPushes(options: {
  centralD1: D1Database;
  currentNow: Date;
  today: string;
}): Promise<{ pushes: QueuedUserPush[]; kvUpdates: Array<{ key: string; value: string }> }> {
  const { centralD1, currentNow, today } = options;
  const { minOfDay } = istDayHourMin(currentNow);
  if (minOfDay < DAILY_SUMMARY_MIN || minOfDay >= QUIET_START_MIN) {
    return { pushes: [], kvUpdates: [] };
  }

  const summaryKey = 'push.daily.summary';
  const kv = await getSystemKvMap(centralD1, [summaryKey]);
  if (kv.get(summaryKey) === today) {
    return { pushes: [], kvUpdates: [] };
  }

  const superAdminIds = await findActiveSuperAdminIds(centralD1);
  return {
    pushes: superAdminIds.map((userId) => ({
      userId,
      spec: PUSH_TEXT.daily_summary,
      count: 1,
    })),
    kvUpdates: [{ key: summaryKey, value: today }],
  };
}
