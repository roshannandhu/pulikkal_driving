import {
  ApiError,
  balanceAfter,
  formatINR,
  todayIST,
  type Method,
  type Student,
} from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useIdempotencyKey } from '../../../lib/idempotency';
import { useRecordRefund } from '../api';
import {
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_RULE_MESSAGES,
  PAYMENT_SAVED_MESSAGE_TEXT,
} from '../labels';

export interface RefundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  student: Student;
}

/**
 * Refund dialog opened from SCR-STUDENT-PROFILE (docs/09 §5).
 */
export function RefundDialog({ open, onOpenChange, slug, student }: RefundDialogProps) {
  const isOffline = useIsOffline();
  const idem = useIdempotencyKey();
  const refundMutation = useRecordRefund(slug);
  const today = todayIST();

  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAmountPaise(null);
      setMethod('cash');
      setReason('');
      setReference('');
      setPaidOn(todayIST());
      setFieldErrors({});
      setRuleError(null);
      idem.rotate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const paidSoFar = student.money.paid_paise;
  const afterRefund =
    amountPaise !== null && amountPaise > 0
      ? Math.max(0, balanceAfter(paidSoFar, amountPaise))
      : paidSoFar;

  async function handleSubmit() {
    setFieldErrors({});
    setRuleError(null);
    const errs: Record<string, string> = {};
    if (amountPaise === null || amountPaise < 100) {
      errs.amount = 'Enter an amount from ₹1 up to the amount paid.';
    } else if (amountPaise > paidSoFar) {
      setRuleError('The refund is more than the amount paid.');
      return;
    }
    if (reason.trim().length < 5) {
      errs.reason = 'Give a reason of at least 5 characters.';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    try {
      const res = await refundMutation.mutateAsync({
        studentId: student.id,
        body: {
          amount_paise: amountPaise!,
          method,
          reason: reason.trim(),
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          paid_on: paidOn,
        },
        idempotencyKey: idem.getKey(),
      });
      idem.rotateAfterServerResponse();
      toast.success(
        `Refund ${res.payment.receipt_no} saved. ${PAYMENT_SAVED_MESSAGE_TEXT[res.message]}`,
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        idem.rotateAfterServerResponse();
        handleApiError(err, {
          ruleMessages: PAYMENT_RULE_MESSAGES,
          onRuleError: setRuleError,
          onFieldErrors: setFieldErrors,
        });
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      dirty={amountPaise !== null || reason.trim().length > 0 || reference.trim().length > 0}
      title="Refund"
      footer={
        <>
          <Button
            variant="ghost"
            disabled={refundMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={refundMutation.isPending}
            disabled={isOffline || paidSoFar <= 0}
            onClick={() => void handleSubmit()}
          >
            Save refund
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="tabular text-[14px] text-text-secondary">
          Paid so far <span className="font-semibold text-text">{formatINR(paidSoFar)}</span>. After
          the refund <span className="font-semibold text-text">{formatINR(afterRefund)}</span>.
        </p>

        {ruleError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {ruleError}
          </div>
        )}

        <MoneyField
          label="Amount"
          required
          value={amountPaise}
          onChange={setAmountPaise}
          error={fieldErrors.amount}
        />

        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-text">
            Method <span className="text-red">*</span>
          </p>
          <SegmentedControl
            aria-label="Refund method"
            fullWidth
            value={method}
            onChange={(v) => setMethod(v as Method)}
            options={PAYMENT_METHOD_OPTIONS}
          />
        </div>

        <Textarea
          label="Reason"
          required
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={fieldErrors.reason}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Reference"
            maxLength={60}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          <DateField
            label="Date"
            max={today}
            value={paidOn}
            onChange={(v) => setPaidOn(v || today)}
          />
        </div>
      </div>
    </Dialog>
  );
}
