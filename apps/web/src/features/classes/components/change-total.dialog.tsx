import { ApiError } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';

export interface ChangeTotalClassesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  completedClasses: number;
  currentTotal: number;
  submitting: boolean;
  onConfirm: (newTotal: number, reason: string) => Promise<void>;
}

export function ChangeTotalClassesDialog({
  open,
  onOpenChange,
  completedClasses,
  currentTotal,
  submitting,
  onConfirm,
}: ChangeTotalClassesDialogProps) {
  const isOffline = useIsOffline();
  const [totalText, setTotalText] = useState(String(currentTotal));
  const [reason, setReason] = useState('');
  const [totalError, setTotalError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTotalText(String(currentTotal));
      setReason('');
      setTotalError(null);
      setReasonError(null);
      setRuleError(null);
    }
  }, [open, currentTotal]);

  const parsedTotal = /^\d+$/.test(totalText.trim()) ? Number(totalText.trim()) : null;

  async function handleSubmit() {
    setTotalError(null);
    setReasonError(null);
    setRuleError(null);

    if (parsedTotal === null || parsedTotal < completedClasses || parsedTotal > 100) {
      setTotalError('Enter a number from the classes already completed up to 100.');
      return;
    }
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }

    try {
      await onConfirm(parsedTotal, trimmed);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: 'Total classes cannot be lower than the classes already completed, or more than 100.',
            STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
          },
          onRuleError: setRuleError,
          onFieldErrors: (fields) => {
            if (fields.total_classes) setTotalError(fields.total_classes);
            if (fields.classes_change_reason) setReasonError(fields.classes_change_reason);
          },
        });
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      dirty={totalText !== String(currentTotal) || reason.trim().length > 0}
      title="Change total classes"
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={submitting}
            disabled={isOffline}
            onClick={() => void handleSubmit()}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {ruleError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {ruleError}
          </div>
        )}

        <Input
          label="New total"
          required
          type="number"
          min={completedClasses}
          max={100}
          value={totalText}
          onChange={(e) => setTotalText(e.target.value)}
          error={totalError ?? undefined}
          help={`Current total: ${currentTotal}. Completed: ${completedClasses}.`}
        />

        <Textarea
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={reasonError ?? undefined}
        />
      </div>
    </Dialog>
  );
}
