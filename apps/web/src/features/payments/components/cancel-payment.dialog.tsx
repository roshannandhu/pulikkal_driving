import { ApiError, formatINR, type Payment } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useVoidPayment } from '../api';
import { PAYMENT_CANCEL_TOAST_TEXT, PAYMENT_RULE_MESSAGES } from '../labels';

export interface CancelPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  payment: Payment | null;
}

/**
 * Cancel payment/refund dialog shared by SCR-PAYMENTS and Profile Payments tab (docs/09 §5).
 */
export function CancelPaymentDialog({
  open,
  onOpenChange,
  slug,
  payment,
}: CancelPaymentDialogProps) {
  const isOffline = useIsOffline();
  const voidMutation = useVoidPayment(slug);

  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setReasonError(null);
      setRuleError(null);
    }
  }, [open]);

  async function handleSubmit() {
    if (!payment) return;
    setReasonError(null);
    setRuleError(null);
    if (reason.trim().length < 5) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }

    try {
      const res = await voidMutation.mutateAsync({
        paymentId: payment.id,
        studentId: payment.student.id,
        body: { reason: reason.trim() },
      });
      toast.success(PAYMENT_CANCEL_TOAST_TEXT[res.message]);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: PAYMENT_RULE_MESSAGES,
          onRuleError: setRuleError,
          onFieldErrors: (fields) => {
            if (fields.reason) setReasonError(fields.reason);
          },
        });
      }
    }
  }

  return (
    <Dialog
      open={open && Boolean(payment)}
      onOpenChange={onOpenChange}
      size="sm"
      dirty={reason.trim().length > 0}
      title="Cancel payment"
      footer={
        <>
          <Button
            variant="ghost"
            disabled={voidMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Go back
          </Button>
          <Button
            variant="danger-outline"
            loading={voidMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleSubmit()}
          >
            Cancel payment
          </Button>
        </>
      }
    >
      {payment && (
        <div className="space-y-4">
          <p className="text-[14px] text-text-secondary">
            Cancel receipt{' '}
            <span className="tabular font-semibold text-text">{payment.receipt_no}</span> (
            <span className="tabular font-semibold text-text">
              {formatINR(payment.amount_paise)}
            </span>
            )? The student will be told on WhatsApp.
          </p>

          {ruleError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {ruleError}
            </div>
          )}

          <Textarea
            label="Reason"
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={reasonError ?? undefined}
          />
        </div>
      )}
    </Dialog>
  );
}
