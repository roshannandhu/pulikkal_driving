import { ApiError, directAddsLine, formatPhoneDisplay, todayIST, type Sender } from '@pulikkal/shared';
import { Link2, LogOut, Pause, Play, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { SENDER_STATUS_BADGE, type BadgeDescriptor } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Input } from '../../../components/ui/Input';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useDeleteSender, useLogoutSender, useUpdateSender } from '../api';

export function formatPausedReason(reason: string | null): string {
  if (reason === 'failures') return 'Paused after failures';
  if (reason === 'logged_out') return 'Paused: logged out';
  return 'Paused by you';
}

/** IST "19:41" for today, else "31 Dec, 19:41" (D-146). */
export function formatSinceIST(iso: string | null, nowMs: number = Date.now()): string {
  if (!iso) return 'unknown time';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown time';
  const time = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });
  if (todayIST(d) === todayIST(nowMs)) return time;
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  return `${day}, ${time}`;
}

/**
 * The status badge of a number. While the gateway is offline the stored status is only as new as
 * its last pull, so the badge says when it was last checked instead (D-146).
 */
export function senderStatusBadge(sender: Sender, gatewayOnline: boolean): BadgeDescriptor {
  if (!gatewayOnline) {
    return { label: `Not checked since ${formatSinceIST(sender.last_seen_at)}`, tone: 'neutral' };
  }
  return (
    SENDER_STATUS_BADGE[sender.status as keyof typeof SENDER_STATUS_BADGE] ??
    SENDER_STATUS_BADGE.unlinked
  );
}

export interface SenderCardProps {
  sender: Sender;
  /** False while the WhatsApp server has not pulled recently (EP-ADM-10 `gateway.online`). */
  gatewayOnline?: boolean;
  onOpenLink: (sender: Sender) => void;
  onOpenLimits: (sender: Sender) => void;
}

/**
 * Sender card for SCR-ADMIN-WA (docs/09 §5).
 */
