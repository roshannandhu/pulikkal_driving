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

/** "14 Dec, 10:32 am" in IST, for the time a link was sent (docs/09 SCR-GROUP-DETAIL). */
export function formatInstant(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDate(iso.slice(0, 10));
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

/** The soft rule of EP-GRP-05 (BR-GRP-05, D-129): a student of the other gender is kept and marked. */
export function genderMismatchText(name?: string): string {
  const who = name ? `${name} does not` : 'Some of these students do not';
  return `${who} match this group (Boys or Girls). They will be added and shown as "Wrong group". Add anyway?`;
}

/** Why "Bring in" left a member out (docs/09 SCR-GROUP-DETAIL, BR-GRP-16). */
export const BRING_IN_SKIP_TEXT: Record<'needs_staff' | 'already_today', string> = {
  needs_staff: 'Cannot be messaged: not on WhatsApp, marked Do not message, or archived. Add them by hand.',
  already_today: 'Already sent the link today',
};

/** "Anu, Binu: Already sent the link today. Cinu: Cannot be messaged: …" for the toast that stays. */
export function bringInSkippedText(
  skipped: { student: { name: string }; reason: 'needs_staff' | 'already_today' }[],
): string {
  const byReason = new Map<string, string[]>();
  for (const item of skipped) {
    const text = BRING_IN_SKIP_TEXT[item.reason];
    byReason.set(text, [...(byReason.get(text) ?? []), item.student.name]);
  }
  return [...byReason.entries()]
    .map(([text, names]) => `${names.join(', ')}: ${text}${text.endsWith('.') ? '' : '.'}`)
    .join(' ');
}
