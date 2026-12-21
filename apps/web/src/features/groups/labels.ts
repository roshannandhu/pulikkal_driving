import { formatDate } from '@pulikkal/shared';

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
];

export function formatPeriodRange(startDate: string, endDate: string): string {
  const startYear = startDate.slice(0, 4);
  const endYear = endDate.slice(0, 4);
  if (startYear === endYear) {
    const sm = SHORT_MONTHS[Number(startDate.slice(5, 7)) - 1] ?? '';
    const sd = Number(startDate.slice(8, 10));
    return `${sd} ${sm} – ${formatDate(endDate)}`;
  }
  return `${formatDate(startDate)} – ${formatDate(endDate)}`;
}

export function previewGroupName(
  pattern: string,
  branchShortName: string,
  gender: 'male' | 'female',
  startDate: string,
): string {
  const monthIdx = startDate.length >= 7 ? Number(startDate.slice(5, 7)) - 1 : 0;
  const year = startDate.length >= 4 ? startDate.slice(0, 4) : '2026';
  const month = SHORT_MONTHS[monthIdx] ?? 'Dec';
  const genderLabel = gender === 'male' ? 'Boys' : 'Girls';
  return pattern
    .replaceAll('{branch}', branchShortName || 'Branch')
    .replaceAll('{gender}', genderLabel)
    .replaceAll('{month}', month)
    .replaceAll('{year}', year)
    .trim();
}
