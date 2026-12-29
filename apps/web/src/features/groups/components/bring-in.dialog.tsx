import {
  ApiError,
  type EpGrp13DryRunResponse,
  type EpGrp13RunResponse,
  type Group,
} from '@pulikkal/shared';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { formatEstimateLine } from '../../whatsapp/labels';
import { useBringIn } from '../api';
import { BRING_IN_SKIP_TEXT, bringInSkippedText } from '../labels';

export interface BringInDialogProps {
  slug: string;
  group: Group;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The texts of the errors this dialog meets (docs/09 SCR-GROUP-DETAIL, SCR-GROUPS). */
const ERROR_TEXT: Record<string, string> = {
  GROUP_NOT_READY: 'This group has no invite link. Paste one first.',
  WA_NO_SENDER: 'No WhatsApp number is linked to this branch. Ask the owner.',
  WRONG_STATUS: 'This group is archived.',
};

function isDryRun(res: EpGrp13DryRunResponse | EpGrp13RunResponse): res is EpGrp13DryRunResponse {
  return 'adds' in res;
}

/**
 * "Bring in {n} not joined" (docs/09 SCR-GROUP-DETAIL, BR-GRP-16, EP-GRP-13, D-129). A dry run at once
 * lists who will be added, who will be sent the link and who is left out; "Bring in" then sends the same
 * request for real, with a new key. The dialog stays mounted in the page, so the key of a body that has
 * no answer yet survives closing and opening it again (D-084).
 */
export function BringInDialog({ slug, group, open, onOpenChange }: BringInDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useBringIn(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const startedRef = useRef(false);

  const [dry, setDry] = useState<EpGrp13DryRunResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      setDry(null);
      setError(null);
      setShowSkipped(false);
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    setLoading(true);
    const body = { dry_run: true };
    sendWithKey(idemKeys.current, `bringIn:${group.id}`, body, (key) =>
      mutation.mutateAsync({ id: group.id, dryRun: true, idempotencyKey: key }),
    )
      .then((res) => {
        if (isDryRun(res)) setDry(res);
      })
      .catch((err) => {
        setError(
          (err instanceof ApiError ? ERROR_TEXT[err.code] : undefined) ??
            'Could not check who can be brought in. Try again.',
        );
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group.id]);

  async function handleBringIn() {
    try {
      const body = { dry_run: false };
      const res = await sendWithKey(idemKeys.current, `bringIn:${group.id}`, body, (key) =>
        mutation.mutateAsync({ id: group.id, dryRun: false, idempotencyKey: key }),
      );
      if (isDryRun(res)) return;
      const parts = [
        res.adds_queued > 0 ? `${res.adds_queued} being added on WhatsApp.` : null,
        res.links_queued > 0
          ? `${res.links_queued} ${res.links_queued === 1 ? 'link' : 'links'} queued.`
          : null,
        res.remaining > 0 ? `${res.remaining} more are waiting. Press Bring in again.` : null,
      ].filter((part): part is string => part !== null);
      if (parts.length > 0) toast.success(parts.join(' '));
      // What was left out stays on the screen until it is read, with the reason for each.
      if (res.skipped.length > 0) {
        toast.error(`${res.skipped.length} not brought in.`, bringInSkippedText(res.skipped));
      }
      onOpenChange(false);
    } catch (err) {
      const known = err instanceof ApiError ? ERROR_TEXT[err.code] : undefined;
      if (known) setError(known);
      else toast.error('Could not bring them in. Try again.');
    }
  }

  const count = dry ? dry.adds.length + dry.links.length : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Bring in · ${group.name}`}
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending && dry !== null}
            disabled={isOffline || loading || dry === null || count === 0}
            onClick={() => void handleBringIn()}
          >
            {`Bring in ${count}`}
          </Button>
        </>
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
        ) : dry ? (
          <>
            <div className="space-y-1">
              {dry.adds.length > 0 && (
                <p className="text-[15px] font-semibold text-text">
                  {dry.adds.length} will be added on WhatsApp.
                </p>
              )}
              {dry.links.length > 0 && (
                <p className="text-[15px] font-semibold text-text">
                  {dry.links.length} will be sent the link.
                </p>
              )}
              {count === 0 && (
                <p className="text-[15px] font-semibold text-text">Nobody can be brought in now.</p>
              )}
            </div>
            {!group.direct_add && (
              <p className="text-[13px] text-text-secondary">
                Direct adding is off for this number, so everyone is sent the link.
              </p>
            )}
            {count > 0 && (
              <p className="text-[13px] text-text-secondary">{formatEstimateLine(dry.estimate)}</p>
            )}

            {dry.skipped.length > 0 && (
              <div className="rounded-md border border-border bg-subtle p-3">
                <button
                  type="button"
                  onClick={() => setShowSkipped((prev) => !prev)}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between text-left text-[13px] font-semibold text-text md:min-h-0"
                >
                  <span>{dry.skipped.length} skipped</span>
                  {showSkipped ? (
                    <ChevronUp className="h-4 w-4 text-text-muted" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-text-muted" />
                  )}
                </button>
                {showSkipped && (
                  <ul className="mt-2 space-y-2 border-t border-border pt-2 text-[13px]">
                    {dry.skipped.map((item) => (
                      <li key={item.student.id}>
                        <p className="text-text">
                          {item.student.name} ({item.student.code})
                        </p>
                        <p className="text-text-muted">{BRING_IN_SKIP_TEXT[item.reason]}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {dry.remaining > 0 && (
              <p className="text-[13px] text-text-secondary">
                {dry.remaining} more are not included. Press the button again afterwards.
              </p>
            )}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
