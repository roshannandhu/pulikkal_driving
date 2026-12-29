import {
  ApiError,
  GROUP_STEP_LABELS,
  type EpGrp12DryRunResponse,
  type EpGrp12RunResponse,
  type Group,
  type GroupStep,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { usePlaceWaiting } from '../api';

export interface PlaceWaitingDialogProps {
  slug: string;
  group: Group;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const LIST_LIMIT = 200;

/** The steps in the order of the step table of docs/09 SCR-STUDENTS. */
const STEP_ORDER: GroupStep[] = [
  'adding',
  'link_sent',
  'waiting_for_group',
  'limit_reached',
  'needs_staff',
  'in_group',
];

function isDryRun(res: EpGrp12DryRunResponse | EpGrp12RunResponse): res is EpGrp12DryRunResponse {
  return 'count' in res;
}

/**
 * "Place waiting students" (docs/09 SCR-GROUP-DETAIL, BR-GRP-15, EP-GRP-12, D-129). A dry run at once
 * lists the current students in no group whose gender is the group's; "Place" then does it for real, with
 * a new key. Staff press again for the rest when more than 200 wait.
 */
export function PlaceWaitingDialog({ slug, group, open, onOpenChange }: PlaceWaitingDialogProps) {
  const isOffline = useIsOffline();
  const mutation = usePlaceWaiting(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const startedRef = useRef(false);

  const [dry, setDry] = useState<EpGrp12DryRunResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      setDry(null);
      setError(null);
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    setLoading(true);
    const body = { dry_run: true };
    sendWithKey(idemKeys.current, `placeWaiting:${group.id}`, body, (key) =>
      mutation.mutateAsync({ id: group.id, dryRun: true, idempotencyKey: key }),
    )
      .then((res) => {
        if (isDryRun(res)) setDry(res);
      })
      .catch((err) => {
        setError(
          err instanceof ApiError && err.code === 'WRONG_STATUS'
            ? 'This group is archived.'
            : 'Could not check who is waiting. Try again.',
        );
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group.id]);

  async function handlePlace() {
    try {
      const body = { dry_run: false };
      const res = await sendWithKey(idemKeys.current, `placeWaiting:${group.id}`, body, (key) =>
        mutation.mutateAsync({ id: group.id, dryRun: false, idempotencyKey: key }),
      );
      if (isDryRun(res)) return;
      const clauses = STEP_ORDER.filter((step) => res.steps[step] > 0).map(
        (step) => `${res.steps[step]} ${GROUP_STEP_LABELS[step]}`,
      );
      const parts = [
        `${res.placed} placed in ${group.name}.`,
        clauses.length > 0 ? `${clauses.join(', ')}.` : null,
        res.remaining > 0
          ? `${res.remaining} more are waiting. Press Place waiting students again.`
          : null,
      ].filter((part): part is string => part !== null);
      toast.success(parts.join(' '));
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WRONG_STATUS') setError('This group is archived.');
      else toast.error('Could not place the students. Try again.');
    }
  }

  const count = dry?.count ?? 0;
  const listed = dry?.students.length ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Place waiting students · ${group.name}`}
      footer={
        dry !== null && count === 0 ? (
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        ) : (
          <>
            <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutation.isPending && dry !== null}
              disabled={isOffline || loading || dry === null || count === 0}
              onClick={() => void handlePlace()}
            >
              {`Place ${listed}`}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {loading ? (
          <div className="space-y-2">
            <Skeleton shape="text" />
            <p className="text-[13px] text-text-secondary">Checking…</p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {error}
          </div>
        ) : dry && count === 0 ? (
          <p className="text-[15px] font-semibold text-text">Nobody is waiting for this group.</p>
        ) : dry ? (
          <>
            <p className="text-[15px] font-semibold text-text">
              {count === 1 ? '1 student is' : `${count} students are`} in no group and{' '}
              {count === 1 ? 'matches' : 'match'} this group&apos;s gender. They will be added to{' '}
              {group.name}.
            </p>
            <ul className="max-h-[240px] space-y-1.5 overflow-y-auto rounded-md border border-border bg-subtle p-3 text-[13px]">
              {dry.students.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="tabular shrink-0 text-text-muted">{s.code}</span>
                  <span className="min-w-0 truncate text-text">{s.name}</span>
                </li>
              ))}
            </ul>
            {count > LIST_LIMIT && (
              <p className="text-[13px] text-text-secondary">
                and {count - LIST_LIMIT} more. Press the button again afterwards.
              </p>
            )}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
