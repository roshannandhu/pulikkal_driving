// Pure YYYY-MM month helpers for Android month steppers (no date library).
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function shiftMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const total = y * 12 + (m - 1) + delta;
  const nextY = Math.floor(total / 12);
  const nextM = ((total % 12) + 12) % 12;
  return `${nextY}-${String(nextM + 1).padStart(2, '0')}`;
}

export function monthDateRange(ym: string): { from: string; to: string } {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${ym}-01`,
    to: `${ym}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  const short = SHORT_MONTHS[m - 1] ?? mStr;
  return `${short} ${yStr}`;
}

export function formatMinutesAsClock(minutesAfterMidnight: number): string {
  const clamped = Math.max(0, Math.min(1440, minutesAfterMidnight));
  const h24 = Math.floor(clamped / 60) % 24;
  const min = clamped % 60;
  const suffix = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return min === 0 ? `${h12} ${suffix}` : `${h12}:${String(min).padStart(2, '0')} ${suffix}`;
}
