import { addDays, monthOf, todayIST, type ReportKind } from '@pulikkal/shared';

export interface ReportMetaItem {
  kind: ReportKind;
  title: string;
  line: string;
  hasDates: boolean;
}

/**
 * Exact report titles, lines and date-range rules (docs/09 SCR-REPORTS).
 */
export const REPORT_META: readonly ReportMetaItem[] = [
  {
    kind: 'collections',
    title: 'Collections',
    line: 'Payments and refunds in a period',
    hasDates: true,
  },
  {
    kind: 'dues',
    title: 'Dues',
    line: 'Students who still owe money',
    hasDates: false,
  },
  {
    kind: 'income-statement',
    title: 'Income and expenses',
    line: 'Fee income, other income, expenses and net by month',
    hasDates: true,
  },
  {
    kind: 'expenses',
    title: 'Expenses',
    line: 'Totals by category with every entry',
    hasDates: true,
  },
  {
    kind: 'salary',
    title: 'Salary',
    line: 'Payable, paid, pending and bonus by staff and month',
    hasDates: true,
  },
  {
    kind: 'petrol',
    title: 'Petrol',
    line: 'Litres, amount and cost per km by vehicle',
    hasDates: true,
  },
  {
    kind: 'students',
    title: 'Enrolments',
    line: 'Students enrolled in a period',
    hasDates: true,
  },
  {
    kind: 'classes',
    title: 'Classes',
    line: 'Classes marked, by instructor',
    hasDates: true,
  },
  {
    kind: 'voids',
    title: 'Cancelled entries',
    line: 'Cancelled payments, refunds and entries, with who and why',
    hasDates: true,
  },
  {
    kind: 'messages',
    title: 'WhatsApp messages',
    line: 'Counts by message type and status',
    hasDates: true,
  },
  {
    kind: 'safety-attendance',
    title: 'Road Safety attendance',
    line: 'Invited, present and absent by class',
    hasDates: true,
  },
  {
    kind: 'other-income',
    title: 'Other income',
    line: 'Income that is not student fees, paperwork payments included',
    hasDates: true,
  },
  {
    kind: 'vehicle-log',
    title: 'Vehicle log',
    line: 'The vehicle log entries of a period',
    hasDates: true,
  },
  {
    kind: 'driver-expense',
    title: 'Driver expense',
    line: 'Km, fuel and other expenses by driver and vehicle',
    hasDates: true,
  },
  {
    kind: 'paperwork',
    title: 'Paperwork',
    line: 'Jobs received in a period with agreed fee, paid and balance',
    hasDates: true,
  },
] as const;

export function getReportMeta(kind: string): ReportMetaItem | undefined {
  return REPORT_META.find((item) => item.kind === kind);
}

export type ReportRangePreset = 'today' | 'this_week' | 'this_month' | 'last_month' | 'custom';

export const REPORT_RANGE_OPTIONS: { value: ReportRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This week' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'custom', label: 'Custom' },
];

export const METHOD_FILTER_OPTIONS = [
  { value: '', label: 'All methods' },
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

export const CATEGORY_FILTER_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'learning_licence', label: 'Learning + Licence' },
  { value: 'learning', label: 'Learning' },
  { value: 'licence_only', label: 'Licence Only' },
];

/**
 * Computes IST date bounds for a preset report range (docs/09 SCR-REPORTS).
 * - today: today to today
 * - this_week: Monday of current IST week to today
 * - this_month: 1st of current month to today
 * - last_month: 1st to last day of previous month
 */
export function computeRangeDates(
  preset: Exclude<ReportRangePreset, 'custom'>,
  today = todayIST(),
): { from: string; to: string } {
  if (preset === 'today') {
    return { from: today, to: today };
  }
  if (preset === 'this_week') {
    const [y, m, d] = today.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const daysSinceMonday = (dow + 6) % 7;
    return { from: addDays(today, -daysSinceMonday), to: today };
  }
  if (preset === 'this_month') {
    return { from: `${monthOf(today)}-01`, to: today };
  }
  const firstOfCurrentMonth = `${monthOf(today)}-01`;
  const lastOfLastMonth = addDays(firstOfCurrentMonth, -1);
  return { from: `${monthOf(lastOfLastMonth)}-01`, to: lastOfLastMonth };
}
