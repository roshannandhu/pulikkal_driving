import { todayIST, type LearnersPassedResponse } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { formatEstimateLine } from '../../whatsapp/labels';
import { useMarkLearnersPassed } from '../api';

export interface LearnersPassedDialogProps {
  slug: string;
  studentIds: number[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

export function LearnersPassedDialog({
  slug,
  studentIds,
  open,
  onOpenChange,
  onDone,
}: LearnersPassedDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useMarkLearnersPassed(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const today = todayIST();

  const [passedOn, setPassedOn] = useState(today);
  const [error, setError] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<LearnersPassedResponse | null>(null);

  useEffect(() => {
    if (open) {
      idemKeys.current.clear();
      setPassedOn(todayIST());
      setError(undefined);
      setResult(null);
    }
  }, [open]);

  async function handleSave() {
    if (!passedOn || passedOn > todayIST()) {
      setError('Choose the date the students passed (not after today).');
      return;
    }
    setError(undefined);
    try {
      const res = await sendWithKey(idemKeys.current, 'submit', (key) =>
        mutation.mutateAsync({
          body: { student_ids: studentIds, passed_on: passedOn },
          idempotencyKey: key,
        }),
      );
      setResult(res);
      toast.success('Marked as passed.');
      onDone?.();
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
          {result.placed.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-text">Placed in a group</h3>
              <ul className="space-y-1 rounded-md border border-border bg-subtle p-3 text-[13px]">
                {result.placed.map((p) => (
                  <li
                    key={p.student.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-medium text-text">
                      {p.student.name} ({p.student.code})
                    </span>
                    <span className="text-text-secondary">→ {p.group.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.unplaced.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-text">Not placed</h3>
              <ul className="space-y-1 rounded-md border border-warning-border bg-warning-soft p-3 text-[13px] text-warning-text">
                {result.unplaced.map((u) => (
                  <li
                    key={u.student.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-medium">
                      {u.student.name} ({u.student.code})
                    </span>
                    <span>
                      {u.reason === 'no_group'
                        ? 'No batch period covers this date. Create one under Groups.'
                        : 'Gender is missing, so no group was chosen.'}
                    </span>
                  </li>
                ))}
              </ul>
              {result.unplaced.some((u) => u.reason === 'no_group') && (
                <Link
                  to={`/b/${slug}/groups`}
                  onClick={() => onOpenChange(false)}
                  className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-red underline md:min-h-0"
                >
                  Create a batch period
                </Link>
              )}
            </div>
          )}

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
                      {s.reason === 'already_passed' ? 'Already marked as passed' : 'Archived'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-md border border-border bg-surface p-3">
            <p className="font-semibold text-text">{result.invites.queued} invite links queued</p>
            {result.invites.queued > 0 && (
              <p className="mt-0.5 text-[13px] text-text-secondary">
                {formatEstimateLine(result.invites.estimate)}
              </p>
            )}
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Mark learner's test passed"
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={isOffline || studentIds.length === 0}
            onClick={() => void handleSave()}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-[13px] text-text-secondary">
          {studentIds.length} {studentIds.length === 1 ? 'student' : 'students'} will be marked as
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
