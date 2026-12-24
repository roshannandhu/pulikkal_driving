import { ApiError, formatINR, todayIST, type Job, type Method } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useTakeJobPayment } from '../api';
import {
  AMOUNT_TEXT,
  amountExceedsBalanceText,
  DATE_AFTER_TODAY_TEXT,
  METHOD_OPTIONS,
  NOT_FOUND_TEXT,
} from '../labels';

export interface TakePaymentDialogProps {
  slug: string;
  job: Job;
  open: boolean;
  idemKeys: IdempotencyKeys;
  onOpenChange: (open: boolean) => void;
  /** The job is gone (`NOT_FOUND`): the job's own dialog closes too. */
  onGone: () => void;
}

/** "Take payment" of SCR-JOB-FORM (docs/09, EP-JOB-05, BR-JOB-03). */
export function TakePaymentDialog({
  slug,
  job,
  open,
  idemKeys,
  onOpenChange,
  onGone,
}: TakePaymentDialogProps) {
  const isOffline = useIsOffline();
  const payMutation = useTakeJobPayment(slug);
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [txnDate, setTxnDate] = useState(todayIST());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmountPaise(job.balance_paise || null);
    setMethod('cash');
    setTxnDate(todayIST());
    setNote('');
    setErrors({});
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filled once, when the dialog opens
  }, [open]);

  async function save() {
    const next: Record<string, string> = {};
    if (amountPaise === null || amountPaise <= 0) next.amount = AMOUNT_TEXT;
    // The mock does not check the balance or the date (docs/17 section 2.3): the form does.
    else if (amountPaise > job.balance_paise) next.amount = amountExceedsBalanceText(job.balance_paise);
    if (!txnDate || txnDate > todayIST()) next.txn_date = DATE_AFTER_TODAY_TEXT;
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0 || amountPaise === null) return;

    const body = {
      amount_paise: amountPaise,
      method,
      txn_date: txnDate,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    try {
      const saved = await sendWithKey(idemKeys, `job-pay:${job.id}`, body, (key) =>
        payMutation.mutateAsync({ id: job.id, body, idempotencyKey: key }),
      );
      toast.success(
        `${formatINR(amountPaise)} received. Balance ${formatINR(saved.job.balance_paise)}.`,
      );
      onOpenChange(false);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      if (code === 'NOT_FOUND') {
        toast.error(NOT_FOUND_TEXT);
        onGone();
      } else if (code === 'AMOUNT_EXCEEDS_BALANCE') {
        setFormError(amountExceedsBalanceText(job.balance_paise));
      } else if (code === 'WRONG_STATUS') {
        setFormError('A cancelled job takes no payment.');
      } else {
        setFormError('Could not save the payment. Try again.');
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Take payment"
      footer={
        <>
          <Button variant="ghost" disabled={payMutation.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={payMutation.isPending}
            disabled={isOffline}
            onClick={() => void save()}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {formError}
          </div>
        )}
        <MoneyField
          label="Amount"
          required
          value={amountPaise}
          onChange={setAmountPaise}
          error={errors.amount}
        />
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-text">
            Method<span className="text-red"> *</span>
          </p>
          <SegmentedControl
            aria-label="Payment method"
            options={METHOD_OPTIONS}
            value={method}
            onChange={(v) => setMethod(v as Method)}
            fullWidth
          />
        </div>
        <DateField
          label="Date"
          required
          max={todayIST()}
          value={txnDate}
          onChange={setTxnDate}
          error={errors.txn_date}
        />
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </div>
    </Dialog>
  );
}
