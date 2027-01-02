import { ApiError, roadAndGround, type ClassProgress, type ClassType } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Textarea } from '../../../components/ui/Textarea';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { classTypeOptions } from '../labels';

const OUT_OF_RANGE = 'The count of each kind must stay between 0 and its total (road or ground).';

export interface ClassCorrectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  progress: ClassProgress;
  submitting: boolean;
  onConfirm: (kind: ClassType, delta: number, reason: string) => Promise<void>;
}

export function ClassCorrectionDialog({
  open,
  onOpenChange,
  progress,
  submitting,
  onConfirm,
}: ClassCorrectionDialogProps) {
  const isOffline = useIsOffline();
  const [kind, setKind] = useState<ClassType>('road');
  const [deltaText, setDeltaText] = useState('');
  const [reason, setReason] = useState('');
  const [deltaError, setDeltaError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKind('road');
      setDeltaText('');
      setReason('');
      setDeltaError(null);
      setReasonError(null);
      setRuleError(null);
    }
  }, [open]);

  // D-147: "Now {n}, after {m}" counts the chosen kind.
  const part = roadAndGround(progress)[kind];
  const parsedDelta = /^-?\d+$/.test(deltaText.trim()) ? Number(deltaText.trim()) : null;
  const afterCount = parsedDelta !== null ? part.done + parsedDelta : part.done;

  async function handleSubmit() {
    setDeltaError(null);
    setReasonError(null);
    setRuleError(null);

    if (parsedDelta === null || parsedDelta === 0) {
      setDeltaError('Enter a whole number other than 0.');
      return;
    }
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }
    if (afterCount < 0 || afterCount > part.total) {
      setRuleError(OUT_OF_RANGE);
      return;
    }

    try {
      await onConfirm(kind, parsedDelta, trimmed);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: OUT_OF_RANGE,
            STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
          },
          onRuleError: setRuleError,
          onFieldErrors: (fields) => {
            if (fields.delta) setDeltaError(fields.delta);
            if (fields.note) setReasonError(fields.note);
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
      dirty={deltaText.length > 0 || reason.trim().length > 0}
      title="Correction"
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
        <SegmentedControl
          aria-label="Kind of class"
          value={kind}
          onChange={(v) => setKind(v as ClassType)}
          options={classTypeOptions(progress.ground_total > 0)}
        />

        <p className="tabular text-[14px] text-text-secondary">
          Now <span className="font-semibold text-text">{part.done}</span>, after{' '}
          <span className="font-semibold text-text">{afterCount}</span>
        </p>

        {ruleError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {ruleError}
          </div>
        )}

        <Input
          label="Change by"
          required
          type="number"
          step={1}
          value={deltaText}
          onChange={(e) => setDeltaText(e.target.value)}
          error={deltaError ?? undefined}
          help="Enter a negative number to lower the count."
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
