import { ApiError, type Group, type Queued } from '@pulikkal/shared';
import { ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { formatEstimateLine, formatSkipReason } from '../../whatsapp/labels';
import { useSendGroupInvites } from '../api';

export interface SendLinkDialogProps {
  slug: string;
  group: Group;
  /** The students chosen by hand; the link goes to nobody else (BR-GRP-04, D-096). */
  students: { id: number; name: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent?: () => void;
}

const NOT_READY_TEXT =
  'The WhatsApp group is not ready. Create it on WhatsApp or paste an invite link first.';

/**
 * "Send link" (docs/09 SCR-GROUP-DETAIL, EP-GRP-08): the group's invite link goes only to the students
 * staff chose, never automatically. Step 1 is a dry run with the count, the skipped ones and the
 * estimate; step 2 sends with one idempotency key.
 */
export function SendLinkDialog({
  slug,
  group,
  students,
  open,
  onOpenChange,
  onSent,
}: SendLinkDialogProps) {
  const isOffline = useIsOffline();
  const sendMutation = useSendGroupInvites(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const dryRunStartedRef = useRef(false);

  const [dryRunResult, setDryRunResult] = useState<Queued | null>(null);
  const [dryRunError, setDryRunError] = useState<string | null>(null);
  const [loadingDryRun, setLoadingDryRun] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);

  const studentIds = students.map((s) => s.id);
  const idsKey = studentIds.join(',');

  useEffect(() => {
    if (!open) {
      dryRunStartedRef.current = false;
      setDryRunResult(null);
      setDryRunError(null);
      setShowSkipped(false);
      return;
    }
    if (dryRunStartedRef.current || studentIds.length === 0) return;
    dryRunStartedRef.current = true;

    setLoadingDryRun(true);
    setDryRunError(null);
    const body = { student_ids: studentIds, dry_run: true };
    sendWithKey(idemKeys.current, 'dryRun:' + group.id, body, (key) =>
      sendMutation.mutateAsync({ id: group.id, body, idempotencyKey: key }),
    )
      .then((res) => setDryRunResult(res))
      .catch((err) => {
        setDryRunError(
          err instanceof ApiError && err.code === 'GROUP_NOT_READY'
            ? NOT_READY_TEXT
            : 'Could not check who will get the link. Try again.',
        );
      })
      .finally(() => setLoadingDryRun(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group.id, idsKey]);

  async function handleConfirmSend() {
    if (!dryRunResult) return;
    try {
      const body = { student_ids: studentIds, dry_run: false };
      const res = await sendWithKey(idemKeys.current, 'send:' + group.id, body, (key) =>
        sendMutation.mutateAsync({ id: group.id, body, idempotencyKey: key }),
      );
      if (students.length === 1) {
        toast.success(
          res.queued > 0
            ? `Link queued for ${students[0]!.name}.`
            : `${students[0]!.name} was already sent a link today.`,
        );
      } else {
        toast.success(`${res.queued} ${res.queued === 1 ? 'link' : 'links'} queued.`);
      }
      onSent?.();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GROUP_NOT_READY') {
        setDryRunError(NOT_READY_TEXT);
      } else {
        toast.error('Could not queue the links. Try again.');
      }
    }
  }

  const count = dryRunResult?.estimate.count ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Send link · ${group.name}`}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={sendMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="whatsapp"
            icon={<MessageSquare className="h-4 w-4" />}
            loading={sendMutation.isPending && Boolean(dryRunResult)}
            disabled={isOffline || loadingDryRun || !dryRunResult || count === 0}
            onClick={() => void handleConfirmSend()}
          >
            {`Send ${count} ${count === 1 ? 'link' : 'links'}`}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {loadingDryRun ? (
          <Skeleton shape="text" />
        ) : dryRunError ? (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {dryRunError}
          </div>
        ) : dryRunResult ? (
          <>
            <p className="text-[15px] font-semibold text-text">
              {count} {count === 1 ? 'link' : 'links'} will be sent.
            </p>
            <p className="text-[13px] text-text-secondary">
              {formatEstimateLine(dryRunResult.estimate)}
            </p>

            {dryRunResult.skipped.length > 0 && (
              <div className="rounded-md border border-border bg-subtle p-3">
                <button
                  type="button"
                  onClick={() => setShowSkipped((prev) => !prev)}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between text-left text-[13px] font-semibold text-text md:min-h-0"
                >
                  <span>{dryRunResult.skipped.length} skipped</span>
                  {showSkipped ? (
                    <ChevronUp className="h-4 w-4 text-text-muted" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-text-muted" />
                  )}
                </button>
                {showSkipped && (
                  <ul className="mt-2 space-y-1.5 border-t border-border pt-2 text-[13px]">
                    {dryRunResult.skipped.map((item) => (
                      <li key={item.student.id} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-text">
                          {item.student.name} ({item.student.code})
                        </span>
                        <span className="shrink-0 text-text-muted">
                          {item.reason === 'already_today'
                            ? 'Already sent a link today'
                            : formatSkipReason(item.reason)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
