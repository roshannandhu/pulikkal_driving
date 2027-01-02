import { ApiError, roadAndGround, type ClassProgress, type ClassType } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Textarea } from '../../../components/ui/Textarea';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { classTypeOptions } from '../labels';

export interface ReduceClassDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentName: string;
  progress: ClassProgress;
  submitting: boolean;
  onConfirm: (kind: ClassType, reason: string) => Promise<void>;
}

/**
 * Reduce 1 class dialog shared by SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR, and Profile Classes tab.
 * D-147: it starts with Road / Ground, and its counts are those of the chosen kind.
 */
export function ReduceClassDialog({
  open,
  onOpenChange,
  studentName,
  progress,
  submitting,
  onConfirm,
}: ReduceClassDialogProps) {
  const isOffline = useIsOffline();
  const [kind, setKind] = useState<ClassType>('road');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKind('road');
      setReason('');
      setError(null);
      setRuleError(null);
    }
  }, [open]);

  const part = roadAndGround(progress)[kind];
  const afterCount = Math.max(0, part.done - 1);

  async function handleSubmit() {
    setError(null);
    setRuleError(null);
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError('Give a reason of at least 5 characters.');
      return;
    }
    // D-147: the chosen kind may have none done although the other has.
    if (part.done <= 0) {
      setRuleError('The count is already 0.');
      return;
    }
    try {
      await onConfirm(kind, trimmed);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: 'The count is already 0.',
            STUDENT_ARCHIVED: 'This student is archived. Ask the office.',
            FORBIDDEN: 'This student is no longer in the current list. Ask the office.',
          },
          onRuleError: setRuleError,
          onFieldErrors: (fields) => {
            if (fields.note) setError(fields.note);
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
      dirty={reason.trim().length > 0}
      title="Reduce one class"
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="danger-outline"
            loading={submitting}
            disabled={isOffline}
            onClick={() => void handleSubmit()}
          >
            Reduce
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <SegmentedControl
          aria-label="Kind of class"
          value={kind}
          onChange={(v) => setKind(v as ClassType)}
          options={classTypeOptions(progress.ground_total > 0)}
        />

        <p className="text-[14px] text-text-secondary">
          Reduce one {kind} class for <span className="font-semibold text-text">{studentName}</span>
          . Now{' '}
          <span className="tabular font-semibold text-text">
            {part.done} of {part.total}
          </span>
          , after{' '}
          <span className="tabular font-semibold text-text">
            {afterCount} of {part.total}
          </span>
          .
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
          error={error ?? undefined}
          placeholder="Why is this class being reduced?"
        />
      </div>
    </Dialog>
  );
}
