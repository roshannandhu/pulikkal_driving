import { addDays, formatDate, type Reminder } from '@pulikkal/shared';

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatWeekdayDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return formatDate(isoDate);
  const weekday = d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  return `${weekday} ${formatDate(isoDate)}`;
}

/**
 * How long until a reminder is sent, for the "Due in …" line of docs/09 (SCR-SAFETY-DETAIL).
 * Under 48 hours it is counted in hours ("Due in 3 h"), otherwise in days. The document does not
 * give the unit for longer times: this is the builder's choice, to be confirmed by the architect.
 */
export function formatDueIn(sendMs: number, nowMs: number): string {
  const hours = Math.max(1, Math.ceil((sendMs - nowMs) / 3_600_000));
  if (hours < 48) return `Due in ${hours} h`;
  return `Due in ${Math.ceil(hours / 24)} days`;
}

export function describeReminderSchedule(
  classDate: string,
  startTime: string,
  reminder: Reminder,
  nowMs: number = Date.now(),
): { ignored: boolean; text: string; dateLabel: string | null; dueIn: string | null } {
  if (!classDate || !startTime) {
    return { ignored: false, text: 'Enter class date and time.', dateLabel: null, dueIn: null };
  }
  const sendDate = addDays(classDate, -reminder.days_before);
  const sendMs = Date.parse(`${sendDate}T${reminder.time}:00+05:30`);
  const classMs = Date.parse(`${classDate}T${startTime}:00+05:30`);
  if (!Number.isFinite(sendMs) || !Number.isFinite(classMs)) {
    return { ignored: false, text: 'Enter a valid time.', dateLabel: null, dueIn: null };
  }
  if (sendMs >= classMs) {
    return {
      ignored: true,
      text: 'Ignored: this is after the class starts',
      dateLabel: null,
      dueIn: null,
    };
  }
  const d = new Date(sendMs);
  const datePart = d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
  return {
    ignored: false,
    text: `${datePart}, ${formatTime12h(reminder.time)}`,
    dateLabel: datePart,
    dueIn: sendMs > nowMs ? formatDueIn(sendMs, nowMs) : null,
  };
}
