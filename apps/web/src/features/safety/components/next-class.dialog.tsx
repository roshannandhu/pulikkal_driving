import { todayIST, type SafetyClass } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useCopySafetyClass } from '../api';

export interface NextClassDialogProps {
  slug: string;
  sourceClass: SafetyClass;
  carryOverCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (next: SafetyClass) => void;
}

export function NextClassDialog({
  slug,
  sourceClass,
  carryOverCount,
  open,
  onOpenChange,
  onCreated,
}: NextClassDialogProps) {
  const isOffline = useIsOffline();
  const copyMutation = useCopySafetyClass(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [classDate, setClassDate] = useState(() => todayIST());
  const [startTime, setStartTime] = useState(sourceClass.start_time);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setClassDate(todayIST());
      setStartTime(sourceClass.start_time);
      setError(null);
    }
  }, [open, sourceClass.start_time]);

  async function handleCreate() {
    setError(null);
    if (!classDate || classDate < todayIST()) {
      setError('Choose today or a later date.');
      return;
    }
    if (!startTime) {
      setError('Enter the start time.');
      return;
    }
    try {
      const body = { class_date: classDate, start_time: startTime };
      const res = await sendWithKey(idemKeys.current, 'nextClass:' + sourceClass.id, body, (key) =>
        copyMutation.mutateAsync({
          id: sourceClass.id,
          body,
          idempotencyKey: key,
        }),
      );
      toast.success(`Next class created with ${res.invited} students.`);
      onOpenChange(false);
      onCreated(res.safety_class);
    } catch {
      toast.error('Could not create next class. Try again.');
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Create next class"
      footer={
        <>
          <Button
            variant="ghost"
            disabled={copyMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={copyMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleCreate()}
          >
            Create
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {error}
          </div>
        )}
        <p className="text-[13px] text-text-secondary">
          {carryOverCount} {carryOverCount === 1 ? 'student' : 'students'} who were absent or not
          marked will be invited.
        </p>
        <DateField
          label="Date"
          required
          min={todayIST()}
          value={classDate}
          onChange={setClassDate}
        />
        <DateField
          label="Start time"
          variant="time"
          required
          value={startTime}
          onChange={setStartTime}
        />
      </div>
    </Dialog>
  );
}
