import { usePaymentQr } from '../api';

export interface PaymentQrProps {
  slug: string;
  width?: number;
  className?: string;
}

/**
 * Displays the branch's UPI QR picture with the caption "Scan to pay" (BR-FEE-16, D-073).
 * Renders nothing when no QR is set or EP-SET-03 answers 404.
 */
export function PaymentQr({ slug, width = 220, className }: PaymentQrProps) {
  const { url } = usePaymentQr(slug);
  if (!url) return null;

  return (
    <figure className={`flex flex-col items-center gap-2 ${className ?? ''}`.trim()}>
      <img
        src={url}
        alt="Branch UPI QR code"
        style={{ width }}
        className="max-w-full rounded-md border border-border bg-white p-2 object-contain"
      />
      <figcaption className="text-[12px] font-medium text-text-muted">Scan to pay</figcaption>
    </figure>
  );
}
