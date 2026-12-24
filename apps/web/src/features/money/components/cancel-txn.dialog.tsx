import { ApiError, formatINR, type Transaction } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useVoidTransaction } from '../api';
import { LINKED_ENTRY_TEXT } from '../labels';

export interface CancelTxnDialogProps {
  slug: string;
  transaction: Transaction | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * Cancel entry dialog shared by SCR-MONEY and SCR-STAFF-DETAIL (docs/09 SCR-MONEY, EP-TXN-04).
 */
export function CancelTxnDialog({ slug, transaction, onOpenChange }: CancelTxnDialogProps) {
  const isOffline = useIsOffline();
  const voidMutation = useVoidTransaction(slug);
  const [reason, setReason] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (transaction) {
      setReason('');
      setErrorText(null);
    }
  }, [transaction]);

  async function handleConfirm() {
    if (!transaction) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setErrorText('Give a reason of at least 5 characters.');
      return;
    }
    setErrorText(null);
    try {
      await voidMutation.mutateAsync({ id: transaction.id, body: { reason: trimmed } });
      toast.success('Entry cancelled.');
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_VOIDED') {
        setErrorText('This entry is already cancelled.');
        return;
      }
      if (err instanceof ApiError && err.code === 'LINKED_ENTRY') {
        toast.error(LINKED_ENTRY_TEXT);
        onOpenChange(false);
        return;
      }
      setErrorText('Could not cancel entry. Try again.');
    }
  }

  return (
    <Dialog
      open={Boolean(transaction)}
      onOpenChange={onOpenChange}
      size="sm"
      title={
        transaction
          ? `Cancel this entry of ${formatINR(transaction.amount_paise)}?`
          : 'Cancel entry'
      }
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
            onClick={() => void handleConfirm()}
          >
            Cancel entry
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-[14px] text-text-muted">
          It stays in the list as cancelled and leaves all totals.
        </p>
        {errorText && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {errorText}
          </div>
        )}
        <Textarea
          label="Reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why this entry is cancelled"
          maxLength={500}
        />
      </div>
    </Dialog>
  );
}
