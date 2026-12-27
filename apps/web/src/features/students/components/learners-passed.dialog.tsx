import {
  todayIST,
  type LearnersPassedRequest,
  type LearnersPassedResponse,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useMarkLearnersPassed } from '../api';

/** The pass does not touch groups (D-113), so the dialog needs only the IDs. */
export interface PassedStudent {
  id: number;
}

export interface LearnersPassedDialogProps {
  slug: string;
  students: PassedStudent[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
  /**
   * D-116: the dialog saves a licence step of one student. The title is the step's name, the button
   * reads "Save step", and when the pass is saved the dialog closes and the caller shows the message
   * (with Undo) in `onSaved`. A skipped student still gets the result screen, which says why.
   */
  step?: { label: string; onSaved: () => void };
}

/**
 * "Mark learner's test passed" (docs/09 SCR-STUDENTS, BR-STU-11, D-113). The pass does not touch groups:
 * the result says how many were marked and which were skipped.
 */
export function LearnersPassedDialog({
  slug,
  students,
  open,
  onOpenChange,
  onDone,
  step,
}: LearnersPassedDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useMarkLearnersPassed(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const today = todayIST();

  const [passedOn, setPassedOn] = useState(today);
  const [error, setError] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<LearnersPassedResponse | null>(null);

  const dateOk = Boolean(passedOn) && passedOn <= today;

  useEffect(() => {
    if (open) {
      setPassedOn(todayIST());
      setError(undefined);
      setResult(null);
    }
  }, [open]);

  async function handleSave() {
    if (!dateOk) {
      setError('Choose the date the students passed (not after today).');
      return;
    }
    setError(undefined);
    try {
      const body: LearnersPassedRequest = {
        student_ids: students.map((s) => s.id),
        passed_on: passedOn,
      };
      const res = await sendWithKey(idemKeys.current, 'submit', body, (key) =>
        mutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      // The result dialog confirms the save ("2 marked as passed"); a toast would cover its list on a phone.
      onDone?.();
      if (step && res.skipped.length === 0) {
        step.onSaved();
        onOpenChange(false);
        return;
      }
      setResult(res);
    } catch {
      toast.error("Could not mark learner's test passed. Try again.");
    }
  }

  if (result) {
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title={`${result.updated} marked as passed`}
        footer={
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        }
      >
        <div className="space-y-4 text-[14px]">
          {result.skipped.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-text">Skipped</h3>
              <ul className="space-y-1 rounded-md border border-border bg-subtle p-3 text-[13px] text-text-secondary">
                {result.skipped.map((s) => (
                  <li
                    key={s.student.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      {s.student.name} ({s.student.code})
                    </span>
                    <span>
                      {s.reason === 'already_passed'
                        ? 'Already marked as passed'
                        : s.reason === 'no_licence'
                          ? 'Learning only: no licence'
                          : s.reason === 'no_app_no'
                            ? 'No application number'
                            : 'Archived'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={step?.label ?? "Mark learner's test passed"}
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={isOffline || students.length === 0}
            onClick={() => void handleSave()}
          >
            {step ? 'Save step' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] text-text-secondary">
          {students.length} {students.length === 1 ? 'student' : 'students'} will be marked as
          having passed the learner&apos;s test.
        </p>
        <DateField
          label="Date passed"
          required
          max={today}
          value={passedOn}
          onChange={(v) => {
            setPassedOn(v);
            if (error) setError(undefined);
          }}
          error={error}
        />
      </div>
    </Dialog>
  );
}
