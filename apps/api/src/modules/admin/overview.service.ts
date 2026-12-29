import { monthOf } from '@pulikkal/shared/dates';
import type { AdminOverviewBranch, EpAdm07Query } from '@pulikkal/shared/types';
import { createCentralDb } from '../../db/client';
import type { Env } from '../../env';
import { todayBusinessDate } from '../../lib/time';
import { openBranchD1ByBinding } from '../../middleware/branch';
import { listSendersForAdmin } from '../../wa/senders';
import { computeBranchAlerts } from '../dashboard/alerts.service';
import {
  getBranchNowStats,
  listFeeIncomeByMonth,
  listTransactionsByMonth,
} from '../dashboard/queries';
import { listBranches } from './queries';

function previousMonth(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

type BranchRow = Awaited<ReturnType<typeof listBranches>>[number];

/** Everything the overview reads from one branch, asked for in one go. */
async function loadBranchFigures(env: Env, b: BranchRow, month: string, prevMonth: string) {
  const branchD1 = openBranchD1ByBinding(env, b.db_binding);
  if (!branchD1) return null;

  const [feeByMonth, txnByMonth, nowStats, alerts, activeFeeSums, voidsRow] = await Promise.all([
    listFeeIncomeByMonth(branchD1, [prevMonth, month]),
    listTransactionsByMonth(branchD1, [prevMonth, month]),
    getBranchNowStats(branchD1, month),
    computeBranchAlerts(env.DB_CENTRAL, branchD1, {
      id: b.id,
      slug: b.slug,
      name: b.name,
      wa_sender_id: b.wa_sender_id ?? null,
    }, 'super_admin'),
    branchD1
      .prepare(
        `SELECT COALESCE(SUM(total_fee_paise), 0) AS fees, COALESCE(SUM(paid_paise), 0) AS paid
           FROM students
          WHERE status = 'active'`,
      )
      .first<{ fees: number; paid: number }>(),
    branchD1
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_paise), 0) AS amt
           FROM payments
          WHERE voided_at IS NOT NULL
            AND substr(paid_on, 1, 7) = ?1`,
      )
      .bind(month)
      .first<{ cnt: number; amt: number }>(),
  ]);
  return { b, feeByMonth, txnByMonth, nowStats, alerts, activeFeeSums, voidsRow };
}

export async function getSuperAdminOverview(env: Env, query: EpAdm07Query) {
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const month = query.month ?? monthOf(todayBusinessDate());
  const prevMonth = previousMonth(month);

  // D-130: the branches are read side by side, and beside the sender list. One after the other,
  // every branch added its own wait for the database to the first screen of the Super Admin.
  const [loadedBranches, sendersRes] = await Promise.all([
    listBranches(centralDb).then((all) =>
      Promise.all(
        all.filter((b) => b.active === 1).map((b) => loadBranchFigures(env, b, month, prevMonth)),
      ),
    ),
    listSendersForAdmin(env),
  ]);

  const branches: AdminOverviewBranch[] = [];

  const combinedMonth = {
    fee_income_paise: 0,
    other_income_paise: 0,
    expenses_paise: 0,
    net_paise: 0,
    previous: {
      fee_income_paise: 0,
      other_income_paise: 0,
      expenses_paise: 0,
      net_paise: 0,
    },
  };

  const combinedNow = {
    students_active: 0,
    students_learning_licence: 0,
    students_learning: 0,
    students_licence_only: 0,
    outstanding_paise: 0,
    collection_ratio: 0,
    classes_this_month: 0,
    salary_pending_paise: 0,
  };

  let totalFeesAcrossBranches = 0;
  let totalPaidAcrossBranches = 0;
  let voidCount = 0;
  let voidAmount = 0;

  for (const loaded of loadedBranches) {
    if (!loaded) continue;
    const { b, feeByMonth, txnByMonth, nowStats, alerts, activeFeeSums, voidsRow } = loaded;

    const feeIncome = feeByMonth.get(month) ?? 0;
    const otherIncome = txnByMonth.get(month)?.income ?? 0;
    const expenses = txnByMonth.get(month)?.expense ?? 0;
    const net = feeIncome + otherIncome - expenses;

    const prevFeeIncome = feeByMonth.get(prevMonth) ?? 0;
    const prevOtherIncome = txnByMonth.get(prevMonth)?.income ?? 0;
    const prevExpenses = txnByMonth.get(prevMonth)?.expense ?? 0;
    const prevNet = prevFeeIncome + prevOtherIncome - prevExpenses;

    const monthFigures = {
      fee_income_paise: feeIncome,
      other_income_paise: otherIncome,
      expenses_paise: expenses,
      net_paise: net,
      previous: {
        fee_income_paise: prevFeeIncome,
        other_income_paise: prevOtherIncome,
        expenses_paise: prevExpenses,
        net_paise: prevNet,
      },
    };

    branches.push({
      branch: {
        id: b.id,
        slug: b.slug,
        name: b.name,
        code_prefix: b.code_prefix,
      },
      month: monthFigures,
      now: nowStats,
      alerts,
    });

    combinedMonth.fee_income_paise += feeIncome;
    combinedMonth.other_income_paise += otherIncome;
    combinedMonth.expenses_paise += expenses;
    combinedMonth.net_paise += net;
    combinedMonth.previous.fee_income_paise += prevFeeIncome;
    combinedMonth.previous.other_income_paise += prevOtherIncome;
    combinedMonth.previous.expenses_paise += prevExpenses;
    combinedMonth.previous.net_paise += prevNet;

    combinedNow.students_active += nowStats.students_active;
    combinedNow.students_learning_licence += nowStats.students_learning_licence;
    combinedNow.students_learning += nowStats.students_learning;
    combinedNow.students_licence_only += nowStats.students_licence_only;
    combinedNow.outstanding_paise += nowStats.outstanding_paise;
    combinedNow.classes_this_month += nowStats.classes_this_month;
    combinedNow.salary_pending_paise += nowStats.salary_pending_paise;

    totalFeesAcrossBranches += Number(activeFeeSums?.fees ?? 0);
    totalPaidAcrossBranches += Number(activeFeeSums?.paid ?? 0);
    voidCount += Number(voidsRow?.cnt ?? 0);
    voidAmount += Number(voidsRow?.amt ?? 0);
  }

  combinedNow.collection_ratio =
    totalFeesAcrossBranches > 0
      ? Math.min(1, Math.max(0, totalPaidAcrossBranches / totalFeesAcrossBranches))
      : 0;

  return {
    month,
    branches,
    combined: {
      month: combinedMonth,
      now: combinedNow,
    },
    senders: sendersRes.items,
    voids: {
      count: voidCount,
      amount_paise: voidAmount,
    },
  };
}
