import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatDate,
  formatDateForMessage,
  formatTimeForMessage,
  isValidCalendarDate,
  monthOf,
  parseLooseDate,
  todayIST,
} from './dates';

describe('IST date helpers', () => {
  it('T-DSH-08 computes todayIST from UTC + 330 minutes', () => {
    // 2026-12-20T18:29:59Z = 2026-12-20 23:59:59 IST
    expect(todayIST(new Date('2026-12-20T18:29:59Z'))).toBe('2026-12-20');
    // 2026-12-20T18:30:00Z = 2026-12-21 00:00:00 IST
    expect(todayIST(new Date('2026-12-20T18:30:00Z'))).toBe('2026-12-21');
    // Exact T-DSH-08 timestamps
    expect(todayIST(new Date('2026-12-20T19:00:00Z'))).toBe('2026-12-21');
    const janDate = todayIST(new Date('2026-12-31T19:00:00Z'));
    expect(janDate).toBe('2027-01-01');
    expect(monthOf(janDate)).toBe('2027-01');
  });

  it('T-WA-18 formats dates and times for WhatsApp messages', () => {
    expect(formatDateForMessage('2026-12-20')).toBe('20-12-2026');
    expect(formatTimeForMessage('09:00')).toBe('9:00 AM');
    expect(formatTimeForMessage('00:05')).toBe('12:05 AM');
    expect(formatTimeForMessage('12:30')).toBe('12:30 PM');
    expect(formatTimeForMessage('18:00')).toBe('6:00 PM');
  });

  it('formats dates for screens and handles timestamps in IST', () => {
    expect(formatDate('2026-12-20')).toBe('20 Dec 2026');
    expect(formatDate('2026-12-20T19:00:00Z')).toBe('21 Dec 2026');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('')).toBe('—');
  });

  it('validates calendar dates and adds days across month and leap-year boundaries', () => {
    expect(isValidCalendarDate('2026-02-28')).toBe(true);
    expect(isValidCalendarDate('2026-02-29')).toBe(false);
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2028-02-29')).toBe(true);

    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(monthOf('2026-12-20')).toBe('2026-12');
  });

  it('parses loose import dates and rejects invalid ones', () => {
    expect(parseLooseDate('14/12/2026')).toBe('2026-12-14');
    expect(parseLooseDate('14-12-2026')).toBe('2026-12-14');
    expect(parseLooseDate('5/1/2027')).toBe('2027-01-05');
    expect(parseLooseDate('2026-12-14')).toBe('2026-12-14');
    expect(parseLooseDate('2026/12/14')).toBe('2026-12-14');
    expect(parseLooseDate('30/02/2026')).toBeNull();
    expect(parseLooseDate('not-a-date')).toBeNull();
    expect(parseLooseDate('')).toBeNull();
  });
});
