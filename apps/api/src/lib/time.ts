import { todayIST } from '@pulikkal/shared/dates';

export const DEFAULT_TEST_CLOCK = '2026-12-20T04:30:00Z';

let fixedNowMs: number | null = null;

/**
 * Sets a deterministic clock for tests. Pass null to restore the system clock.
 */
export function setTestClock(value: string | Date | null): void {
  if (value === null) {
    fixedNowMs = null;
    return;
  }
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid test clock value: ${String(value)}`);
  }
  fixedNowMs = ms;
}

export function resetTestClock(): void {
  fixedNowMs = null;
}

export function now(): Date {
  return fixedNowMs === null ? new Date() : new Date(fixedNowMs);
}

export function nowISO(): string {
  return now().toISOString();
}

export function todayBusinessDate(): string {
  return todayIST(now());
}

/**
 * Signed whole calendar days from `fromIso` to `toIso` (`toIso - fromIso`).
 */
export function diffDays(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((toMs - fromMs) / 86_400_000);
}
