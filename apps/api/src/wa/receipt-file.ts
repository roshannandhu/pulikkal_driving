import { AppError } from '../lib/errors';
import { putBranchFile } from '../lib/r2';
import { now } from '../lib/time';

/**
 * D-138, BR-WA-65: the receipt PDF the browser made (the picture of "Download PDF", D-125), uploaded with
 * EP-PAY-16 and attached to the payment's WhatsApp message by EP-GW-05. Kept in the branch's file bucket,
 * nothing in D1. When no upload comes, EP-GW-05 draws the D-134 PDF (receipt-pdf.ts) instead.
 */
export const RECEIPT_PDF_MAX_BYTES = 2 * 1024 * 1024;

export function receiptFileKey(paymentUid: string): string {
  return `receipts/${paymentUid}.pdf`;
}

/** How long EP-GW-05 waits for an upload still on its way (docs/05 EP-GW-05). Tests shorten it. */
export const receiptUploadWait = { youngPaymentMs: 20_000, maxWaitMs: 10_000, stepMs: 1_000 };

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** EP-PAY-16: keeps the first PDF uploaded for a payment of this branch that is not cancelled. */
export async function storeReceiptPdf(
  d1: D1Database,
  bucket: R2Bucket,
  paymentId: number,
  formData: FormData,
): Promise<void> {
  const payment = await d1
    .prepare('SELECT uid, kind, voided_at FROM payments WHERE id = ?1')
    .bind(paymentId)
    .first<{ uid: string; kind: string; voided_at: string | null }>();
  if (!payment) throw new AppError('NOT_FOUND', { entity: 'payments' });
  if (payment.kind !== 'payment' || payment.voided_at !== null) throw new AppError('WRONG_STATUS');

  const file = formData.get('file');
  if (!file || typeof file === 'string') {
    throw new AppError('VALIDATION', { fields: { file: 'Please attach a file.' } });
  }
  if (file.size > RECEIPT_PDF_MAX_BYTES) {
    throw new AppError('FILE_TOO_LARGE', { message: 'This receipt PDF is larger than 2 MB.' });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > RECEIPT_PDF_MAX_BYTES) {
    throw new AppError('FILE_TOO_LARGE', { message: 'This receipt PDF is larger than 2 MB.' });
  }
  if (!PDF_MAGIC.every((b, i) => bytes[i] === b)) {
    throw new AppError('FILE_TYPE', { message: 'The receipt must be a PDF file.' });
  }

  const key = receiptFileKey(payment.uid);
  // The first upload wins: the receipt of a payment never changes (a cancelled one gets no new message).
  if (await bucket.head(key)) return;
  await putBranchFile(bucket, key, bytes, 'application/pdf');
}

/**
 * The uploaded receipt of a payment, or null. While the payment is younger than `youngPaymentMs` the
 * browser may still be uploading, so it looks again every `stepMs` for up to `maxWaitMs`.
 */
export async function findUploadedReceipt(
  bucket: R2Bucket,
  paymentUid: string,
  paymentCreatedAt: string,
): Promise<R2ObjectBody | null> {
  const key = receiptFileKey(paymentUid);
  const first = await bucket.get(key);
  if (first) return first;
  if (now().getTime() - Date.parse(paymentCreatedAt) >= receiptUploadWait.youngPaymentMs) return null;
  const deadline = Date.now() + receiptUploadWait.maxWaitMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, receiptUploadWait.stepMs));
    const found = await bucket.get(key);
    if (found) return found;
  }
  return null;
}
