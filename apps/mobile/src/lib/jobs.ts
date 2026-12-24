// Pure rules and words of paperwork jobs on Android (docs/10 MOB-JOBS, MOB-JOB; docs/04 BR-JOB-02 to
// BR-JOB-08; D-108). No React and no Expo imports, so Vitest runs it (D-079).
// The mock API does not check the balance of a job or the status moves (docs/17 §2.3), so the screens
// check them here, with the shared helpers and the job's `balance_paise`, before sending.
import {
  ERRORS,
  JOB_STATUS_ORDER,
  canMoveJobStatus,
  epJob02RequestSchema,
  exceedsPaise,
  formatINR,
  isValidIndianPhone,
  jobStatusLabel,
  nextJobStatuses,
  toPaise,
  type EpJob02Request,
  type EpJob05Request,
  type Job,
  type JobStatus,
  type Method,
  type PaperworkKind,
} from '@pulikkal/shared';
import { PHONE_TEXT } from './student-form';

export const NO_JOBS_TEXT = 'No paperwork jobs yet';
export const NO_KIND_TEXT = 'Add a kind of paperwork in Settings on the web app first.';
export const WEB_EDIT_TEXT = 'Open the web app to edit this job';
export const CANCEL_JOB_TEXT = 'Its payments stay as they are. Cancel a payment only if the money is given back.';
export const REASON_TEXT = 'Give a reason of at least 5 characters.';
export const NAME_TEXT = "Enter the customer's name (2 to 80 characters).";
export const KIND_TEXT = 'Choose a kind of paperwork.';
export const FEE_TEXT = 'Enter the agreed fee, ₹0 or more.';
export const DATE_TEXT = 'The date cannot be after today.';
export const VEHICLE_TEXT = 'Use 4 to 12 letters and digits.';
export const AMOUNT_TEXT = 'Enter an amount above ₹0.';

// MOB-JOB States: the words for the rule errors of the job endpoints.
export const WRONG_STATUS_TEXT = 'This job has moved on. Pull to refresh.';
export const JOB_RULE_MESSAGES: Record<string, string> = {
  WRONG_STATUS: WRONG_STATUS_TEXT,
  ALREADY_VOIDED: 'This payment is already cancelled.',
};

export type JobStatusFilter = JobStatus | 'all';

/** MOB-JOBS status chips: All, Received, Submitted at RTO, Finished, Delivered, Cancelled. */
export const JOB_STATUS_CHIPS: { key: JobStatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  ...[...JOB_STATUS_ORDER, 'cancelled' as const].map((status) => ({
    key: status,
    label: jobStatusLabel(status),
  })),
];

export const JOB_STATUS_TONE: Record<JobStatus, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  received: 'neutral',
  submitted: 'info',
  finished: 'warning',
  delivered: 'success',
  cancelled: 'danger',
};

/** The label of a kind, or its code when the kind is no longer in the settings answer. */
export function kindLabel(kinds: readonly PaperworkKind[] | undefined, code: string): string {
  return kinds?.find((k) => k.code === code)?.label ?? code;
}

export function activeKinds(kinds: readonly PaperworkKind[] | undefined): PaperworkKind[] {
  return (kinds ?? []).filter((k) => k.active);
}

/** "Mark as submitted at RTO", "Mark as finished", "Mark as delivered". */
export function markAsLabel(status: JobStatus): string {
  return `Mark as ${jobStatusLabel(status).replace(/^[A-Z]/, (c) => c.toLowerCase())}`;
}

/**
 * What the job screen offers for a status (BR-JOB-05): the next step as one button, the later steps
 * behind "More", and "Cancel job" unless the job is delivered or already cancelled.
 */
export function jobSteps(status: JobStatus): { next: JobStatus | null; later: JobStatus[]; canCancel: boolean } {
  const moves = nextJobStatuses(status);
  const forward = moves.filter((to) => to !== 'cancelled');
  return { next: forward[0] ?? null, later: forward.slice(1), canCancel: moves.includes('cancelled') };
}

/** True when the move is allowed; the screen sends nothing otherwise and shows the WRONG_STATUS words. */
export function mayMoveJob(job: Pick<Job, 'status'>, to: JobStatus): boolean {
  return canMoveJobStatus(job.status, to);
}

/** "Take payment" is hidden when the balance is 0 or the job is cancelled. */
export function mayTakePayment(job: Pick<Job, 'status' | 'balance_paise'>): boolean {
  return job.status !== 'cancelled' && job.balance_paise > 0;
}

/** "Paid ₹500 of ₹1,000" */
export function paidOfText(job: Pick<Job, 'paid_paise' | 'agreed_fee_paise'>): string {
  return `Paid ${formatINR(job.paid_paise)} of ${formatINR(job.agreed_fee_paise)}`;
}

/** "₹500 received. Balance ₹500." */
export function paymentToast(amountPaise: number, job: Pick<Job, 'balance_paise'>): string {
  return `${formatINR(amountPaise)} received. Balance ${formatINR(job.balance_paise)}.`;
}

/** The error of a cancel reason, or undefined when it has at least 5 characters. */
export function reasonError(reason: string): string | undefined {
  return reason.trim().length < 5 ? REASON_TEXT : undefined;
}

