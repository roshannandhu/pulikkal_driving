import type { MessageResult, Method, VoidPaymentMessage } from '@pulikkal/shared';

export const PAYMENT_METHOD_LABELS: Record<Method, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  other: 'Other',
};

export const PAYMENT_METHOD_OPTIONS: { value: Method; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

export const PAYMENT_SAVED_MESSAGE_TEXT: Record<MessageResult, string> = {
  queued: 'The student will get a WhatsApp message.',
  off: 'Payment messages are switched off.',
  no_sender: 'No WhatsApp number is linked to this branch.',
  blocked: 'This student is marked Do not message.',
  invalid_number: "This student's number is not on WhatsApp.",
};

export const PAYMENT_CANCEL_TOAST_TEXT: Record<VoidPaymentMessage, string> = {
  queued: 'Cancelled. The student has been told.',
  original_cancelled: 'Cancelled. Its message had not gone out yet, so nothing was sent.',
  none: 'Cancelled.',
  off: 'Cancelled. No WhatsApp message was sent.',
  no_sender: 'Cancelled. No WhatsApp message was sent.',
  blocked: 'Cancelled. No WhatsApp message was sent.',
  invalid_number: 'Cancelled. No WhatsApp message was sent.',
};

export const PAYMENT_RULE_MESSAGES: Record<string, string> = {
  BACKDATE_NOTE_REQUIRED: 'Add a note explaining why the date is more than 3 days back.',
  STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
  REFUND_EXCEEDS_PAID: 'The refund is more than the amount paid.',
  ALREADY_VOIDED: 'This entry is already cancelled.',
  VOID_WOULD_GO_NEGATIVE:
    'This payment cannot be cancelled because a refund was made after it. Cancel the refund first.',
  VOID_WOULD_EXCEED_FEE:
    'This refund cannot be cancelled because the amount paid would become more than the fee.',
};
