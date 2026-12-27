import {
  ApiError,
  balanceAfterNotBelowZero,
  formatINR,
  type CollectFeeMethod,
  type StudentLite,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { PAYMENT_SAVED_MESSAGE_TEXT } from '../../payments/labels';
import { PaymentQr } from '../../settings/components/PaymentQr';
import { useCollectFee } from '../api';

const METHOD_OPTIONS: { value: CollectFeeMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
];

export interface CollectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  student: StudentLite;
  keys: IdempotencyKeys;
}

/**
 * Instructor "Collect from {name}" dialog (docs/09 SCR-MY-STUDENTS, BR-FEE-15, D-073).
 */
export function CollectDialog({ open, onOpenChange, slug, student, keys }: CollectDialogProps) {
  const isOffline = useIsOffline();
  const collectMutation = useCollectFee(slug);
  const inFlightRef = useRef(false);

  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [method, setMethod] = useState<CollectFeeMethod>('cash');
  const [reference, setReference] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAmountPaise(null);
      setMethod('cash');
      setReference('');
      setFieldError(undefined);
      setRuleError(null);
    }
  }, [open, student.id]);

  const previewBalance =
    amountPaise !== null && amountPaise >= 0
      ? balanceAfterNotBelowZero(student.balance_paise, amountPaise)
      : null;

  async function handleSave() {
    if (isOffline || inFlightRef.current) return;
    setFieldError(undefined);
    setRuleError(null);

    if (amountPaise === null || amountPaise < 100) {
      setFieldError('Enter an amount of ₹1 or more.');
      return;
    }

    inFlightRef.current = true;
    try {
      const body = {
        amount_paise: amountPaise,
        method,
        ...(method === 'upi' && reference.trim() ? { reference: reference.trim() } : {}),
      };
      const res = await sendWithKey(keys, 'collect:' + student.id, body, (key) =>
        collectMutation.mutateAsync({
          studentId: student.id,
          body,
          idempotencyKey: key,
        }),
      );
      toast.success(
        `${formatINR(res.amount_paise)} received from ${student.name}. Receipt ${res.receipt_no}. ${PAYMENT_SAVED_MESSAGE_TEXT[res.message]}`,
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FORBIDDEN') {
        setRuleError('You are not allowed to do this. Ask the office.');
      } else if (err instanceof ApiError) {
        const balanceText = formatINR(student.balance_paise);
        handleApiError(err, {
          ruleMessages: {
            AMOUNT_EXCEEDS_BALANCE: `The amount is more than the balance of ${balanceText}. Enter ${balanceText} or less.`,
            STUDENT_ARCHIVED: 'This student is archived. Ask the office.',
          },
          onRuleError: (msg) => setRuleError(msg),
          onFieldErrors: (fields) => setFieldError(fields.amount_paise ?? Object.values(fields)[0]),
        });
      } else {
        toast.error('Not saved. Check the internet and try again.');
      }
    } finally {
      inFlightRef.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Collect from ${student.name}`}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={collectMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={collectMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleSave()}
          >
            Save payment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="tabular text-[14px] font-semibold text-text">
          Balance {formatINR(student.balance_paise)}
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
          onChange={(v) => {
            setAmountPaise(v);
            setFieldError(undefined);
          }}
          balancePaise={student.balance_paise}
          showFullBalanceChip
          error={fieldError}
          help={previewBalance !== null ? `Balance after: ${formatINR(previewBalance)}` : undefined}
        />

        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-text">
            Method <span className="text-red">*</span>
          </p>
          <SegmentedControl
            aria-label="Payment method"
            fullWidth
            value={method}
            onChange={(v) => setMethod(v as CollectFeeMethod)}
            options={METHOD_OPTIONS}
          />
        </div>

        {method === 'upi' && (
          <div className="space-y-3">
            <PaymentQr slug={slug} width={220} />
            <Input
              label="UPI reference"
              placeholder="Optional"
              maxLength={60}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}
