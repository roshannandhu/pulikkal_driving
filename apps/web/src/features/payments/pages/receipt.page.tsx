import { ApiError, formatDate, formatINR, studentCategoryLabel } from '@pulikkal/shared';
import { ArrowLeft, Download, Loader2, Printer, Share2 } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { LaneDivider } from '../../../components/ui/LaneDivider';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { androidPrintPdfBlob, androidShareBlob, isAndroidApp } from '../../../lib/android';
import { useGoBack } from '../../../lib/back-navigation';
import { downloadBlob } from '../../../lib/csv-export';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { useSettings } from '../../settings/api';
import { licenceClassLabel } from '../../students/labels';
import { useReceipt } from '../api';
import { PAYMENT_METHOD_LABELS } from '../labels';

function formatDDMMYYYY(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}-${m}-${y}`;
}

function errorName(error: unknown): string | undefined {
  return (error as { name?: string } | null)?.name;
}

/** Can this browser hand a PDF file to the system share sheet? (Not Firefox, nor the .exe window.) */
function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  const probe = new File([''], 'receipt.pdf', { type: 'application/pdf' });
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
}

/** While the PDF is being made, a phone icon button turns into a spinner. */
function SpinWhile({ busy, children }: { busy: boolean; children: ReactNode }) {
  return busy ? (
    <Loader2 className="ui-spinner h-5 w-5" data-spinner="true" aria-hidden="true" />
  ) : (
    children
  );
}

/**
 * SCR-RECEIPT (docs/09 §5): Printable A5 receipt view using print.css classes.
 */
export function ReceiptPage() {
  const { slug = '', id: idParam = '' } = useParams<{ slug: string; id: string }>();
  const { goBack } = useGoBack(`/b/${slug}/payments`);
  const isPhone = useIsPhone();
  const paymentId = /^[1-9]\d*$/.test(idParam) ? Number(idParam) : null;

  const receiptQuery = useReceipt(slug, paymentId);
  const settingsQuery = useSettings(slug);
  // `busy` is set only while a PDF is being made. The last PDF is kept, so the next tap on Share can
  // hand the file over at once, inside the tap (Safari refuses a share that comes after a wait).
  const [busy, setBusy] = useState<'download' | 'share' | 'print' | null>(null);
  const lastPdf = useRef<{ key: string; made: { file: File; blob: Blob } } | null>(null);
  const textSharing = useRef(false);

  if (paymentId === null) {
    return <NotFoundPage />;
  }

  if (receiptQuery.isLoading) {
    return (
      <div className="mx-auto max-w-[148mm] space-y-4">
        <Skeleton shape="stat" />
        <Skeleton shape="table" />
      </div>
    );
  }

  if (receiptQuery.isError) {
    const err = receiptQuery.error;
    if (err instanceof ApiError && err.code === 'NOT_FOUND') {
      return <NotFoundPage />;
    }
    return (
      <div className="mx-auto max-w-md rounded-md border border-border bg-surface p-6 text-center">
        <p className="text-[14px] font-medium text-text">Could not load this receipt.</p>
        <Button className="mt-4" variant="secondary" onClick={() => void receiptQuery.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const data = receiptQuery.data;
  if (!data) return <NotFoundPage />;

  const { payment, money, branch, student } = data;
  const isCancelled = payment.voided_at !== null;
  const isRefund = payment.kind === 'refund';
  const shareText = `Receipt ${payment.receipt_no} · ${formatINR(payment.amount_paise)} received on ${formatDDMMYYYY(payment.paid_on)} · Balance ${formatINR(money.balance_paise)} · ${branch.name}`;
  const waHref = `https://wa.me/91${student.whatsapp}?text=${encodeURIComponent(shareText)}`;
  const inAndroid = isAndroidApp();
  const canNativeShare =
    inAndroid || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  const shareFiles = inAndroid || canShareFiles();

  // The PDF is made in the browser (D-039); its code loads only when a button is pressed.
  // A kept PDF is used again only for the same receipt in the same state (cancelled or not) and
  // with the same licence class names.
  const pdfKey = `${payment.id}:${payment.voided_at ?? ''}:${settingsQuery.data ? 'classes' : ''}`;
  const keptPdf = () => (lastPdf.current?.key === pdfKey ? lastPdf.current.made : null);
  const makePdf = async () => {
    const kept = keptPdf();
    if (kept) return kept;
    const { makeReceiptPdf } = await import('../receipt-pdf');
    const made = await makeReceiptPdf(data, settingsQuery.data?.licence_classes);
    lastPdf.current = { key: pdfKey, made };
    return made;
  };

  const handleDownload = async () => {
    if (busy !== null) return;
    setBusy('download');
    try {
      const made = await makePdf().catch(() => null);
      if (!made) {
        toast.error('Could not make the PDF. Try again.');
        return;
      }
      if (inAndroid) {
        try {
          await androidShareBlob(made.file.name, made.blob, {
            title: `Receipt ${payment.receipt_no}`,
          });
        } catch {
          toast.error('Could not save the PDF. Try again.');
          return;
        }
      } else {
        downloadBlob(made.file.name, made.blob);
      }
      toast.success(`Saved ${made.file.name}.`);
    } finally {
      setBusy(null);
    }
  };

  const handlePrint = async () => {
    if (!inAndroid) {
      window.print();
      return;
    }
    if (busy !== null) return;
    setBusy('print');
    try {
      const { file, blob } = await makePdf();
      await androidPrintPdfBlob(file.name, blob);
    } catch {
      toast.error('Could not print the receipt. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const reportShareError = (error: unknown) => {
    // Closing the share sheet is not an error.
    if (errorName(error) !== 'AbortError') toast.error('Could not share the receipt. Try again.');
  };

  const shareTextOnly = () => navigator.share({ text: shareText });

  const sharePdf = (file: File) =>
    navigator
      .share({ files: [file], title: `Receipt ${payment.receipt_no}`, text: shareText })
      .catch((error: unknown) => {
        // The browser would not take the file (for example, the tap was too long ago). The PDF is
        // kept, so the next tap shares it at once; the text goes now.
        if (errorName(error) === 'NotAllowedError') return shareTextOnly().catch(reportShareError);
        reportShareError(error);
      });

  const handleShare = async () => {
    if (busy !== null || textSharing.current) return;
    if (!shareFiles) {
      textSharing.current = true; // a second tap while the share sheet is open would be refused
      try {
        await shareTextOnly().catch(reportShareError);
      } finally {
        textSharing.current = false;
      }
      return;
    }
    setBusy('share');
    try {
      if (inAndroid) {
        const made = await makePdf().catch(() => null);
        if (!made) {
          toast.error('Could not make the PDF. Try again.');
          return;
        }
        try {
          await androidShareBlob(made.file.name, made.blob, {
            title: `Receipt ${payment.receipt_no}`,
          });
        } catch (err) {
          reportShareError(err);
        }
        return;
      }
      // A kept PDF is shared with no wait before `share`, so it still counts as the person's tap.
      const kept = keptPdf();
      const file = kept
        ? kept.file
        : await makePdf().then(
            (made) => made.file,
            () => null,
          );
      if (!file) {
        toast.error('Could not make the PDF. Try again.');
        return;
      }
      await sharePdf(file);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden in print) */}
      <div className="no-print mx-auto flex w-full max-w-[148mm] items-center justify-between gap-2">
        {/* Tells a screen reader what the spinner means; the text goes when the PDF is made. */}
        <span role="status" aria-live="polite" className="sr-only">
          {busy !== null ? 'Making the PDF…' : ''}
        </span>
        {isPhone ? (
          <>
            <IconButton
              variant="ghost"
              size="md"
              aria-label="Back"
              title="Back"
              icon={<ArrowLeft className="h-5 w-5" />}
              onClick={goBack}
            />
            <div className="flex items-center gap-2">
              <IconButton
                variant="ghost"
                size="md"
                aria-label="Download PDF"
                title="Download PDF"
                aria-busy={busy === 'download' || undefined}
                disabled={busy === 'share' || busy === 'print'}
                icon={
                  <SpinWhile busy={busy === 'download'}>
                    <Download className="h-5 w-5" />
                  </SpinWhile>
                }
                onClick={() => void handleDownload()}
              />
              {canNativeShare ? (
                <IconButton
                  variant="ghost"
                  size="md"
                  aria-label="Share"
                  title="Share"
                  aria-busy={busy === 'share' || undefined}
                  disabled={busy === 'download' || busy === 'print'}
                  icon={
                    <SpinWhile busy={busy === 'share'}>
                      <Share2 className="h-5 w-5" />
                    </SpinWhile>
                  }
                  onClick={() => void handleShare()}
                />
              ) : (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Share on WhatsApp"
                  title="Share on WhatsApp"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-text hover:bg-muted"
                >
                  <Share2 className="h-5 w-5" aria-hidden="true" />
                </a>
              )}
              <IconButton
                variant="dark"
                size="md"
                aria-label="Print"
                title="Print"
                aria-busy={busy === 'print' || undefined}
                disabled={inAndroid && (busy === 'download' || busy === 'share')}
                icon={
                  <SpinWhile busy={busy === 'print'}>
                    <Printer className="h-5 w-5" />
                  </SpinWhile>
                }
                onClick={() => void handlePrint()}
              />
            </div>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              icon={<ArrowLeft className="h-4 w-4" />}
              onClick={goBack}
            >
              Back
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                icon={<Download className="h-4 w-4" />}
                loading={busy === 'download'}
                disabled={busy === 'share' || busy === 'print'}
                onClick={() => void handleDownload()}
              >
                Download PDF
              </Button>
              {canNativeShare ? (
                <Button
                  variant="secondary"
                  icon={<Share2 className="h-4 w-4" />}
                  loading={busy === 'share'}
                  disabled={busy === 'download' || busy === 'print'}
                  onClick={() => void handleShare()}
                >
                  Share
                </Button>
              ) : (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-sm border border-border-strong bg-surface px-4 text-[14px] font-semibold text-text hover:bg-muted"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  Share
                </a>
              )}
              <Button
                variant="primary"
                icon={<Printer className="h-4 w-4" />}
                loading={busy === 'print'}
                disabled={inAndroid && (busy === 'download' || busy === 'share')}
                onClick={() => void handlePrint()}
              >
                Print
              </Button>
            </div>
          </>
        )}
      </div>

      {/* A5 sheet */}
      <article className="print-receipt relative mx-auto w-full max-w-[148mm] overflow-hidden rounded-md border border-border bg-white p-5 text-text shadow-sm sm:p-8">
        {isCancelled && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <span className="-rotate-25 select-none font-display text-[56px] font-bold uppercase tracking-[0.16em] text-red/20 sm:text-[72px]">
              CANCELLED
            </span>
          </div>
        )}

        <header className="relative flex flex-col items-center gap-2 text-center">
          <img
            src="/brand/logo-128.webp"
            alt={branch.name}
            className="h-14 w-14 rounded-full object-cover"
          />
          <h1 className="font-display text-[22px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text sm:text-[26px]">
            {branch.name}
          </h1>
          {(branch.address || branch.phone) && (
            <p className="text-[12px] leading-[1.4] text-text-secondary">
              {[branch.address, branch.phone].filter(Boolean).join(' · ')}
            </p>
          )}
        </header>

        <div className="my-4">
          <LaneDivider />
        </div>

        <div className="relative space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-display text-[20px] font-bold uppercase tracking-[0.04em] text-text">
              {isRefund ? 'REFUND RECEIPT' : 'RECEIPT'}
            </h2>
            <div className="text-right text-[13px]">
              <p className="tabular font-bold text-text">{payment.receipt_no}</p>
              <p className="tabular text-text-secondary">{formatDate(payment.paid_on)}</p>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-2 rounded-sm border border-border bg-subtle p-3.5 text-[13px] sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                Student
              </dt>
              <dd className="mt-0.5 font-semibold text-text">{student.name}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                Code
              </dt>
              <dd className="tabular mt-0.5 font-medium text-text">{student.code}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                Type
              </dt>
              <dd className="mt-0.5 text-text">{studentCategoryLabel(student.category)}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                Licence class
              </dt>
              <dd className="mt-0.5 text-text">
                {licenceClassLabel(student.licence_class, settingsQuery.data?.licence_classes)}
              </dd>
            </div>
          </dl>

          <div className="rounded-sm border border-border">
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <p className="text-[14px] font-semibold text-text">
                  {isRefund ? 'Refund' : 'Fee payment'}
                </p>
                <p className="text-[12px] text-text-secondary">
                  {PAYMENT_METHOD_LABELS[payment.method]}
                  {payment.reference ? ` · ${payment.reference}` : ''}
                </p>
                {payment.note && (
                  <p className="mt-1 text-[12px] text-text-muted">{payment.note}</p>
                )}
              </div>
              <p
                className={`tabular whitespace-nowrap text-[18px] font-bold ${
                  isCancelled ? 'text-text-muted line-through' : 'text-text'
                }`}
              >
                {isRefund ? `−${formatINR(payment.amount_paise)}` : formatINR(payment.amount_paise)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-subtle px-4 py-3 text-center text-[12px]">
              <div>
                <p className="font-semibold uppercase tracking-[0.03em] text-text-muted">
                  Total fee
                </p>
                <p className="tabular mt-0.5 font-bold text-text">
                  {formatINR(money.total_fee_paise)}
                </p>
              </div>
              <div>
                <p className="font-semibold uppercase tracking-[0.03em] text-text-muted">
                  Paid to date
                </p>
                <p className="tabular mt-0.5 font-bold text-success-text">
                  {formatINR(money.paid_paise)}
                </p>
              </div>
              <div>
                <p className="font-semibold uppercase tracking-[0.03em] text-text-muted">
                  Balance
                </p>
                <p className="tabular mt-0.5 font-bold text-danger-text">
                  {formatINR(money.balance_paise)}
                </p>
              </div>
            </div>
          </div>

          {isCancelled && (
            <div className="rounded-sm border border-red-border bg-red-soft px-3.5 py-2.5 text-[13px] font-medium text-danger-text">
              Cancelled on {formatDate(payment.voided_at ?? payment.paid_on)} by{' '}
              {payment.voided_by_name ?? 'Staff'}: {payment.void_reason}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-[12px] text-text-secondary">
            <span>Received by {payment.created_by_name}</span>
            <span>This is a computer-generated receipt.</span>
          </div>
        </div>
      </article>
    </div>
  );
}
