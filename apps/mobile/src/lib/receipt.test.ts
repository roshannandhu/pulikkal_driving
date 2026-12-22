import type { ReceiptResponse } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { buildReceiptHtml, escapeHtml, voidMessageToast } from './receipt';

function sampleReceipt(overrides?: Partial<ReceiptResponse['payment']>): ReceiptResponse {
  return {
    branch: {
      name: 'Pulikkal Motor Driving School',
      address: 'Main Road, Pulikkal',
      phone: '+91 98470 00001',
    },
    student: {
      code: 'PLK-00002',
      name: 'Rahul Nair',
      category: 'learning',
      licence_class: 'LMV',
      whatsapp: '9847011112',
    },
    money: {
      total_fee_paise: 1000000,
      paid_paise: 700000,
      balance_paise: 300000,
      payment_status: 'partial',
    },
    payment: {
      id: 12,
      kind: 'payment',
      receipt_no: 'PLK-R-000012',
      student: { id: 2, code: 'PLK-00002', name: 'Rahul Nair', whatsapp: '9847011112' },
      amount_paise: 200000,
      method: 'upi',
      reference: 'UPI-8899',
      note: null,
      paid_on: '2026-12-21',
      opening: false,
      created_at: '2026-12-21T10:00:00Z',
      created_by_name: 'Priya',
      voided_at: null,
      voided_by_name: null,
      void_reason: null,
      collected_by: null,
      handed_over_on: null,
      ...overrides,
    },
  };
}

describe('receipt HTML (docs/10 MOB-RECEIPT, D-079)', () => {
  it('renders an active payment receipt with branch, student, amounts and recorder', () => {
    const html = buildReceiptHtml(sampleReceipt());
    expect(html).toContain('Pulikkal Motor Driving School');
    expect(html).toContain('RECEIPT');
    expect(html).toContain('PLK-R-000012');
    expect(html).toContain('21 Dec 2026');
    expect(html).toContain('Rahul Nair');
    expect(html).toContain('PLK-00002');
    expect(html).toContain('₹2,000');
    expect(html).toContain('UPI · UPI-8899');
    expect(html).toContain('₹10,000');
    expect(html).toContain('₹7,000');
    expect(html).toContain('₹3,000');
    expect(html).toContain('Recorded by Priya');
    expect(html).not.toContain('CANCELLED');
  });

  it('renders a refund receipt with REFUND RECEIPT title and minus amount', () => {
    const html = buildReceiptHtml(sampleReceipt({ kind: 'refund' }));
    expect(html).toContain('REFUND RECEIPT');
    expect(html).toContain('−₹2,000');
  });

  it('renders a cancelled receipt with the CANCELLED band and reason', () => {
    const html = buildReceiptHtml(
      sampleReceipt({
        voided_at: '2026-12-21T12:00:00Z',
        voided_by_name: 'Priya',
        void_reason: 'Entered wrong amount',
      }),
    );
    expect(html).toContain('CANCELLED');
    expect(html).toContain('Cancelled on 21 Dec 2026 by Priya: Entered wrong amount');
    expect(html).toContain('amount-void');
  });

  it('escapes HTML characters in user-provided text (T-SEC-01)', () => {
    const receipt = sampleReceipt({ void_reason: '<script>alert(1)</script>', voided_at: '2026-12-21T12:00:00Z' });
    receipt.student.name = '<b>Test & "User"</b>';
    const html = buildReceiptHtml(receipt);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Test');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;Test &amp; &quot;User&quot;&lt;/b&gt;');
    expect(escapeHtml("O'Reilly")).toBe('O&#39;Reilly');
  });

  it('names the type of the student in the words of docs/07 (D-090)', () => {
    for (const [category, words] of [
      ['learning_licence', 'Learning + Licence'],
      ['learning', 'Learning'],
      ['licence_only', 'Licence Only'],
    ] as const) {
      const base = sampleReceipt();
      const html = buildReceiptHtml({ ...base, student: { ...base.student, category } });
      expect(html).toContain(`<div class="val">${words}</div>`);
    }
  });

  it('maps void message results to the documented toast strings', () => {
    expect(voidMessageToast('queued')).toBe('Cancelled. The student has been told.');
    expect(voidMessageToast('original_cancelled')).toBe(
      'Cancelled. Its message had not gone out yet, so nothing was sent.',
    );
    expect(voidMessageToast('none')).toBe('Cancelled.');
    expect(voidMessageToast('blocked')).toBe('Cancelled. No WhatsApp message was sent.');
  });
});
