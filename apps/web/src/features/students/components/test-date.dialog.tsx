import { ApiError } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useSetTestDate } from '../api';

export interface TestDateDialogProps {
  slug: string;
  studentIds: number[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

export function TestDateDialog({
  slug,
  studentIds,
  open,
  onOpenChange,
  onDone,
}: TestDateDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useSetTestDate(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [testDate, setTestDate] = useState('');
  const [clearDate, setClearDate] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (open) {
      idemKeys.current.clear();
      setTestDate('');
      setClearDate(false);
      setError(undefined);
      setConfirmOpen(false);
    }
  }, [open]);

  async function submit(confirmed?: string[]) {
    if (!clearDate && !testDate) {
      setError('Choose a test date, or tick Clear the test date.');
      return;
    }
    setError(undefined);
    try {
      const res = await sendWithKey(idemKeys.current, 'submit', (key) =>
        mutation.mutateAsync({
          body: {
            student_ids: studentIds,
            test_date: clearDate ? null : testDate,
            ...(confirmed ? { confirm: confirmed } : {}),
          },
          idempotencyKey: key,
        }),
      );
      if (studentIds.length === 1) {
        toast.success('Test date saved.');
      } else {
        const skippedSuffix = res.skipped.length > 0 ? ` ${res.skipped.length} skipped.` : '';
        toast.success(`Test date set for ${res.updated} students.${skippedSuffix}`);
      }
      setConfirmOpen(false);
      onDone?.();
      onOpenChange(false);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'CONFIRM_REQUIRED' &&
        err.confirm?.some((c) => c.code === 'TEST_BEFORE_30_DAYS')
      ) {
        setConfirmOpen(true);
      } else {
        toast.error('Could not save the test date. Try again.');
      }
    }
  }

  const confirmText =
    studentIds.length === 1
      ? "The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?"
      : "For some students the test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?";

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="sm"
        title="Set test date"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutation.isPending}
              disabled={isOffline || studentIds.length === 0}
              onClick={() => void submit()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <DateField
            label="Test date"
            disabled={clearDate}
            value={testDate}
            onChange={(v) => {
              setTestDate(v);
              if (error) setError(undefined);
            }}
            error={error}
          />
          <Checkbox
            label="Clear the test date"
            checked={clearDate}
            onCheckedChange={(checked) => {
              setClearDate(checked);
              if (checked && error) setError(undefined);
            }}
          />
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Save test date anyway?"
        consequence={confirmText}
        confirmLabel="Save anyway"
        loading={mutation.isPending}
        onConfirm={() => void submit(['TEST_BEFORE_30_DAYS'])}
      />
    </>
  );
}
