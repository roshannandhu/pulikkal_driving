import { ApiError, type TestDateSkipReason } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useSetLearnersTestDate, useSetTestDate } from '../api';

/** The words of the dialog for each test (docs/09 SCR-STUDENTS, SCR-STUDENT-PROFILE). */
const TEXTS = {
  driving: {
    title: 'Set test date',
    field: 'Test date',
    clear: 'Clear the test date',
    required: 'Choose a test date, or tick Clear the test date.',
    beforeEnrolment: 'The test date cannot be before the enrolment date.',
    saved: 'Test date saved.',
    cleared: 'Test date saved.',
    setFor: 'Test date set for',
    clearedFor: 'Test date set for',
    failed: 'Could not save the test date. Try again.',
  },
  learners: {
    title: "Set learner's test date",
    field: "Learner's test date",
    clear: "Clear the learner's test date",
    required: "Choose a learner's test date, or tick Clear the learner's test date.",
    beforeEnrolment: "The learner's test date cannot be before the enrolment date.",
    saved: "Learner's test date saved.",
    cleared: "Learner's test date cleared.",
    setFor: "Learner's test date set for",
    clearedFor: "Learner's test date cleared for",
    failed: "Could not save the learner's test date. Try again.",
  },
} as const;

/** The second line of the toast (BR-STU-20, D-105): how many were skipped, and why when a number is missing. */
export function skippedLine(skipped: { reason: TestDateSkipReason }[]): string {
  if (skipped.length === 0) return '';
  const noAppNo = skipped.filter((s) => s.reason === 'no_app_no').length;
  return noAppNo > 0
    ? ` ${skipped.length} skipped: ${noAppNo} with no application number. Add the number with Edit on the student's profile.`
    : ` ${skipped.length} skipped.`;
}

export interface TestDateDialogProps {
  slug: string;
  /** Which date is set: the driving test (EP-STU-08) or the learner's test (EP-STU-21, D-106). */
  kind?: 'driving' | 'learners';
  studentIds: number[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
  /**
   * D-116: the dialog saves a licence step. The title is the step's name, the date cannot be cleared,
   * the button reads "Save step", and the caller shows the message (with Undo) in `onSaved`.
   */
  step?: { label: string; onSaved: () => void };
}

export function TestDateDialog({
  slug,
  kind = 'driving',
  studentIds,
  open,
  onOpenChange,
  onDone,
  step,
}: TestDateDialogProps) {
  const isOffline = useIsOffline();
  const drivingMutation = useSetTestDate(slug);
  const learnersMutation = useSetLearnersTestDate(slug);
  const mutation = kind === 'learners' ? learnersMutation : drivingMutation;
  const texts = TEXTS[kind];
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [testDate, setTestDate] = useState('');
  const [clearDate, setClearDate] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setTestDate('');
      setClearDate(false);
      setError(undefined);
      setConfirmOpen(false);
    }
  }, [open]);

  async function submit(confirmed?: string[]) {
    if (!clearDate && !testDate) {
      setError(step ? `Choose the ${texts.field.toLowerCase()}.` : texts.required);
      return;
    }
    setError(undefined);
    try {
      const date = clearDate ? null : testDate;
      const learnersBody = { student_ids: studentIds, learners_test_date: date };
      const drivingBody = {
        student_ids: studentIds,
        test_date: date,
        ...(confirmed ? { confirm: confirmed } : {}),
      };
      const res =
        kind === 'learners'
          ? await sendWithKey(idemKeys.current, 'learners', learnersBody, (key) =>
              learnersMutation.mutateAsync({ body: learnersBody, idempotencyKey: key }),
            )
          : await sendWithKey(idemKeys.current, 'submit', drivingBody, (key) =>
              drivingMutation.mutateAsync({ body: drivingBody, idempotencyKey: key }),
            );
      setConfirmOpen(false);
      if (studentIds.length === 1) {
        // One student with no application number: nothing was saved (BR-STU-20).
        if (res.skipped.some((s) => s.reason === 'no_app_no')) {
          toast.error('Add the application number first. Use Edit.');
          return;
        }
        if (step) step.onSaved();
        else toast.success(clearDate ? texts.cleared : texts.saved);
      } else {
        toast.success(
          `${clearDate ? texts.clearedFor : texts.setFor} ${res.updated} students.${skippedLine(res.skipped)}`,
        );
      }
      onDone?.();
      onOpenChange(false);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'CONFIRM_REQUIRED' &&
        err.confirm?.some((c) => c.code === 'TEST_BEFORE_30_DAYS')
      ) {
        setConfirmOpen(true);
      } else if (err instanceof ApiError && err.code === 'VALIDATION') {
        setConfirmOpen(false);
        setError(texts.beforeEnrolment);
      } else {
        toast.error(texts.failed);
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
        title={step?.label ?? texts.title}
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
              {step ? 'Save step' : 'Save'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <DateField
            label={texts.field}
            disabled={clearDate}
            value={testDate}
            onChange={(v) => {
              setTestDate(v);
              if (error) setError(undefined);
            }}
            error={error}
          />
          {!step && (
            <Checkbox
              label={texts.clear}
              checked={clearDate}
              onCheckedChange={(checked) => {
                setClearDate(checked);
                if (checked && error) setError(undefined);
              }}
            />
          )}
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
