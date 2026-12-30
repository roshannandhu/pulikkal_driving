import { monthOf } from '@pulikkal/shared/dates';
import type { EpDash01Query, StudentCategory, User } from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import { todayBusinessDate } from '../../lib/time';
import { getBranchSettings } from '../settings/service';
import { toStudentLite } from '../students/mappers';
import { listInstructorPendingStudents } from '../students/pending.service';
import { extraClassFeeForCategory } from '../students/queries';
import {
  getBranchNowStats,
  getExpenseBreakdownForMonth,
  getInstructorClassCounts,
  listFeeIncomeByMonth,
  listInstructorDashboardStudents,
  listTransactionsByMonth,
  listUpcomingTestsForDashboard,
  listVisibleRecentActivity,
} from './queries';

function previousMonth(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export async function getBranchDashboard(db: BranchDb, d1: D1Database, query: EpDash01Query) {
  const today = todayBusinessDate();
  const targetMonth = query.month ?? monthOf(today);

  const trendMonths: string[] = [];
  let cursor = targetMonth;
  for (let i = 0; i < 6; i += 1) {
    trendMonths.unshift(cursor);
    cursor = previousMonth(cursor);
  }
  const prevMonth = previousMonth(targetMonth);
  const allMonths = Array.from(new Set([prevMonth, ...trendMonths]));

  const [feeByMonth, txnByMonth, nowStats, tests, activity, expenseBreakdown] = await Promise.all([
    listFeeIncomeByMonth(d1, allMonths),
    listTransactionsByMonth(d1, allMonths),
    getBranchNowStats(d1, targetMonth),
    listUpcomingTestsForDashboard(d1, today),
    listVisibleRecentActivity(db),
    getExpenseBreakdownForMonth(d1, targetMonth),
  ]);

  const feeIncome = feeByMonth.get(targetMonth) ?? 0;
  const otherIncome = txnByMonth.get(targetMonth)?.income ?? 0;
  const expenses = txnByMonth.get(targetMonth)?.expense ?? 0;
  const prevFeeIncome = feeByMonth.get(prevMonth) ?? 0;
  const prevOtherIncome = txnByMonth.get(prevMonth)?.income ?? 0;
  const prevExpenses = txnByMonth.get(prevMonth)?.expense ?? 0;

  const trend = trendMonths.map((m) => ({
    month: m,
    fee_income_paise: feeByMonth.get(m) ?? 0,
    expenses_paise: txnByMonth.get(m)?.expense ?? 0,
  }));

  return {
    month: {
      fee_income_paise: feeIncome,
      other_income_paise: otherIncome,
      expenses_paise: expenses,
      net_paise: feeIncome + otherIncome - expenses,
      previous: {
        fee_income_paise: prevFeeIncome,
        other_income_paise: prevOtherIncome,
        expenses_paise: prevExpenses,
        net_paise: prevFeeIncome + prevOtherIncome - prevExpenses,
      },
    },
    now: nowStats,
    tests,
    activity,
    trend,
    expense_breakdown: expenseBreakdown,
  };
}

export async function getInstructorDashboard(db: BranchDb, d1: D1Database, actor: User) {
  if (actor.staff_id === null) {
    return {
      students: 0,
      marked_today: 0,
      marked_this_month: 0,
      almost_done: 0,
      items: [],
      pending: [],
    };
  }

  const today = todayBusinessDate();
  const thisMonth = monthOf(today);

  // BR-DSH-04 (D-136): every current student of the branch, the classes this instructor marked, and the
  // students this instructor added that wait for approval.
  const [rows, settings, counts, pending] = await Promise.all([
    listInstructorDashboardStudents(db),
    getBranchSettings(db),
    getInstructorClassCounts(d1, actor.staff_id, today, thisMonth),
    listInstructorPendingStudents(d1, actor.staff_id),
  ]);

  const items = rows.map((row) =>
    toStudentLite(
      row,
      extraClassFeeForCategory(
        settings.licence_classes,
        row.licence_class,
        row.category as StudentCategory,
      ),
    ),
  );

  const almostDone = items.filter(
    (s) => s.classes?.class_status === 'almost' || s.classes?.class_status === 'completed',
  ).length;

  return {
    students: items.length,
    marked_today: counts.marked_today,
    marked_this_month: counts.marked_this_month,
    almost_done: almostDone,
    items,
    pending,
  };
}
