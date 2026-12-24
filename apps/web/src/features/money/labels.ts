import type { Method } from '@pulikkal/shared';

export type MoneyTab = 'expenses' | 'petrol' | 'income';

export const METHOD_LABELS: Record<Method, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  other: 'Other',
};

export const MONEY_TAB_ADD_LABEL: Record<MoneyTab, string> = {
  expenses: 'Add expense',
  petrol: 'Add petrol bill',
  income: 'Add income',
};

export const MONEY_TAB_EMPTY_LABEL: Record<MoneyTab, string> = {
  expenses: 'No expenses this month.',
  petrol: 'No petrol bills this month.',
  income: 'No other income this month.',
};

/** docs/09 SCR-MONEY: a linked row reached in another way (BR-VEH-07, BR-JOB-06). */
export const LINKED_ENTRY_TEXT =
  'This entry belongs to the vehicle log or to a paperwork job. Change it there.';

export function monthBounds(ym: string): { from: string; to: string } {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${ym}-01`,
    to: `${ym}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function formatLitres(litresMilli: number | null): string {
  if (litresMilli === null) return '—';
  return `${(litresMilli / 1000).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })} L`;
}
