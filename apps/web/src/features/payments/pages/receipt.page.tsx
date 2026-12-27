import { ApiError, formatDate, formatINR, studentCategoryLabel } from '@pulikkal/shared';
import { ArrowLeft, Printer, Share2 } from 'lucide-react';
import { useParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { LaneDivider } from '../../../components/ui/LaneDivider';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useGoBack } from '../../../lib/back-navigation';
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
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  function handleShare() {
    if (canNativeShare) {
      void navigator.share({ text: shareText });
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden in print) */}
      <div className="no-print mx-auto flex w-full max-w-[148mm] items-center justify-between gap-2">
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
              {canNativeShare ? (
                <IconButton
                  variant="ghost"
                  size="md"
                  aria-label="Share"
                  title="Share"
                  icon={<Share2 className="h-5 w-5" />}
                  onClick={handleShare}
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
                icon={<Printer className="h-5 w-5" />}
                onClick={() => window.print()}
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
              {canNativeShare ? (
                <Button
                  variant="secondary"
                  icon={<Share2 className="h-4 w-4" />}
                  onClick={handleShare}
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
                onClick={() => window.print()}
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
              Cancelled on {formatDate((payment.voided_at ?? payment.paid_on).slice(0, 10))} by{' '}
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
