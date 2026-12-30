import type { LicenceClassItem, MessageResult } from '@pulikkal/shared';
import type { QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

/** No WhatsApp message goes for these answers, so no receipt is needed for one. */
const NO_MESSAGE: MessageResult[] = ['no_sender', 'blocked', 'invalid_number'];

/**
 * D-138: after a save that made a payment (EP-PAY-02, EP-PAY-14, EP-STU-02 with a first payment), the app's
 * own receipt PDF (D-125, "Download PDF") is uploaded with EP-PAY-16 for the payment's WhatsApp message. It
 * runs in the background: nothing is shown and a failure is ignored, because the server then attaches its own
 * PDF (docs/05 EP-GW-05).
 */
export function sendReceiptForWhatsApp(
  queryClient: QueryClient,
  slug: string,
  paymentId: number | null | undefined,
  message: MessageResult,
): Promise<void> {
  if (!paymentId || NO_MESSAGE.includes(message)) return Promise.resolve();
  return (async () => {
    try {
      const receipt = await api.epPay04(paymentId);
      const settings = queryClient.getQueryData<{ licence_classes?: LicenceClassItem[] }>(
        queryKeys.branch(slug).settings,
      );
      const { makeReceiptPdf } = await import('./receipt-pdf');
      const made = await makeReceiptPdf(receipt, settings?.licence_classes);
      await api.epPay16(paymentId, made.blob, made.file.name);
    } catch {
      // The server draws its own PDF when no upload arrives.
    }
  })();
}
