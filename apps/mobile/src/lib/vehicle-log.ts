// Pure rules and words of the vehicle log on Android (docs/10 MOB-VEHICLE-LOG, MOB-MONEY; docs/04
// BR-VEH-02 to BR-VEH-08; D-110). No React and no Expo imports, so Vitest runs it (D-079).
// The two allowed days are checked here with the shared helper: the mock API does not check them
// (docs/17 §2.3).
import {
  START_KM_MISMATCH,
  allowedLogDates,
  epVeh03RequestSchema,
  formatDate,
  formatINR,
  isAllowedLogDate,
  sumPaise,
  toPaise,
  type ConfirmItem,
  type EpVeh03Request,
  type Method,
  type TransactionLink,
  type VehicleLog,
  type VehicleLogVehicle,
} from '@pulikkal/shared';

export const MAX_EXPENSES = 10;

export const NO_VEHICLES_TEXT = 'No vehicles yet. Ask the office to add the vehicles in Settings.';
export const VEHICLE_LOG_EXISTS_TEXT =
  'This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong.';
export const CORRECT_ENTRY_TEXT = 'To correct an entry, ask the office to cancel it. Then enter it again.';
export const NO_ENTRIES_TEXT = 'No entries this month';
export const NO_LOG_ENTRIES_TEXT = 'No vehicle log entries this month';

// MOB-MONEY linked rows (BR-VEH-07, BR-JOB-06): the badge, and the line that stands in place of "Cancel entry".
export const LINK_BADGE: Record<TransactionLink['kind'], string> = {
  vehicle_log: 'Vehicle log',
  job: 'Paperwork',
};
export const LINK_CANCEL_TEXT: Record<TransactionLink['kind'], string> = {
  vehicle_log: 'Cancel it from the vehicle log',
  job: 'Cancel it from the paperwork job',
};

export const FUEL_LABEL: Record<VehicleLog['fuel'], string> = { petrol: 'Petrol', diesel: 'Diesel' };

export interface ExpenseLine {
  amount: string;
  note: string;
  method: Method;
}

export interface LogFormValues {
  logDate: string;
  vehicleNo: string | null;
  startKm: string;
  endKm: string;
  fuelOn: boolean;
  fuelAmount: string;
  litres: string;
  fuelMethod: Method;
  station: string;
  expenses: ExpenseLine[];
  note: string;
}

export interface LogErrors {
  logDate?: string;
  vehicle?: string;
  startKm?: string;
  endKm?: string;
  fuelAmount?: string;
  litres?: string;
  station?: string;
  note?: string;
  /** By the position of the expense row. */
  expenses?: Record<number, { amount?: string; note?: string }>;
}

export function emptyLogForm(today: string): LogFormValues {
  return {
    logDate: today,
    vehicleNo: null,
    startKm: '',
    endKm: '',
    fuelOn: false,
    fuelAmount: '',
    litres: '',
    fuelMethod: 'cash',
    station: '',
    expenses: [],
    note: '',
  };
}

/** The date chips: "Today" then "Yesterday" (BR-VEH-02). No other date can be chosen. */
export function logDateChips(today: string): { date: string; label: string }[] {
  const [t, y] = allowedLogDates(today);
  return [
    { date: t, label: 'Today' },
    { date: y, label: 'Yesterday' },
  ];
}

/** "45,280": Indian digit grouping, as the money helper groups rupees. */
export function formatKm(km: number): string {
  return formatINR(km * 100, { showSymbol: false });
}

/** "45,280 to 45,330 km" */
export function kmRangeText(log: Pick<VehicleLog, 'start_km' | 'end_km'>): string {
  return `${formatKm(log.start_km)} to ${formatKm(log.end_km)} km`;
}

/** "12.5 L": litres with no trailing zeros. */
export function litresText(litresMilli: number): string {
  return `${String(litresMilli / 1000)} L`;
}

/** Litres as typed (up to 3 decimals, above 0) to thousandths of a litre; null when it is not that. */
export function parseLitresMilli(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+(?:\.\d{1,3})?$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 1000);
}

function parseKm(raw: string): number | null {
  const trimmed = raw.trim();
  return /^\d{1,9}$/.test(trimmed) ? Number(trimmed) : null;
}

/** The hint under Start km. */
export function lastEntryHint(vehicle: Pick<VehicleLogVehicle, 'last_end_km' | 'last_date'> | null): string {
  if (!vehicle || vehicle.last_end_km === null) return 'No earlier entry';
  return `Last entry: ${formatKm(vehicle.last_end_km)} km${vehicle.last_date ? ` on ${formatDate(vehicle.last_date)}` : ''}`;
}

/** "Km run: 50", or null while the two readings do not give one. */
export function kmRun(startKm: string, endKm: string): number | null {
  const start = parseKm(startKm);
  const end = parseKm(endKm);
  if (start === null || end === null || end < start) return null;
  return end - start;
}

/** "Total today": the fuel bought and the other expenses typed so far. Lines that are not an amount count 0. */
export function totalTodayPaise(values: LogFormValues): number {
  const amounts = [values.fuelOn ? values.fuelAmount : '', ...values.expenses.map((e) => e.amount)];
  return sumPaise(amounts.map((text) => Math.max(0, toPaise(text.trim()) ?? 0)));
}

function amountError(text: string): string | undefined {
  const paise = toPaise(text.trim());
  if (paise === null) return 'Enter a valid amount (up to 2 decimal places).';
  if (paise <= 0) return 'Amount must be greater than ₹0.';
  return undefined;
}

export type BuiltLog = { body: EpVeh03Request } | { errors: LogErrors };

