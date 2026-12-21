// Pure receipt HTML builder and payment labels for MOB-PAYMENT-FORM & MOB-RECEIPT (docs/10 §6, D-079).
// Zero React Native or Expo imports so Vitest runs it directly in Node.
import {
  formatDate,
  formatINR,
  type MessageResult,
  type Method,
  type ReceiptResponse,
  type VoidPaymentResponse,
} from '@pulikkal/shared';
import { colors } from '@pulikkal/shared/tokens';

export const METHOD_LABEL: Record<Method, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  other: 'Other',
};

export const PAYMENT_MESSAGE_LINE: Record<MessageResult, string> = {
  queued: 'WhatsApp: message queued',
  off: 'WhatsApp: payment messages are switched off',
  no_sender: 'WhatsApp: no number is linked to this branch',
  blocked: 'WhatsApp: student is marked Do not message',
  invalid_number: 'WhatsApp: number is not on WhatsApp',
};

export function voidMessageToast(message: VoidPaymentResponse['message']): string {
  switch (message) {
    case 'queued':
      return 'Cancelled. The student has been told.';
    case 'original_cancelled':
      return 'Cancelled. Its message had not gone out yet, so nothing was sent.';
    case 'none':
      return 'Cancelled.';
    default:
      return 'Cancelled. No WhatsApp message was sent.';
  }
}

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildReceiptHtml(receipt: ReceiptResponse): string {
  const { payment, money, branch, student } = receipt;
  const isCancelled = payment.voided_at !== null;
  const isRefund = payment.kind === 'refund';
  const title = isRefund ? 'REFUND RECEIPT' : 'RECEIPT';
  const description = isRefund ? 'Refund' : 'Fee payment';
  const amountText = isRefund ? `−${formatINR(payment.amount_paise)}` : formatINR(payment.amount_paise);
  const categoryText = student.category === 'learning' ? 'Learning' : 'Licence Only';
  const branchSub = [branch.address, branch.phone].filter(Boolean).join(' · ');
  const methodLine = [METHOD_LABEL[payment.method], payment.reference].filter(Boolean).join(' · ');

  const cancelledBanner = isCancelled
    ? `<div class="cancelled-band">
        <div class="cancelled-title">CANCELLED</div>
        <div class="cancelled-detail">Cancelled on ${escapeHtml(formatDate((payment.voided_at ?? payment.paid_on).slice(0, 10)))} by ${escapeHtml(payment.voided_by_name ?? 'Staff')}: ${escapeHtml(payment.void_reason ?? '')}</div>
      </div>`
    : '';

  const noteLine = payment.note
    ? `<div class="muted" style="margin-top:4px;">${escapeHtml(payment.note)}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)} ${escapeHtml(payment.receipt_no)}</title>
<style>
  @page { size: A5; margin: 10mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: ${colors.text};
    background: ${colors.surface};
    font-size: 13px;
    line-height: 1.45;
  }
  .sheet {
    max-width: 520px;
    margin: 0 auto;
    border: 1px solid ${colors.border};
    border-radius: 10px;
    padding: 20px;
    background: ${colors.surface};
  }
  .header { text-align: center; padding-bottom: 12px; border-bottom: 2px dashed ${colors.borderStrong}; }
  .school { font-size: 20px; font-weight: 800; letter-spacing: 0.03em; text-transform: uppercase; color: ${colors.black}; margin: 0; }
  .sub { font-size: 12px; color: ${colors.textSecondary}; margin-top: 4px; }
  .cancelled-band {
    margin: 14px 0;
    padding: 10px 12px;
    border: 1px solid ${colors.redBorder};
    background: ${colors.redSoft};
    border-radius: 6px;
  }
  .cancelled-title { font-size: 15px; font-weight: 800; letter-spacing: 0.12em; color: ${colors.red}; }
  .cancelled-detail { font-size: 12px; color: ${colors.dangerText}; margin-top: 2px; }
  .top-row { display: flex; justify-content: space-between; align-items: flex-start; margin: 16px 0 12px; }
  .doc-title { font-size: 17px; font-weight: 800; letter-spacing: 0.05em; color: ${colors.black}; margin: 0; }
  .receipt-meta { text-align: right; }
  .receipt-no { font-weight: 700; font-variant-numeric: tabular-nums; }
  .muted { color: ${colors.textMuted}; font-size: 12px; }
  .box { background: ${colors.subtle}; border: 1px solid ${colors.border}; border-radius: 6px; padding: 12px; margin-bottom: 14px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; }
  .label { font-size: 11px; font-weight: 600; text-transform: uppercase; color: ${colors.textMuted}; }
  .val { font-weight: 600; color: ${colors.text}; margin-top: 2px; }
  .amount-box { border: 1px solid ${colors.border}; border-radius: 6px; overflow: hidden; margin-bottom: 14px; }
  .amount-row { display: flex; justify-content: space-between; align-items: flex-start; padding: 12px; border-bottom: 1px solid ${colors.border}; }
  .amount { font-size: 24px; font-weight: 800; font-variant-numeric: tabular-nums; color: ${colors.black}; white-space: nowrap; }
  .amount-void { color: ${colors.textMuted}; text-decoration: line-through; }
  .totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; background: ${colors.subtle}; padding: 10px 12px; text-align: center; }
  .tot-val { font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 2px; }
  .paid { color: ${colors.successText}; }
  .due { color: ${colors.dangerText}; }
  .footer { display: flex; justify-content: space-between; gap: 8px; border-top: 1px solid ${colors.border}; padding-top: 10px; font-size: 11px; color: ${colors.textSecondary}; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <h1 class="school">${escapeHtml(branch.name)}</h1>
      ${branchSub ? `<div class="sub">${escapeHtml(branchSub)}</div>` : ''}
    </div>

    ${cancelledBanner}

    <div class="top-row">
      <h2 class="doc-title">${escapeHtml(title)}</h2>
      <div class="receipt-meta">
        <div class="receipt-no">${escapeHtml(payment.receipt_no)}</div>
        <div class="muted">${escapeHtml(formatDate(payment.paid_on))}</div>
      </div>
    </div>

    <div class="box">
      <div class="grid">
        <div>
          <div class="label">Student</div>
          <div class="val">${escapeHtml(student.name)}</div>
        </div>
        <div>
          <div class="label">Code</div>
          <div class="val">${escapeHtml(student.code)}</div>
        </div>
        <div>
          <div class="label">Category</div>
          <div class="val">${escapeHtml(categoryText)}</div>
        </div>
        <div>
          <div class="label">Licence class</div>
          <div class="val">${escapeHtml(student.licence_class)}</div>
        </div>
      </div>
    </div>

    <div class="amount-box">
      <div class="amount-row">
        <div>
          <div class="val">${escapeHtml(description)}</div>
          <div class="muted">${escapeHtml(methodLine)}</div>
          ${noteLine}
        </div>
        <div class="amount ${isCancelled ? 'amount-void' : ''}">${escapeHtml(amountText)}</div>
      </div>
      <div class="totals">
        <div>
          <div class="label">Total fee</div>
          <div class="tot-val">${escapeHtml(formatINR(money.total_fee_paise))}</div>
        </div>
        <div>
          <div class="label">Paid so far</div>
          <div class="tot-val paid">${escapeHtml(formatINR(money.paid_paise))}</div>
        </div>
        <div>
          <div class="label">Balance</div>
          <div class="tot-val due">${escapeHtml(formatINR(money.balance_paise))}</div>
        </div>
      </div>
    </div>

    <div class="footer">
      <span>Recorded by ${escapeHtml(payment.created_by_name)}</span>
      <span>This is a computer-generated receipt.</span>
    </div>
  </div>
</body>
</html>`;
}
