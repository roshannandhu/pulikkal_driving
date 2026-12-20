/**
 * Pure IST date helpers (BR-GEN-01, BR-WA-23).
 * Never depends on the machine time zone or any date library.
 * IST is always UTC + 330 minutes.
 */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HHMM_RE = /^(\d{2}):(\d{2})$/;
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

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcDateParts(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Current business date (YYYY-MM-DD) in Indian Standard Time (UTC + 330 minutes).
 */
export function todayIST(now: Date | number = Date.now()): string {
  const ms = now instanceof Date ? now.getTime() : now;
  const shifted = new Date(ms + IST_OFFSET_MS);
  return formatUtcDateParts(shifted);
}

/**
 * Check whether a YYYY-MM-DD string represents a real calendar date.
 */
export function isValidCalendarDate(iso: string): boolean {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Add (or subtract) whole calendar days to a YYYY-MM-DD business date.
 */
export function addDays(isoDate: string, days: number): string {
  if (!isValidCalendarDate(isoDate)) {
    throw new RangeError(`Invalid calendar date: ${isoDate}`);
  }
  if (!Number.isInteger(days)) {
    throw new RangeError(`Days must be an integer, received: ${String(days)}`);
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return formatUtcDateParts(shifted);
}

/**
 * Extract YYYY-MM from a valid YYYY-MM-DD date.
 */
export function monthOf(isoDate: string): string {
  if (!isValidCalendarDate(isoDate)) {
    throw new RangeError(`Invalid calendar date: ${isoDate}`);
  }
  return isoDate.slice(0, 7);
}

/**
 * Format a date string for screens ("20 Dec 2026").
 * Accepts YYYY-MM-DD or UTC ISO timestamps (converted to IST business date).
 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  let datePart = iso;
  if (!ISO_DATE_RE.test(iso)) {
    if (!/(?:Z|[+-]\d{2}:\d{2})$/.test(iso)) return iso;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    datePart = todayIST(parsed);
  }
  if (!isValidCalendarDate(datePart)) return iso;
  const [y, m, d] = datePart.split('-').map(Number);
  return `${pad2(d)} ${SHORT_MONTHS[m - 1]} ${y}`;
}

/**
 * Format a business date for WhatsApp messages ("DD-MM-YYYY", BR-WA-23).
 */
export function formatDateForMessage(isoDate: string): string {
  if (!isValidCalendarDate(isoDate)) {
    throw new RangeError(`Invalid calendar date: ${isoDate}`);
  }
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}

/**
 * Format a 24-hour time ("HH:MM") for WhatsApp messages ("9:00 AM", BR-WA-23).
 */
export function formatTimeForMessage(hhmm: string): string {
  const match = HHMM_RE.exec(hhmm);
  if (!match) {
    throw new RangeError(`Invalid time (expected HH:MM): ${hhmm}`);
  }
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  if (hour24 > 23 || minute > 59) {
    throw new RangeError(`Invalid time value: ${hhmm}`);
  }
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${pad2(minute)} ${suffix}`;
}

/**
 * Parse loose import date text into YYYY-MM-DD.
 * Supports YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, DD-MM-YYYY, D/M/YYYY, D-M-YYYY.
 */
export function parseLooseDate(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const candidate = `${isoMatch[1]}-${pad2(Number(isoMatch[2]))}-${pad2(Number(isoMatch[3]))}`;
    return isValidCalendarDate(candidate) ? candidate : null;
  }

  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const candidate = `${dmyMatch[3]}-${pad2(Number(dmyMatch[2]))}-${pad2(Number(dmyMatch[1]))}`;
    return isValidCalendarDate(candidate) ? candidate : null;
  }

  return null;
}
