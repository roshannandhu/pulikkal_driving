import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Textarea } from '../../../components/ui/Textarea';
import { useIsOffline } from '../../../lib/app-status';
import { REASON_TEXT } from '../labels';

export interface ReasonDialogProps {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  loading: boolean;
  /** Sends the reason. Answers the text to show when it was refused, or null when it is done. */
  onConfirm: (reason: string) => Promise<string | null>;
  onOpenChange: (open: boolean) => void;
}

/** "Cancel job" and "Cancel payment" of SCR-JOB-FORM (docs/09): a question with a reason. */
export function ReasonDialog({
  open,
  title,
  text,
  confirmLabel,
  loading,
  onConfirm,
  onOpenChange,
}: ReasonDialogProps) {
  const isOffline = useIsOffline();
  const [reason, setReason] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setErrorText(null);
    }
  }, [open]);

  async function handleConfirm() {
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setErrorText(REASON_TEXT);
      return;
    }
    setErrorText(await onConfirm(trimmed));
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={title}
      footer={
        <>
          <Button variant="ghost" disabled={loading} onClick={() => onOpenChange(false)}>
            Go back
          </Button>
          <Button
            variant="danger-outline"
            loading={loading}
            disabled={isOffline}
            onClick={() => void handleConfirm()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-[14px] text-text-muted">{text}</p>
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
          maxLength={200}
        />
      </div>
    </Dialog>
  );
}
