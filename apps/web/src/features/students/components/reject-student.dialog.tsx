import { ApiError, type PendingStudent } from '@pulikkal/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { queryKeys } from '../../../lib/query-keys';
import { useRejectPendingStudent } from '../api';

export const ALREADY_DECIDED = 'Someone has already decided this one.';

/**
 * "Reject student" of SCR-DASH (docs/09, D-136, BR-STU-23): a student an instructor added is rejected with a
 * reason; nothing is saved and the student is not told.
 */
export function RejectStudentDialog({
  slug,
  target,
  onOpenChange,
  onDone,
}: {
  slug: string;
  target: PendingStudent | null;
  onOpenChange: (open: boolean) => void;
  /** After a definite answer (rejected, or already decided), e.g. to close the approve form too. */
  onDone?: () => void;
}) {
  const isOffline = useIsOffline();
  const mutation = useRejectPendingStudent(slug);
  const queryClient = useQueryClient();
  // One key for the request, kept until a definite answer (D-084).
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setReason('');
      setReasonError(null);
    }
  }, [target]);

  async function reject() {
    if (!target) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5 || trimmed.length > 200) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }
    const body = { reason: trimmed };
    try {
      await sendWithKey(idemKeys.current, `reject-student:${target.id}`, body, (key) =>
        mutation.mutateAsync({ id: target.id, body, idempotencyKey: key }),
      );
      toast.success('Rejected.');
      onOpenChange(false);
      onDone?.();
    } catch (err) {
      if (!(err instanceof ApiError)) {
        toast.error('Not saved. Check the internet and try again.');
        return;
      }
      if (err.code === 'WRONG_STATUS' || err.code === 'NOT_FOUND') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).pendingStudents });
        onOpenChange(false);
        onDone?.();
      }
      handleApiError(err, {
        ruleMessages: { WRONG_STATUS: ALREADY_DECIDED, NOT_FOUND: ALREADY_DECIDED },
        onRuleError: (msg) => toast.error(msg),
        onFieldErrors: (fields) =>
          setReasonError(fields.reason ?? Object.values(fields)[0] ?? null),
      });
    }
  }

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={onOpenChange}
      size="sm"
      dirty={reason.trim().length > 0}
      title={target ? `Reject ${target.form.name}?` : 'Reject student'}
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
            Go back
          </Button>
          <Button
            variant="danger-outline"
            loading={mutation.isPending}
            disabled={isOffline}
            onClick={() => void reject()}
          >
            Reject
          </Button>
        </>
      }
    >
      {target && (
        <div className="space-y-4">
          <Textarea
            label="Reason"
            required
            rows={3}
            maxLength={200}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError(null);
            }}
            error={reasonError ?? undefined}
          />
          <p className="text-[13px] text-text-secondary">
            Nothing is saved and {target.form.name} is not told. {target.instructor.name} will be
            told it was rejected.
          </p>
        </div>
      )}
    </Dialog>
  );
}
