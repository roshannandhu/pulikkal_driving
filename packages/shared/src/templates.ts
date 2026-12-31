import { formatDateForMessage, formatTimeForMessage } from './dates';
import { formatINR } from './money';
import type { TemplateKind } from './template-defaults';

/**
 * WhatsApp template variables and renderer (docs/06 §5, BR-WA-21 to BR-WA-23).
 * Does not modify template-defaults.ts.
 */

const COMMON_VARIABLES = [
  'student_name',
  'student_code',
  'branch_name',
  'branch_phone',
] as const;

const SAFETY_CLASS_VARIABLES = [
  'branch_name',
  'branch_phone',
  'class_name',
  'class_date',
  'class_time',
  'class_place',
] as const;

const TEMPLATE_VARIABLES: Record<TemplateKind, readonly string[]> = {
  welcome: [...COMMON_VARIABLES, 'total_fee', 'total_paid', 'balance', 'mock_test_link'],
  payment_received: [
    ...COMMON_VARIABLES,
    'total_fee',
    'total_paid',
    'balance',
    'amount',
    'receipt_no',
    'paid_on',
    'method',
  ],
  payment_cancelled: [
    ...COMMON_VARIABLES,
    'total_fee',
    'total_paid',
    'balance',
    'amount',
    'receipt_no',
    'paid_on',
    'method',
  ],
  refund_issued: [
    ...COMMON_VARIABLES,
    'total_fee',
    'total_paid',
    'balance',
    'amount',
    'receipt_no',
    'paid_on',
    'method',
  ],
  fee_reminder: [...COMMON_VARIABLES, 'total_fee', 'total_paid', 'balance', 'test_date'],
  learners_test_reminder: [...COMMON_VARIABLES, 'learners_test_date'],
  driving_test_reminder: [...COMMON_VARIABLES, 'test_date'],
  group_invite: [...COMMON_VARIABLES, 'group_name', 'group_link'],
  // D-143: the three Road Safety messages are posted in a group, so they have no student.
  safety_class_reminder: [...SAFETY_CLASS_VARIABLES],
  safety_class_changed: [...SAFETY_CLASS_VARIABLES],
  safety_class_cancelled: [...SAFETY_CLASS_VARIABLES],
  extra_classes: [
    ...COMMON_VARIABLES,
    'total_fee',
    'total_paid',
    'balance',
    'extra_classes',
    'extra_fee',
    'total_classes',
  ],
};

export const ANNOUNCEMENT_VARIABLES = ['student_name', 'branch_name', 'branch_phone'] as const;

/**
 * D-137, BR-WA-34: the money messages are handed to the gateway at any hour; every other message (and every
 * group add or check) waits for the sender's sending hours, `send_from_min` to `send_to_min` IST.
 */
export const ANY_HOUR_TEMPLATE_KINDS = ['payment_received', 'payment_cancelled', 'refund_issued'] as const;

export function isAnyHourTemplateKind(kind: string): boolean {
  return (ANY_HOUR_TEMPLATE_KINDS as readonly string[]).includes(kind);
}

