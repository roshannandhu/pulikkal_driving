import type { OutboxStatus, WaTemplateKind } from '@pulikkal/shared';

export const WA_TEMPLATE_LABELS: Record<WaTemplateKind, string> = {
  welcome: 'Welcome',
  payment_received: 'Payment received',
  payment_cancelled: 'Payment cancelled',
  refund_issued: 'Refund',
  fee_reminder: 'Balance reminder',
  group_invite: 'Group invite',
  safety_class_reminder: 'Road Safety Class reminder',
  safety_class_changed: 'Road Safety Class changed',
  safety_class_cancelled: 'Road Safety Class cancelled',
};

export const WA_TEMPLATE_SENT_WHEN: Record<WaTemplateKind, string> = {
  welcome: 'A student is enrolled.',
  payment_received: 'A payment is recorded.',
  payment_cancelled: 'A payment is cancelled.',
  refund_issued: 'A refund is recorded.',
  fee_reminder: 'Before the test date, or by hand.',
  group_invite: 'A student is placed in a group.',
  safety_class_reminder: 'Before a Road Safety Class.',
  safety_class_changed: 'The class was moved and staff chose to notify.',
  safety_class_cancelled: 'The class was cancelled and staff chose to notify.',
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
