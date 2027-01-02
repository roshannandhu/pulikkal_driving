import { ApiError, roadAndGround, type ClassProgress } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';

const FIELD_TEXT = 'Enter a number from the classes already completed up to 100.';

export interface ChangeTotalClassesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  progress: ClassProgress;
  submitting: boolean;
  onConfirm: (road: number, ground: number, reason: string) => Promise<void>;
}

/** "Change classes" on the profile's Classes tab (D-147): the road and the ground classes, with a reason. */
export function ChangeTotalClassesDialog({
  open,
  onOpenChange,
  progress,
  submitting,
  onConfirm,
}: ChangeTotalClassesDialogProps) {
  const isOffline = useIsOffline();
  const { road, ground } = roadAndGround(progress);
  const [roadText, setRoadText] = useState(String(road.total));
  const [groundText, setGroundText] = useState(String(ground.total));
  const [reason, setReason] = useState('');
  const [roadError, setRoadError] = useState<string | null>(null);
  const [groundError, setGroundError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRoadText(String(road.total));
      setGroundText(String(ground.total));
      setReason('');
      setRoadError(null);
      setGroundError(null);
      setReasonError(null);
      setRuleError(null);
    }
  }, [open, road.total, ground.total]);

  /** A whole number from what is done of that kind up to 100, or null. */
  function parse(text: string, done: number): number | null {
    const n = /^\d+$/.test(text.trim()) ? Number(text.trim()) : null;
    return n !== null && n >= done && n <= 100 ? n : null;
  }

  async function handleSubmit() {
    setRoadError(null);
    setGroundError(null);
    setReasonError(null);
    setRuleError(null);

    const nextRoad = parse(roadText, road.done);
    const nextGround = parse(groundText, ground.done);
    if (nextRoad === null) setRoadError(FIELD_TEXT);
    if (nextGround === null) setGroundError(FIELD_TEXT);
    if (nextRoad === null || nextGround === null) return;
    if (nextRoad + nextGround > 100) {
      setGroundError('Road and ground classes together may not pass 100.');
      return;
    }
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }

    try {
      await onConfirm(nextRoad, nextGround, trimmed);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE:
              'The count of each kind must stay between 0 and its total (road or ground).',
            STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
          },
          onRuleError: setRuleError,
          onFieldErrors: (fields) => {
            if (fields.total_classes) setRoadError(fields.total_classes);
            if (fields.ground_total) setGroundError(fields.ground_total);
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
      dirty={
        roadText !== String(road.total) ||
        groundText !== String(ground.total) ||
        reason.trim().length > 0
      }
      title="Change classes"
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Road classes"
            required
            type="number"
            min={road.done}
            max={100}
            value={roadText}
            onChange={(e) => setRoadText(e.target.value)}
            error={roadError ?? undefined}
            help={`Completed: ${road.done}.`}
          />
          <Input
            label="Ground classes"
            required
            type="number"
            min={ground.done}
            max={100}
            value={groundText}
            onChange={(e) => setGroundText(e.target.value)}
            error={groundError ?? undefined}
            help={`Completed: ${ground.done}.`}
          />
        </div>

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
