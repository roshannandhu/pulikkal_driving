import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { installMockApi } from '../install';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// T-MOCK-13 (D-138, docs/17 §2.3 rule 18): EP-PAY-16 keeps the browser's receipt PDF of a payment.
const STAFF = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
const ARUN = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };

beforeEach(() => {
  setStoreClock(() => new Date('2026-12-20T04:30:00Z'));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

const upload = (id: number, headers: Record<string, string>, blob: Blob) => {
  const fd = new FormData();
  fd.append('file', blob, 'Receipt.pdf');
  return globalThis.fetch(`/api/payments/${id}/receipt-pdf`, { method: 'POST', headers, body: fd });
};
const pdfBlob = (tag: string) => new Blob([`%PDF-1.4 ${tag}`], { type: 'application/pdf' });

describe('T-MOCK-13 EP-PAY-16 (D-138)', () => {
  it('keeps the first PDF for a payment, refuses a refund, a picture and an instructor', async () => {
    const uninstall = installMockApi();
    try {
      const b = getStore().branches.get('pulikkal')!;
      const payment = b.payments.find((p) => p.kind === 'payment' && p.voided_at === null)!;
      const refund = b.payments.find((p) => p.kind === 'refund');

      expect((await upload(payment.id, STAFF, pdfBlob('first'))).status).toBe(204);
      expect((await upload(payment.id, STAFF, pdfBlob('second'))).status).toBe(204);
      expect(await b.files.get(`receipts/payment-${payment.id}.pdf`)!.text()).toBe('%PDF-1.4 first');

      if (refund) expect((await upload(refund.id, STAFF, pdfBlob('r'))).status).toBe(409);
      expect((await upload(payment.id, STAFF, new Blob(['png'], { type: 'image/png' }))).status).toBe(422);
      expect((await upload(payment.id, ARUN, pdfBlob('x'))).status).toBe(403);
      expect((await upload(999_999, STAFF, pdfBlob('x'))).status).toBe(404);
    } finally {
      uninstall();
    }
  });
});
