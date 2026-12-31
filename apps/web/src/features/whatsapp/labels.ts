import { formatDate, type Estimate, type MessageResult, type OutboxStatus, type SkipReason, type WaTemplateKind } from '@pulikkal/shared';

export const WA_TEMPLATE_LABELS: Record<WaTemplateKind, string> = {
  welcome: 'Welcome',
  payment_received: 'Payment received',
  payment_cancelled: 'Payment cancelled',
  refund_issued: 'Refund',
  fee_reminder: 'Balance reminder',
  learners_test_reminder: 'Learner\'s test reminder',
  driving_test_reminder: 'Driving test reminder',
  group_invite: 'Group invite',
  safety_class_reminder: 'Road Safety Class reminder',
  safety_class_changed: 'Road Safety Class changed',
  safety_class_cancelled: 'Road Safety Class cancelled',
  extra_classes: 'Extra classes added',
};

export const WA_TEMPLATE_SENT_WHEN: Record<WaTemplateKind, string> = {
  welcome: 'A student is enrolled.',
  payment_received: 'A payment is recorded.',
  payment_cancelled: 'A payment is cancelled.',
  refund_issued: 'A refund is recorded.',
  fee_reminder: 'Before the test date, or by hand.',
  learners_test_reminder: 'The day before the learner\'s test.',
  driving_test_reminder: 'The day before the driving test.',
  group_invite: 'A student is placed in a group.',
  // D-143: the three Road Safety Class messages are posted in the class's groups (docs/06, 5.1).
  safety_class_reminder:
    'Posted in the class\'s WhatsApp groups: when a Road Safety Class is created or a group is linked to it, and again at each reminder time.',
  safety_class_changed:
    'Posted in the class\'s groups when the class was moved and staff chose to notify.',
  safety_class_cancelled:
    'Posted in the class\'s groups when the class was cancelled and staff chose to notify.',
  extra_classes: 'Extra classes are added.',
};

export const WA_MESSAGE_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'All types' },
  ...(Object.keys(WA_TEMPLATE_LABELS) as WaTemplateKind[]).map((k) => ({
    value: k,
    label: WA_TEMPLATE_LABELS[k],
  })),
  { value: 'announcement', label: 'Announcement' },
];

export const WA_STATUS_FILTER_CHIPS: Array<{ value: '' | OutboxStatus; label: string }> = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Waiting' },
  { value: 'leased', label: 'Sending' },
  { value: 'sent', label: 'Sent' },
  { value: 'sent_manual', label: 'Sent by hand' },
  { value: 'failed', label: 'Failed' },
  { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'skipped', label: 'Skipped' },
];

/**
 * D-138: the document block of a "Payment received" message in CMP-WaPreview, named after the receipt number
 * in the text (`{prefix}-R-000123`, docs/03 section 5), or "Receipt.pdf" when the text has none.
 */
export function receiptAttachment(body: string): { fileName: string; caption: string } {
  const receiptNo = /\b[A-Z0-9]+-R-\d{6}\b/.exec(body)?.[0];
  return { fileName: receiptNo ? `Receipt-${receiptNo}.pdf` : 'Receipt.pdf', caption: 'PDF · 1 page' };
}

export function messageTypeLabel(kind: string): string {
  if (kind === 'announcement') return 'Announcement';
  return WA_TEMPLATE_LABELS[kind as WaTemplateKind] ?? kind;
}

export function minutesToClockTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, minutes));
  const hour24 = Math.floor(clamped / 60) % 24;
  const min = clamped % 60;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(min).padStart(2, '0')} ${suffix}`;
}

export function formatEstimateDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (rem === 0) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return `${hours} h ${rem} min`;
}

export function formatEstimateFinishTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  already_today: 'Already reminded today',
  blocked: 'Do not message',
  invalid_number: 'Not on WhatsApp',
  archived: 'Archived',
  no_balance: 'No balance',
};

export function formatSkipReason(reason: string): string {
  return SKIP_REASON_LABELS[reason as SkipReason] ?? reason;
}

/**
 * Formats an API Estimate object without computing any durations client-side (docs/09 SCR-DUES).
 */
export function formatEstimateLine(estimate: Estimate): string {
  if (estimate.minutes === -1) {
    return 'Sending is paused. The messages will wait.';
  }
  const time = formatEstimateFinishTime(estimate.finishes_at);
  if (estimate.spills_to_next_day) {
    return `Finishes on ${formatDate(estimate.finishes_at)} around ${time}.`;
  }
  return `Takes about ${formatEstimateDuration(estimate.minutes)}. Finishes around ${time}.`;
}

export function formatReminderToast(name: string, result: MessageResult | 'already_today'): {
  tone: 'success' | 'info' | 'error';
  text: string;
} {
  switch (result) {
    case 'queued':
      return { tone: 'success', text: `Reminder queued for ${name}.` };
    case 'already_today':
      return { tone: 'info', text: `${name} was already reminded today.` };
    case 'blocked':
      return { tone: 'info', text: `${name} is marked Do not message.` };
    case 'invalid_number':
      return { tone: 'error', text: `${name}'s number is not on WhatsApp.` };
    case 'off':
      return { tone: 'info', text: 'Balance reminders are switched off.' };
    case 'no_sender':
      return { tone: 'error', text: 'No WhatsApp number is linked to this branch.' };
  }
}
