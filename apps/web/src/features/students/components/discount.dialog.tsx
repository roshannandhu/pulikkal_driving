import {
  exceedsPaise,
  feeAfterDiscount,
  feeBeforeDiscount,
  formatINR,
  type Student,
} from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useGiveDiscount } from '../api';
import { STUDENT_FORM_RULE_MESSAGES } from '../labels';

export interface DiscountDialogProps {
  slug: string;
  student: Student;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The key map of the page, so the key survives closing and reopening (D-084). */
  keys: IdempotencyKeys;
}

/**
 * Discount for one student (docs/09 SCR-STUDENT-PROFILE, BR-FEE-18, D-095). The whole discount is
 * set here; 0 removes it. The fee to pay moves by the difference and never falls below what is paid.
 */
export function DiscountDialog({ slug, student, open, onOpenChange, keys }: DiscountDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useGiveDiscount(slug, student.id);

  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [amountError, setAmountError] = useState<string | undefined>(undefined);
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmount(student.discount_paise > 0 ? student.discount_paise : null);
    setReason(student.discount_reason ?? '');
    setAmountError(undefined);
    setReasonError(undefined);
    setRuleError(null);
  }, [open, student.discount_paise, student.discount_reason]);

  const before = feeBeforeDiscount(student.money.total_fee_paise, student.discount_paise);
  const discount = amount ?? 0;
  const feeToPay = feeAfterDiscount(before, Math.min(discount, before));

  async function submit() {
    setRuleError(null);
    let invalid = false;
    if (exceedsPaise(discount, before)) {
      setAmountError(`Enter a discount from ₹0 up to ${formatINR(before)}.`);
      invalid = true;
    } else if (exceedsPaise(student.money.paid_paise, feeToPay)) {
      setAmountError(STUDENT_FORM_RULE_MESSAGES.FEE_BELOW_PAID);
      invalid = true;
    } else {
      setAmountError(undefined);
    }
    if (discount > 0 && reason.trim().length < 5) {
      setReasonError('Give a reason of at least 5 characters.');
      invalid = true;
    } else {
      setReasonError(undefined);
    }
    if (invalid) return;

    const body = { discount_paise: discount, ...(discount > 0 ? { reason: reason.trim() } : {}) };
    try {
      const res = await sendWithKey(keys, 'discount:' + student.id, body, (key) =>
        mutation.mutateAsync({ body, idempotencyKey: key }),
      );
      toast.success(
        discount > 0
          ? `Discount saved. Fee to pay ${formatINR(res.student.money.total_fee_paise)}.`
          : 'Discount removed.',
      );
      onOpenChange(false);
    } catch (err) {
      handleApiError(err, {
        ruleMessages: STUDENT_FORM_RULE_MESSAGES,
        onFieldErrors: (fields) => {
          setAmountError(fields.discount_paise);
          setReasonError(fields.reason);
        },
        onRuleError: (msg) => setRuleError(msg),
      });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Discount for ${student.name}`}
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={isOffline}
            onClick={() => void submit()}
          >
            Save discount
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-sm bg-subtle p-3 text-center">
          <div>
            <p className="text-[11px] uppercase tracking-[0.04em] text-text-muted">
              Fee before discount
            </p>
            <p className="tabular text-[15px] font-bold text-text">{formatINR(before)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.04em] text-text-muted">Paid</p>
            <p className="tabular text-[15px] font-bold text-success-text">
              {formatINR(student.money.paid_paise)}
            </p>
          </div>
        </div>
        {ruleError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {ruleError}
          </div>
        )}
        <MoneyField
          label="Discount"
          help="Enter 0 to remove the discount."
          value={amount}
          onChange={(paise) => {
            setAmount(paise);
            if (amountError) setAmountError(undefined);
          }}
          error={amountError}
        />
        {discount > 0 && (
          <Input
            label="Reason for the discount"
            required
            placeholder="Give a reason (at least 5 characters)"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError(undefined);
            }}
            error={reasonError}
          />
        )}
        <p className="tabular text-[14px] font-medium text-text-secondary">
          Fee to pay{' '}
          <span className="font-semibold text-text" data-testid="fee-to-pay">
            {formatINR(feeToPay)}
          </span>
        </p>
      </div>
    </Dialog>
  );
}