/** Minutes after midnight IST of a moment. */
export function istMinuteOfDay(at: Date): number {
  const ist = new Date(at.getTime() + 330 * 60_000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

export function isWithinSendingHours(hours: { send_from_min: number; send_to_min: number }, at: Date): boolean {
  const minute = istMinuteOfDay(at);
  return minute >= hours.send_from_min && minute < hours.send_to_min;
}

const VARIABLE_TOKEN_RE = /\{([a-zA-Z0-9_]+)\}/g;

const METHOD_FOR_MESSAGE: Record<'cash' | 'upi' | 'bank' | 'other', string> = {
  cash: 'പണം',
  upi: 'UPI',
  bank: 'ബാങ്ക്',
  other: 'മറ്റുള്ളവ',
};

/**
 * List of variable names permitted in a template kind (docs/06 §5.2).
 */
export function variablesFor(kind: TemplateKind): string[] {
  return [...TEMPLATE_VARIABLES[kind]];
}

/**
 * Returns unique variable names used in `body` that are not allowed for `kind` (BR-WA-21).
 */
export function findUnknownVariables(kind: TemplateKind, body: string): string[] {
  const allowed = new Set(TEMPLATE_VARIABLES[kind]);
  const unknown = new Set<string>();
  for (const match of body.matchAll(VARIABLE_TOKEN_RE)) {
    const name = match[1];
    if (!allowed.has(name)) {
      unknown.add(name);
    }
  }
  return Array.from(unknown);
}

/**
 * Format a payment method for Malayalam WhatsApp messages (BR-WA-23).
 */
export function formatMethodForMessage(method: 'cash' | 'upi' | 'bank' | 'other'): string {
  return METHOD_FOR_MESSAGE[method];
}

/**
 * Format integer paise for WhatsApp messages (BR-WA-23): "₹5,000" or "₹5,000.50".
 */
export function formatMoneyForMessage(paise: number): string {
  return formatINR(paise);
}

export interface TemplateValueInput {
  student_name?: string | null;
  student_code?: string | null;
  branch_name?: string | null;
  branch_phone?: string | null;
  total_fee_paise?: number | null;
  total_paid_paise?: number | null;
  balance_paise?: number | null;
  amount_paise?: number | null;
  receipt_no?: string | null;
  paid_on?: string | null;
  method?: 'cash' | 'upi' | 'bank' | 'other' | null;
  mock_test_link?: string | null;
  test_date?: string | null;
  learners_test_date?: string | null;
  group_name?: string | null;
  group_link?: string | null;
  class_name?: string | null;
  class_date?: string | null;
  class_time?: string | null;
  class_place?: string | null;
  extra_classes?: number | string | null;
  extra_fee_paise?: number | null;
  total_classes?: number | string | null;
}

/**
 * Convert typed domain values into formatted string variables for `renderTemplate` (BR-WA-23).
 */
export function formatTemplateValues(input: TemplateValueInput): Record<string, string> {
  return {
    student_name: input.student_name ?? '',
    student_code: input.student_code ?? '',
    branch_name: input.branch_name ?? '',
    branch_phone: input.branch_phone ?? '',
    total_fee: input.total_fee_paise != null ? formatMoneyForMessage(input.total_fee_paise) : '',
    total_paid: input.total_paid_paise != null ? formatMoneyForMessage(input.total_paid_paise) : '',
    balance: input.balance_paise != null ? formatMoneyForMessage(input.balance_paise) : '',
    amount: input.amount_paise != null ? formatMoneyForMessage(input.amount_paise) : '',
    receipt_no: input.receipt_no ?? '',
    paid_on: input.paid_on ? formatDateForMessage(input.paid_on) : '',
    method: input.method ? formatMethodForMessage(input.method) : '',
    mock_test_link: input.mock_test_link ?? '',
    test_date: input.test_date ? formatDateForMessage(input.test_date) : '',
    learners_test_date: input.learners_test_date
      ? formatDateForMessage(input.learners_test_date)
      : '',
    group_name: input.group_name ?? '',
    group_link: input.group_link ?? '',
    class_name: input.class_name ?? '',
    class_date: input.class_date ? formatDateForMessage(input.class_date) : '',
    class_time: input.class_time ? formatTimeForMessage(input.class_time) : '',
    class_place: input.class_place ?? '',
    extra_classes: input.extra_classes != null ? String(input.extra_classes) : '',
    extra_fee:
      input.extra_fee_paise != null && input.extra_fee_paise > 0
        ? formatMoneyForMessage(input.extra_fee_paise)
        : '',
    total_classes: input.total_classes != null ? String(input.total_classes) : '',
  };
}

/**
 * Render a WhatsApp template body (BR-WA-22):
 * - Replaces each `{name}` with its formatted string value (empty when missing/null).
 * - Drops any line that contained at least one `{name}` where all variables on that line resolved empty.
 * - Collapses runs of blank lines to a single blank line and trims.
 * - WhatsApp formatting (`*bold*`, `_italic_`) passes through unchanged.
 */
export function renderTemplate(
  body: string,
  values: Record<string, string | null | undefined>,
): string {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const kept: string[] = [];

  for (const line of lines) {
    let varCount = 0;
    let nonEmptyVarCount = 0;
    const replaced = line.replace(VARIABLE_TOKEN_RE, (_full, name: string) => {
      varCount += 1;
      const raw = values[name];
      const str = raw == null ? '' : String(raw);
      if (str.trim().length > 0) {
        nonEmptyVarCount += 1;
      }
      return str;
    });

    if (varCount > 0 && nonEmptyVarCount === 0) {
      continue;
    }
    kept.push(replaced);
  }

  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
