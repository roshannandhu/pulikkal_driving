import {
  addDays,
  epDash01QuerySchema,
  epDash01ResponseSchema,
  epDash02ResponseSchema,
  epDash03ResponseSchema,
  monthOf,
  todayIST,
  upcomingTests,
  type Alert,
  type EpDash01Query,
  type MonthFigures,
  type NowFigures,
} from '@pulikkal/shared';
import { controls } from '../controls';
import { hasNotJoined, hydrateStudent, isCurrentStudent, toStudentLite, toStudentRow } from '../derive';
import type { BranchStore, MockStore } from '../store';
import { computeSalaryMonth } from './staff';
import type { RouteEntry } from './types';

function previousMonth(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

function sumFeeIncomeForMonth(branch: BranchStore, month: string): number {
  let total = 0;
  for (const p of branch.payments) {
    if (p.voided_at !== null || p.opening) continue;
    if (monthOf(p.paid_on) !== month) continue;
    if (p.kind === 'payment') total += p.amount_paise;
    else total -= p.amount_paise;
  }
  return total;
}

function sumClassesForMonth(branch: BranchStore, month: string): number {
  let total = 0;
  for (const e of branch.classLog) {
    if (monthOf(e.class_date) === month) total += e.delta;
  }
  return Math.max(0, total);
}

function sumTransactionsForMonth(branch: BranchStore, month: string, type: 'expense' | 'income'): number {
  let total = 0;
  for (const t of branch.transactions) {
    if (t.voided_at !== null || t.type !== type) continue;
    if (monthOf(t.txn_date) === month) total += t.amount_paise;
  }
  return total;
}

function buildExpenseBreakdown(branch: BranchStore, month: string): { category: string; amount_paise: number }[] {
  const byCategory = new Map<string, number>();
  for (const t of branch.transactions) {
    if (t.voided_at !== null || t.type !== 'expense') continue;
    if (monthOf(t.txn_date) !== month) continue;
    byCategory.set(t.category.name, (byCategory.get(t.category.name) ?? 0) + t.amount_paise);
  }
  const sorted = [...byCategory.entries()]
    .map(([category, amount_paise]) => ({ category, amount_paise }))
    .sort((a, b) => b.amount_paise - a.amount_paise);
  if (sorted.length <= 5) return sorted;
  const top5 = sorted.slice(0, 5);
  const other = sorted.slice(5).reduce((sum, item) => sum + item.amount_paise, 0);
  return other > 0 ? [...top5, { category: 'Other', amount_paise: other }] : top5;
}

export function computeBranchMonthAndNow(
  branch: BranchStore,
  month: string,
): {
  monthFigures: MonthFigures;
  nowFigures: NowFigures;
  totalActiveFees: number;
  totalActivePaid: number;
} {
  const prevMonth = previousMonth(month);

  const feeIncome = sumFeeIncomeForMonth(branch, month);
  const prevFeeIncome = sumFeeIncomeForMonth(branch, prevMonth);
  const otherIncome = sumTransactionsForMonth(branch, month, 'income');
  const prevOtherIncome = sumTransactionsForMonth(branch, prevMonth, 'income');
  const expenses = sumTransactionsForMonth(branch, month, 'expense');
  const prevExpenses = sumTransactionsForMonth(branch, prevMonth, 'expense');
  const net = feeIncome + otherIncome - expenses;
  const prevNet = prevFeeIncome + prevOtherIncome - prevExpenses;

  const hydratedActive = branch.students
    .filter((s) => s.status === 'active')
    .map((s) => hydrateStudent(branch, s));

  // BR-DSH-02: the student counts are of current students, so past students are left out (BR-STU-15).
  const hydratedCurrent = hydratedActive.filter((s) => !s.past);
  const students_learning_licence = hydratedCurrent.filter((s) => s.category === 'learning_licence').length;
  const students_learning = hydratedCurrent.filter((s) => s.category === 'learning').length;
  const students_licence_only = hydratedCurrent.filter((s) => s.category === 'licence_only').length;
  const totalActiveFees = hydratedActive.reduce((sum, s) => sum + s.money.total_fee_paise, 0);
  const totalActivePaid = hydratedActive.reduce((sum, s) => sum + s.money.paid_paise, 0);
  const outstanding_paise = hydratedActive.reduce((sum, s) => sum + s.money.balance_paise, 0);
  const collection_ratio =
    totalActiveFees > 0 ? Math.min(1, Math.max(0, totalActivePaid / totalActiveFees)) : 0;

  let salary_pending_paise = 0;
  for (const s of branch.staff) {
    if (!s.active) continue;
    const sm = computeSalaryMonth(branch, s, month);
    if (sm.pending_paise > 0) salary_pending_paise += sm.pending_paise;
  }

  return {
    monthFigures: {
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
    },
    nowFigures: {
      students_active: hydratedCurrent.length,
      students_learning_licence,
      students_learning,
      students_licence_only,
      outstanding_paise,
      collection_ratio,
      classes_this_month: sumClassesForMonth(branch, month),
      salary_pending_paise,
    },
    totalActiveFees,
    totalActivePaid,
  };
}

export function computeBranchAlerts(
  branch: BranchStore,
  store: MockStore,
  today: string,
): Alert[] {
  const alerts: Alert[] = [];
  const weekEnd = addDays(today, 7);

  const duesSoonCount = branch.students
    .filter((s) => s.status === 'active')
    .map((s) => hydrateStudent(branch, s))
    .filter(
      (s) =>
        s.money.balance_paise > 0 &&
        s.test_date !== null &&
        s.test_date >= today &&
        s.test_date <= weekEnd,
    ).length;

  if (duesSoonCount > 0) {
    alerts.push({
      code: 'TESTS_SOON_WITH_DUES',
      level: 'warning',
      count: duesSoonCount,
      message: `${duesSoonCount} ${duesSoonCount === 1 ? 'student has' : 'students have'} a test within 7 days with fees due.`,
      link: `/b/${branch.slug}/dues?test_within_days=7`,
    });
  }

  // BR-GRP-17, BR-DSH-07, D-129: members of groups that are not archived who have not joined (`to_add` or
  // `link_sent`: not added and no add queued), from the day they are placed. The link opens the group when
  // all of them are in one, otherwise the groups screen; "Bring in" is on the group page.
  const notJoined = branch.groupMembers.filter(
    (m) => hasNotJoined(m) && branch.groups.some((g) => g.id === m.group_id && !g.archived),
  );
  if (notJoined.length > 0) {
    const groupIds = new Set(notJoined.map((m) => m.group_id));
    const n = notJoined.length;
    alerts.push({
      code: 'GROUP_TO_ADD',
      level: 'info',
      count: n,
      message: `${n} ${n === 1 ? 'student has' : 'students have'} not joined their WhatsApp group.`,
      link:
        groupIds.size === 1
          ? `/b/${branch.slug}/groups/${[...groupIds][0]}`
          : `/b/${branch.slug}/groups`,
    });
  }

  // BR-GRP-03, BR-DSH-07 (D-113): current students in no group, because no batch period covers their
  // enrolment date or their gender is not recorded.
  // D-129: when some of them have no gender the message adds a second sentence, because such a student
  // cannot be put in a group until the gender is set (BR-GRP-05).
  const inGroup = new Set(branch.groupMembers.map((m) => m.student_id));
  const unplaced = branch.students.filter(
    (s) => s.status === 'active' && !inGroup.has(s.id) && !hydrateStudent(branch, s).past,
  );
  if (unplaced.length > 0) {
    const noGroup = unplaced.length;
    const noGender = unplaced.filter((s) => s.gender === null).length;
    alerts.push({
      code: 'STUDENT_NO_GROUP',
      level: 'info',
      count: noGroup,
      message:
        `${noGroup} current ${noGroup === 1 ? 'student is' : 'students are'} not in a WhatsApp group.` +
        (noGender > 0 ? ` ${noGender} ${noGender === 1 ? 'needs' : 'need'} their gender set first.` : ''),
      link: `/b/${branch.slug}/students?group_id=none`,
    });
  }

  // BR-GRP-05, BR-GRP-17, BR-DSH-07, D-129: current students in a group that is not archived whose gender
  // differs from the group's. It clears when they are moved or the gender is corrected.
  const wrongGender = branch.students.filter((s) => {
    if (s.status !== 'active' || s.gender === null || hydrateStudent(branch, s).past) return false;
    const membership = branch.groupMembers.find((m) => m.student_id === s.id);
    const group = membership ? branch.groups.find((g) => g.id === membership.group_id) : undefined;
    return group !== undefined && !group.archived && group.gender !== s.gender;
  }).length;
  if (wrongGender > 0) {
    alerts.push({
      code: 'GROUP_WRONG_GENDER',
      level: 'warning',
      count: wrongGender,
      message: `${wrongGender} ${wrongGender === 1 ? 'student is' : 'students are'} in a group of the other gender.`,
      link: `/b/${branch.slug}/groups`,
    });
  }

  // BR-FEE-19, BR-DSH-07, D-133: collections of instructors that wait for approval.
  const toApprove = branch.pendingCollections.filter((c) => c.status === 'pending').length;
  if (toApprove > 0) {
    alerts.push({
      code: 'COLLECTIONS_TO_APPROVE',
      level: 'warning',
      count: toApprove,
      message:
        toApprove === 1
          ? '1 collection is waiting for your approval.'
          : `${toApprove} collections are waiting for your approval.`,
      link: `/b/${branch.slug}/payments`,
    });
  }

  // BR-STU-23, BR-DSH-07, D-136: students added by instructors that wait for approval.
  const studentsToApprove = branch.pendingStudents.filter((p) => p.status === 'pending').length;
  if (studentsToApprove > 0) {
    alerts.push({
      code: 'STUDENTS_TO_APPROVE',
      level: 'warning',
      count: studentsToApprove,
      message:
        studentsToApprove === 1
          ? '1 student added by an instructor is waiting for your approval.'
          : `${studentsToApprove} students added by instructors are waiting for your approval.`,
      link: `/b/${branch.slug}`,
    });
  }

  // D-116: the licence steps the office acts on. Each count clears when the office acts.
  const current = branch.students.filter((s) => s.status === 'active');
  const testFailed = current.filter((s) => s.stage === 'test_failed').length;
  if (testFailed > 0) {
    alerts.push({
      code: 'TEST_FAILED',
      level: 'warning',
      count: testFailed,
      message: `${testFailed} ${testFailed === 1 ? 'student' : 'students'} failed the driving test. Set a new test date.`,
      link: `/b/${branch.slug}/students?stage=test_failed`,
    });
  }
  const testPassed = current.filter((s) => s.stage === 'test_passed').length;
  if (testPassed > 0) {
    alerts.push({
      code: 'TEST_PASSED',
      level: 'info',
      count: testPassed,
      message: `${testPassed} ${testPassed === 1 ? 'student' : 'students'} passed the driving test. Record the licence when it is issued.`,
      link: `/b/${branch.slug}/students?stage=test_passed`,
    });
  }
  const weekAgo = addDays(today, -7);
  const issued = current.filter(
    (s) => s.stage === 'licence_issued' && s.licence_issued_on != null && s.licence_issued_on > weekAgo,
  ).length;
  if (issued > 0) {
    alerts.push({
      code: 'LICENCE_ISSUED_RECENT',
      level: 'info',
      count: issued,
      message: `${issued} ${issued === 1 ? 'licence was' : 'licences were'} issued in the last 7 days. Check the balance and close the file.`,
      link: `/b/${branch.slug}/past-students`,
    });
  }

  const failedMsgs = branch.outbox.filter((o) => o.status === 'failed').length;
  if (failedMsgs > 0) {
    alerts.push({
      code: 'WA_FAILED_MESSAGES',
      level: 'danger',
      count: failedMsgs,
      message: `${failedMsgs} WhatsApp ${failedMsgs === 1 ? 'message' : 'messages'} failed to send.`,
      link: `/b/${branch.slug}/whatsapp?status=failed`,
    });
  }

  const centralBranch = store.central.branches.find((b) => b.slug === branch.slug);
  const sender = centralBranch?.wa_sender_id
    ? store.central.senders.find((s) => s.id === centralBranch.wa_sender_id)
    : undefined;
  if (!sender || sender.status !== 'connected') {
    alerts.push({
      code: 'WA_SENDER_DISCONNECTED',
      level: 'warning',
      count: null,
      message: sender
        ? `WhatsApp number "${sender.label}" is not connected.`
        : 'No WhatsApp number is linked to this branch.',
      link: `/b/${branch.slug}/whatsapp`,
    });
  }

  return alerts;
}

export const dashboardRoutes: RouteEntry[] = [
  {
    ep: 'EP-DASH-01',
    method: 'GET',
    path: '/api/dashboard',
    branchScoped: true,
    query: epDash01QuerySchema,
    response: epDash01ResponseSchema,
    run({ query, branch, now }) {
      const q = query as EpDash01Query;
      const today = todayIST(now);
      const month = q.month ?? monthOf(today);
      const prevMonth = previousMonth(month);

      const computed = computeBranchMonthAndNow(branch!, month);
      // BR-DSH-08, D-107: every active student with a test from today to today + 7, with or without a
      // balance, by date and then by name; nothing is cut.
      const lists = upcomingTests(
        branch!.students.filter((s) => s.status === 'active').map((s) => hydrateStudent(branch!, s)),
        today,
      );
      const tests = {
        learners: lists.learners.map(toStudentRow),
        driving: lists.driving.map(toStudentRow),
      };

      // Fixed 5 prior months in demo data set (docs/17 §2.5), current month always summed from store.
      const isDemo = controls.get().data === 'demo';
      const trend: { month: string; fee_income_paise: number; expenses_paise: number }[] = [];
      if (isDemo) {
        const priors = [
          { fee: 4200000, exp: 2600000 },
          { fee: 4850000, exp: 2900000 },
          { fee: 5100000, exp: 3150000 },
          { fee: 4600000, exp: 2800000 },
          { fee: 5400000, exp: 3300000 },
        ];
        const months: string[] = [];
        let cursor = prevMonth;
        for (let i = 0; i < 5; i += 1) {
          months.unshift(cursor);
          cursor = previousMonth(cursor);
        }
        months.forEach((m, idx) => {
          trend.push({
            month: m,
            fee_income_paise: priors[idx].fee,
            expenses_paise: priors[idx].exp,
          });
        });
      }
      trend.push({
        month,
        fee_income_paise: computed.monthFigures.fee_income_paise,
        expenses_paise: computed.monthFigures.expenses_paise,
      });

      return {
        month: computed.monthFigures,
        now: computed.nowFigures,
        tests,
        activity: branch!.activity.slice(0, 15).map((a) => structuredClone(a)),
        trend,
        expense_breakdown: buildExpenseBreakdown(branch!, month),
      };
    },
  },
  {
    ep: 'EP-DASH-02',
    method: 'GET',
    path: '/api/dashboard/instructor',
    branchScoped: true,
    response: epDash02ResponseSchema,
    run({ branch, user, now }) {
      const today = todayIST(now);
      const thisMonth = monthOf(today);

      // BR-DSH-04, D-136: every current student of the branch.
      const items = branch!.students
        .filter((s) => isCurrentStudent(branch!, s))
        .map((s) => hydrateStudent(branch!, s))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => toStudentLite(branch!, s));

      let marked_today = 0;
      let marked_this_month = 0;
      for (const e of branch!.classLog) {
        if (e.instructor?.id !== user?.staff_id) continue;
        if (e.class_date === today) marked_today += e.delta;
        if (monthOf(e.class_date) === thisMonth) marked_this_month += e.delta;
      }

      const almost_done = items.filter(
        (s) => s.classes?.class_status === 'almost' || s.classes?.class_status === 'completed',
      ).length;

      // D-136: the students this instructor added that wait for approval, oldest first.
      const pending = branch!.pendingStudents
        .filter((p) => p.status === 'pending' && p.instructor.id === user?.staff_id)
        .sort((a, z) => a.id - z.id)
        .map((p) => ({
          id: p.id,
          name: p.form.name,
          category: p.form.category,
          licence_class: p.form.licence_class,
          requested_at: p.requested_at,
          payment: p.form.payment
            ? { amount_paise: p.form.payment.amount_paise, method: p.form.payment.method }
            : null,
        }));

      return {
        students: items.length,
        marked_today: Math.max(0, marked_today),
        marked_this_month: Math.max(0, marked_this_month),
        almost_done,
        items,
        pending,
      };
    },
  },
  {
    ep: 'EP-DASH-03',
    method: 'GET',
    path: '/api/alerts',
    branchScoped: true,
    response: epDash03ResponseSchema,
    run({ branch, store, now }) {
      return {
        items: computeBranchAlerts(branch!, store, todayIST(now)),
      };
    },
  },
];