export function SenderCard({ sender, gatewayOnline = true, onOpenLink, onOpenLimits }: SenderCardProps) {
  const isOffline = useIsOffline();
  const updateMutation = useUpdateSender();
  const logoutMutation = useLogoutSender();
  const deleteMutation = useDeleteSender();

  const [label, setLabel] = useState(sender.label);
  const [labelError, setLabelError] = useState<string | undefined>(undefined);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setLabel(sender.label);
  }, [sender.label]);

  const statusBadge = senderStatusBadge(sender, gatewayOnline);

  async function saveLabel() {
    const trimmed = label.trim();
    if (trimmed === sender.label) {
      setLabelError(undefined);
      return;
    }
    if (trimmed.length < 2 || trimmed.length > 40) {
      setLabelError('Enter a name for this number (2 to 40 characters).');
      return;
    }
    setLabelError(undefined);
    try {
      await updateMutation.mutateAsync({ id: sender.id, body: { label: trimmed } });
      toast.success('Saved.');
    } catch {
      toast.error('Could not save the name. Try again.');
      setLabel(sender.label);
    }
  }

  async function handleTogglePause() {
    try {
      const nextPaused = !sender.paused;
      await updateMutation.mutateAsync({ id: sender.id, body: { paused: nextPaused } });
      if (!nextPaused) {
        toast.success('Sending resumed. The failure count was reset.');
      } else {
        toast.success('Sending paused.');
      }
    } catch {
      toast.error('Could not update pause state. Try again.');
    }
  }

  async function handleLogout() {
    try {
      await logoutMutation.mutateAsync(sender.id);
      setLogoutOpen(false);
      // D-146: the gateway does the log-out; until then the card shows "Logging out…".
      toast.success('Log-out requested.');
    } catch {
      toast.error('Could not log out this number. Try again.');
    }
  }

  async function handleDelete() {
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync(sender.id);
      setDeleteOpen(false);
      toast.success('Number deleted.');
    } catch (err) {
      setDeleteOpen(false);
      if (err instanceof ApiError && err.code === 'SENDER_IN_USE') {
        setDeleteError(
          'This number is assigned to a branch. Choose another number for that branch first.',
        );
      } else {
        toast.error('Could not delete this number. Try again.');
      }
    }
  }

  const isLinked = sender.status === 'connected' || sender.status === 'disconnected';

  return (
    <Card className="flex flex-col">
      <CardBody className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Input
              aria-label={`Label for ${sender.label}`}
              value={label}
              disabled={isOffline}
              error={labelError}
              onChange={(e) => setLabel(e.target.value)}
              onBlur={() => void saveLabel()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              className="font-semibold"
            />
            <p className="tabular mt-1.5 text-[13px] text-text-secondary">
              {sender.phone ? formatPhoneDisplay(sender.phone) : 'No phone linked yet'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={statusBadge.tone} dot>
              {statusBadge.label}
            </Badge>
            {sender.desired === 'logout' && <Badge tone="neutral">Logging out…</Badge>}
            {sender.paused && (
              <Badge tone={SENDER_STATUS_BADGE.paused.tone}>
                {formatPausedReason(sender.paused_reason)}
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-text-muted">
          <span className="font-semibold text-text-secondary">Used by:</span>
          {sender.branches.length === 0 ? (
            <span>No branch assigned</span>
          ) : (
            sender.branches.map((b) => (
              <Badge key={b.id} tone="neutral">
                {b.name}
              </Badge>
            ))
          )}
        </div>

        <div className="space-y-3 rounded-sm border border-border bg-subtle p-3">
          <ProgressBar
            label={`This hour ${sender.sent_this_hour} of ${sender.per_hour}`}
            value={sender.sent_this_hour}
            max={sender.per_hour}
            variant="usage"
          />
          <ProgressBar
            label={`Today ${sender.sent_today} of ${sender.per_day}`}
            value={sender.sent_today}
            max={sender.per_day}
            variant="usage"
          />
          {/* Students this number added to groups itself today (BR-WA-52, D-103). */}
          <p className="tabular text-[13px] font-medium text-text-secondary">{directAddsLine(sender)}</p>
        </div>

        {sender.last_error && (
          <p className="text-[12px] font-medium text-danger-text">{sender.last_error}</p>
        )}

        {deleteError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {deleteError}
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button
            variant="primary"
            size="sm"
            disabled={isOffline}
            icon={<Link2 className="h-4 w-4" />}
            onClick={() => onOpenLink(sender)}
          >
            {isLinked ? 'Link again' : 'Link'}
          </Button>
          {isLinked && (
            <Button
              variant="danger-outline"
              size="sm"
              disabled={isOffline}
              loading={logoutMutation.isPending}
              icon={<LogOut className="h-4 w-4" />}
              onClick={() => setLogoutOpen(true)}
            >
              Log out
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline}
            loading={updateMutation.isPending}
            icon={sender.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            onClick={() => void handleTogglePause()}
          >
            {sender.paused ? 'Resume' : 'Pause'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline}
            icon={<SlidersHorizontal className="h-4 w-4" />}
            onClick={() => onOpenLimits(sender)}
          >
            Limits
          </Button>
          <Button
            variant="danger-outline"
            size="sm"
            disabled={isOffline}
            loading={deleteMutation.isPending}
            icon={<Trash2 className="h-4 w-4" />}
            onClick={() => setDeleteOpen(true)}
          >
            Delete
          </Button>
        </div>
      </CardBody>

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title={`Log out ${sender.label}?`}
        consequence="Messages will stop until a number is linked again."
        confirmLabel="Log out"
        confirmVariant="danger-outline"
        loading={logoutMutation.isPending}
        onConfirm={() => void handleLogout()}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${sender.label}?`}
        consequence="This removes the number from the list. Any branch using it must be switched first."
        confirmLabel="Delete"
        confirmVariant="danger-outline"
        loading={deleteMutation.isPending}
        onConfirm={() => void handleDelete()}
      />
    </Card>
  );
}