export interface JobFormValues {
  customerName: string;
  phone: string;
  vehicleNo: string;
  kind: string | null;
  agreedFee: string;
  receivedOn: string;
  note: string;
  payAmount: string;
  payMethod: Method;
}

export type JobErrors = Partial<
  Record<'customerName' | 'phone' | 'vehicleNo' | 'kind' | 'agreedFee' | 'receivedOn' | 'note' | 'payAmount', string>
>;

export function emptyJobForm(today: string): JobFormValues {
  return {
    customerName: '',
    phone: '',
    vehicleNo: '',
    kind: null,
    agreedFee: '',
    receivedOn: today,
    note: '',
    payAmount: '',
    payMethod: 'cash',
  };
}

/** The agreed fee field as filled when a kind is chosen: the kind's standard fee in rupees. */
export function feeTextOf(kind: Pick<PaperworkKind, 'fee_paise'>): string {
  return formatINR(kind.fee_paise, { showSymbol: false }).replace(/,/g, '');
}

const SERVER_FIELDS: Record<string, keyof JobErrors> = {
  customer_name: 'customerName',
  phone: 'phone',
  vehicle_no: 'vehicleNo',
  kind: 'kind',
  agreed_fee_paise: 'agreedFee',
  received_on: 'receivedOn',
  note: 'note',
  payment: 'payAmount',
  'payment.amount_paise': 'payAmount',
};

/** Field errors of a VALIDATION answer put on the add form. */
export function serverJobErrors(fields: Record<string, string>): JobErrors {
  const errors: JobErrors = {};
  for (const [key, message] of Object.entries(fields)) {
    const field = SERVER_FIELDS[key] ?? 'note';
    if (!errors[field]) errors[field] = message;
  }
  return errors;
}

/** The body of EP-JOB-02, or the errors of the add form (docs/10 MOB-JOB, Validation). */
export function buildJobBody(
  values: JobFormValues,
  today: string,
  kinds: readonly PaperworkKind[],
): { body: EpJob02Request } | { errors: JobErrors } {
  const errors: JobErrors = {};

  const name = values.customerName.trim();
  if (name.length < 2 || name.length > 80) errors.customerName = NAME_TEXT;
  if (!isValidIndianPhone(values.phone.trim())) errors.phone = PHONE_TEXT;

  const vehicle = values.vehicleNo.replace(/\s+/g, '').toUpperCase();
  if (vehicle && !/^[A-Z0-9]{4,12}$/.test(vehicle)) errors.vehicleNo = VEHICLE_TEXT;

  if (!values.kind || !kinds.some((k) => k.active && k.code === values.kind)) errors.kind = KIND_TEXT;

  const fee = toPaise(values.agreedFee.trim());
  if (fee === null || fee < 0) errors.agreedFee = FEE_TEXT;

  if (!values.receivedOn || values.receivedOn > today) errors.receivedOn = DATE_TEXT;

  // "Payment now" is optional: an empty amount sends no payment. The balance of a new job is its fee.
  let payment: number | null = null;
  if (values.payAmount.trim() !== '') {
    payment = toPaise(values.payAmount.trim());
    if (payment === null || payment <= 0) errors.payAmount = AMOUNT_TEXT;
    else if (fee !== null && fee >= 0 && exceedsPaise(payment, fee)) {
      errors.payAmount = ERRORS.AMOUNT_EXCEEDS_BALANCE.message;
    }
  }

  if (Object.keys(errors).length > 0 || !values.kind || fee === null) return { errors };

  const candidate: EpJob02Request = {
    customer_name: name,
    phone: values.phone.trim(),
    kind: values.kind,
    ...(vehicle ? { vehicle_no: vehicle } : {}),
    agreed_fee_paise: fee,
    received_on: values.receivedOn,
    ...(values.note.trim() ? { note: values.note.trim() } : {}),
    ...(payment !== null ? { payment: { amount_paise: payment, method: values.payMethod } } : {}),
  };

  const parsed = epJob02RequestSchema.safeParse(candidate);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.');
      if (!(key in fields)) fields[key] = issue.message;
    }
    return { errors: serverJobErrors(fields) };
  }
  return { body: candidate };
}

export type PaymentErrors = Partial<Record<'amount' | 'date', string>>;

/**
 * The body of EP-JOB-05, or the errors of the "Take payment" sheet (BR-JOB-03): an amount above 0 and
 * not above the job's balance, a date not after today, and never on a cancelled job.
 */
export function buildPaymentBody(
  input: { amount: string; method: Method; date: string },
  job: Pick<Job, 'status' | 'balance_paise'>,
  today: string,
): { body: EpJob05Request } | { errors: PaymentErrors } {
  const errors: PaymentErrors = {};
  const amount = toPaise(input.amount.trim());
  if (amount === null || amount <= 0) errors.amount = AMOUNT_TEXT;
  else if (job.status === 'cancelled') errors.amount = WRONG_STATUS_TEXT;
  else if (exceedsPaise(amount, job.balance_paise)) errors.amount = ERRORS.AMOUNT_EXCEEDS_BALANCE.message;
  if (!input.date || input.date > today) errors.date = DATE_TEXT;

  if (Object.keys(errors).length > 0 || amount === null) return { errors };
  return { body: { amount_paise: amount, method: input.method, txn_date: input.date } };
}
