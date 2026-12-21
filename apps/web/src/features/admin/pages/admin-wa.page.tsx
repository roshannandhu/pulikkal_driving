import type { Sender } from '@pulikkal/shared';
import { MessageSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import {
  useAdminBranches,
  useAdminSenders,
  useAssignBranchSender,
  useCreateSender,
  usePauseAllSenders,
} from '../api';
import { LinkSenderDialog } from '../components/link-sender.dialog';
import { SenderCard } from '../components/SenderCard';
import { SenderLimitsDialog } from '../components/sender-limits.dialog';

function formatClockFromIso(iso: string | null): string {
  if (!iso) return 'unknown time';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown time';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });
}

/**
 * SCR-ADMIN-WA (docs/09 §5, P4-T15): Owner console for WhatsApp numbers, linking, limits and branch assignment.
 */
export function AdminWaPage() {
  const isOffline = useIsOffline();
  const sendersQuery = useAdminSenders(15_000);
  const branchesQuery = useAdminBranches();
  const createMutation = useCreateSender();
  const pauseAllMutation = usePauseAllSenders();
  const assignBranchMutation = useAssignBranchSender();

  const [addOpen, setAddOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newLabelError, setNewLabelError] = useState<string | undefined>(undefined);
  const [linkTarget, setLinkTarget] = useState<Sender | null>(null);
  const [limitsTarget, setLimitsTarget] = useState<Sender | null>(null);
  const [pauseAllPending, setPauseAllPending] = useState<boolean | null>(null);

  const senders = sendersQuery.data?.items ?? [];
  const gateway = sendersQuery.data?.gateway;
  const gatewayOnline = gateway?.online ?? true;
  const branches = branchesQuery.data?.items ?? [];
  const allPaused = senders.length > 0 && senders.every((s) => s.paused);

  async function handleCreateSender() {
    const trimmed = newLabel.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setNewLabelError('Enter a name for this number (2 to 40 characters).');
      return;
    }
    setNewLabelError(undefined);
    try {
      const created = await createMutation.mutateAsync({ label: trimmed });
      setAddOpen(false);
      setNewLabel('');
      setLinkTarget(created);
    } catch {
      toast.error('Could not add this number. Try again.');
    }
  }

  async function confirmPauseAll() {
    if (pauseAllPending === null) return;
    try {
      await pauseAllMutation.mutateAsync(pauseAllPending);
      toast.success(
        pauseAllPending
          ? 'All WhatsApp sending paused.'
          : 'Manually paused numbers resumed.',
      );
    } catch {
      toast.error('Could not update pause state. Try again.');
    } finally {
      setPauseAllPending(null);
    }
  }

  async function handleAssignBranch(branchId: number, branchName: string, senderIdStr: string) {
    const nextSenderId = senderIdStr ? Number(senderIdStr) : null;
    try {
      await assignBranchMutation.mutateAsync({
        branchId,
        body: { wa_sender_id: nextSenderId },
      });
      const label =
        senders.find((s) => s.id === nextSenderId)?.label ?? 'no number';
      toast.success(
        nextSenderId
          ? `Messages for ${branchName} now go from ${label}.`
          : `Unassigned WhatsApp number for ${branchName}.`,
      );
    } catch {
      toast.error('Could not change the number for this branch. Try again.');
    }
  }

  const senderOptions = [
    { value: '', label: 'Not assigned' },
    ...senders.map((s) => ({ value: String(s.id), label: s.label })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            WhatsApp numbers
          </h1>
          {gateway && (
            <Badge tone={gateway.online ? 'whatsapp' : 'danger'} dot>
              {gateway.online
                ? 'WhatsApp server online'
                : `WhatsApp server offline since ${formatClockFromIso(gateway.last_pull_at)}`}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {senders.length > 0 && (
            <Switch
              label="Pause all WhatsApp sending"
              checked={allPaused}
              disabled={isOffline || pauseAllMutation.isPending}
              onCheckedChange={(checked) => setPauseAllPending(checked)}
            />
          )}
          <Button
            variant="primary"
            disabled={isOffline}
            icon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setNewLabel('');
              setNewLabelError(undefined);
              setAddOpen(true);
            }}
          >
            Add number
          </Button>
        </div>
      </div>

      {sendersQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
        </div>
      ) : sendersQuery.isError ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          message="Could not load WhatsApp numbers."
          primaryAction={{ label: 'Try again', onClick: () => void sendersQuery.refetch() }}
        />
      ) : senders.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          message="No WhatsApp number yet. Add one and link it by scanning a QR code."
          primaryAction={{
            label: 'Add number',
            icon: <Plus className="h-4 w-4" />,
            onClick: () => {
              setNewLabel('');
              setNewLabelError(undefined);
              setAddOpen(true);
            },
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {senders.map((sender) => (
            <SenderCard
              key={sender.id}
              sender={sender}
              onOpenLink={(s) => setLinkTarget(s)}
              onOpenLimits={(s) => setLimitsTarget(s)}
            />
          ))}
        </div>
      )}

      {branches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle as="h2">Which branch uses which number</CardTitle>
          </CardHeader>
          <CardBody className="divide-y divide-border">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-text">{branch.name}</p>
                  <p className="tabular text-[12px] text-text-muted">{branch.code_prefix}</p>
                </div>
                <Select
                  aria-label={`WhatsApp number for ${branch.name}`}
                  value={branch.wa_sender_id ? String(branch.wa_sender_id) : ''}
                  disabled={isOffline || assignBranchMutation.isPending}
                  options={senderOptions}
                  onChange={(v) => void handleAssignBranch(branch.id, branch.name, v)}
                  wrapperClassName="sm:w-[240px]"
                />
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <Dialog
        open={addOpen}
        onOpenChange={setAddOpen}
        size="sm"
        title="Add number"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={createMutation.isPending}
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              disabled={isOffline}
              onClick={() => void handleCreateSender()}
            >
              Save
            </Button>
          </>
        }
      >
        <Input
          label="Label"
          required
          placeholder="Office SIM"
          maxLength={40}
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          error={newLabelError}
        />
      </Dialog>

      <LinkSenderDialog
        open={Boolean(linkTarget)}
        onOpenChange={(open) => {
          if (!open) setLinkTarget(null);
        }}
        sender={linkTarget}
        gatewayOnline={gatewayOnline}
      />

      <SenderLimitsDialog
        open={Boolean(limitsTarget)}
        onOpenChange={(open) => {
          if (!open) setLimitsTarget(null);
        }}
        sender={limitsTarget}
      />

      <ConfirmDialog
        open={pauseAllPending !== null}
        onOpenChange={(open) => {
          if (!open) setPauseAllPending(null);
        }}
        title={pauseAllPending ? 'Pause all WhatsApp sending?' : 'Resume WhatsApp sending?'}
        consequence={
          pauseAllPending
            ? 'Every WhatsApp number will stop sending until resumed.'
            : 'Numbers paused by you will resume sending. Numbers paused for failures stay paused.'
        }
        confirmLabel={pauseAllPending ? 'Pause all' : 'Resume'}
        loading={pauseAllMutation.isPending}
        onConfirm={() => void confirmPauseAll()}
      />
    </div>
  );
}