/** The body of EP-VEH-03, or the errors of the form (docs/10 MOB-VEHICLE-LOG, Validation). */
export function buildLogBody(values: LogFormValues, today: string, confirm?: string[]): BuiltLog {
  const errors: LogErrors = {};

  if (!isAllowedLogDate(values.logDate, today)) errors.logDate = 'Choose today or yesterday.';
  if (!values.vehicleNo) errors.vehicle = 'Choose a vehicle.';

  const start = parseKm(values.startKm);
  const end = parseKm(values.endKm);
  if (start === null) errors.startKm = 'Enter whole kilometres.';
  if (end === null) errors.endKm = 'Enter whole kilometres.';
  else if (start !== null && end < start) errors.endKm = 'The end km cannot be below the start km.';

  let litresMilli: number | null = null;
  if (values.fuelOn) {
    const fuelError = amountError(values.fuelAmount);
    if (fuelError) errors.fuelAmount = fuelError;
    litresMilli = parseLitresMilli(values.litres);
    if (litresMilli === null) errors.litres = 'Enter litres above 0 (up to 3 decimals).';
  }

  const expenseErrors: Record<number, { amount?: string; note?: string }> = {};
  values.expenses.forEach((line, idx) => {
    const amount = amountError(line.amount);
    const noteLength = line.note.trim().length;
    const note = noteLength < 2 || noteLength > 200 ? 'Say what it was for (2 to 200 characters).' : undefined;
    if (amount || note) expenseErrors[idx] = { amount, note };
  });
  if (Object.keys(expenseErrors).length > 0) errors.expenses = expenseErrors;

  if (Object.keys(errors).length > 0 || !values.vehicleNo || start === null || end === null) {
    return { errors };
  }

  const candidate: EpVeh03Request = {
    log_date: values.logDate,
    vehicle_no: values.vehicleNo,
    start_km: start,
    end_km: end,
    ...(values.fuelOn && litresMilli !== null
      ? {
          fuel: {
            amount_paise: toPaise(values.fuelAmount.trim()) ?? 0,
            litres_milli: litresMilli,
            method: values.fuelMethod,
            ...(values.station.trim() ? { station: values.station.trim() } : {}),
          },
        }
      : {}),
    ...(values.expenses.length > 0
      ? {
          other_expenses: values.expenses.map((line) => ({
            amount_paise: toPaise(line.amount.trim()) ?? 0,
            note: line.note.trim(),
            method: line.method,
          })),
        }
      : {}),
    ...(values.note.trim() ? { note: values.note.trim() } : {}),
    ...(confirm && confirm.length > 0 ? { confirm } : {}),
  };

  const parsed = epVeh03RequestSchema.safeParse(candidate);
  if (!parsed.success) return { errors: serverLogErrors(issueFields(parsed.error.issues)) };
  return { body: candidate };
}

function issueFields(issues: { path: (string | number)[]; message: string }[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.join('.');
    if (!(key in fields)) fields[key] = issue.message;
  }
  return fields;
}

/** Field errors of a VALIDATION answer (keys as dotted paths of the request) put on the form. */
export function serverLogErrors(fields: Record<string, string>): LogErrors {
  const errors: LogErrors = {};
  const expenses: Record<number, { amount?: string; note?: string }> = {};
  for (const [key, message] of Object.entries(fields)) {
    const expense = /^other_expenses\.(\d+)\.(amount_paise|note)/.exec(key);
    if (expense) {
      const idx = Number(expense[1]);
      expenses[idx] = { ...expenses[idx], [expense[2] === 'note' ? 'note' : 'amount']: message };
    } else if (key === 'log_date') errors.logDate = message;
    else if (key === 'vehicle_no') errors.vehicle = message;
    else if (key === 'start_km') errors.startKm = message;
    else if (key === 'end_km') errors.endKm = message;
    else if (key === 'fuel.amount_paise' || key === 'fuel') errors.fuelAmount = message;
    else if (key === 'fuel.litres_milli') errors.litres = message;
    else if (key === 'fuel.station') errors.station = message;
    else errors.note = message;
  }
  if (Object.keys(expenses).length > 0) errors.expenses = expenses;
  return errors;
}

/**
 * The words of the confirm sheet for START_KM_MISMATCH (BR-VEH-05): "The start km is not the last end km
 * of this vehicle (45,280 km on 19 Dec). Save anyway?". Any other soft rule shows the server's own message.
 */
export function confirmText(item: ConfirmItem): string {
  if (item.code !== START_KM_MISMATCH) return item.message;
  const data = (item.data ?? {}) as { last_end_km?: unknown; last_date?: unknown };
  const detail =
    typeof data.last_end_km === 'number'
      ? ` (${formatKm(data.last_end_km)} km${typeof data.last_date === 'string' ? ` on ${formatDate(data.last_date)}` : ''})`
      : '';
  return `The start km is not the last end km of this vehicle${detail}. Save anyway?`;
}

/** "Fuel ₹1,200 · 12.5 L", or null when no fuel was bought. */
export function fuelLine(log: Pick<VehicleLog, 'fuel_entry'>): string | null {
  if (!log.fuel_entry) return null;
  return `Fuel ${formatINR(log.fuel_entry.amount_paise)} · ${litresText(log.fuel_entry.litres_milli)}`;
}

/** "Other expenses ₹350", or null when there are none. */
export function otherLine(log: Pick<VehicleLog, 'other_expenses'>): string | null {
  if (log.other_expenses.length === 0) return null;
  return `Other expenses ${formatINR(sumPaise(log.other_expenses.map((e) => e.amount_paise)))}`;
}
