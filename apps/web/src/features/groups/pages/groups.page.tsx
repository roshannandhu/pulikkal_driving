import { ApiError, type Group } from '@pulikkal/shared';
import { AlertCircle, Plus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { LaneDivider } from '../../../components/ui/LaneDivider';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useSettings } from '../../settings/api';
import { useCreateWaGroup, useGroups, useUpdateGroup } from '../api';
import { GroupTile } from '../components/GroupTile';
import { NewBatchDialog } from '../components/new-batch.dialog';
import { formatPeriodRange } from '../labels';

/**
 * SCR-GROUPS (docs/09 §5, P5-T10): Batch periods and their paired Boys and Girls WhatsApp groups.
 */
export function GroupsPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const isOffline = useIsOffline();
  const [searchParams, setSearchParams] = useSearchParams();
  const showArchived = searchParams.get('archived') === 'yes';

  const groupsQuery = useGroups(slug, showArchived);
  const settingsQuery = useSettings(slug);
  const createWaMutation = useCreateWaGroup(slug);
  const updateGroupMutation = useUpdateGroup(slug);

  const [newBatchOpen, setNewBatchOpen] = useState(false);
  const [busyGroupId, setBusyGroupId] = useState<number | null>(null);
  const [pasteTarget, setPasteTarget] = useState<Group | null>(null);
  const [inviteLink, setInviteLink] = useState('');
  const [linkError, setLinkError] = useState<string | undefined>(undefined);
  const [archiveTarget, setArchiveTarget] = useState<Group | null>(null);
  const [waErrorText, setWaErrorText] = useState<string | null>(null);

  const unplaced = groupsQuery.data?.unplaced ?? 0;
  const branchShortName = settingsQuery.data?.profile.short_name ?? slug;
  const namePattern =
    settingsQuery.data?.groups?.name_pattern ?? '{branch} {gender} {month} {year}';

  const periods = useMemo(() => {
    const items = groupsQuery.data?.items ?? [];
    const map = new Map<string, { key: string; start: string; end: string; groups: Group[] }>();
    for (const g of items) {
      const key = `${g.start_date}|${g.end_date}`;
      const existing = map.get(key);
      if (existing) existing.groups.push(g);
      else map.set(key, { key, start: g.start_date, end: g.end_date, groups: [g] });
    }
    return [...map.values()].map((p) => ({
      ...p,
      groups: [...p.groups].sort((a, b) => (a.gender === 'male' ? -1 : b.gender === 'male' ? 1 : 0)),
    }));
  }, [groupsQuery.data?.items]);

  function setShowArchived(checked: boolean) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (checked) next.set('archived', 'yes');
        else next.delete('archived');
        return next;
      },
      { replace: true },
    );
  }

  async function handleCreateWa(group: Group) {
    setWaErrorText(null);
    setBusyGroupId(group.id);
    try {
      await createWaMutation.mutateAsync(group.id);
      toast.success('Creating WhatsApp group…');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WA_NO_SENDER') {
        setWaErrorText(
          'No WhatsApp number is linked to this branch. Ask the owner, or paste a link from a group made on the phone.',
        );
      } else {
        toast.error('Could not start WhatsApp group creation. Try again.');
      }
    } finally {
      setBusyGroupId(null);
    }
  }

  async function handleCopyLink(group: Group) {
    if (!group.invite_link) return;
    try {
      await navigator.clipboard.writeText(group.invite_link);
      toast.success('Link copied.');
    } catch {
      toast.error('Could not copy link.');
    }
  }

  function openPasteDialog(group: Group) {
    setPasteTarget(group);
    setInviteLink(group.invite_link ?? '');
    setLinkError(undefined);
  }

  async function handleSaveLink() {
    if (!pasteTarget) return;
    const trimmed = inviteLink.trim();
    if (!trimmed.startsWith('https://chat.whatsapp.com/')) {
      setLinkError('Paste a WhatsApp group link. It starts with https://chat.whatsapp.com/');
      return;
    }
    setLinkError(undefined);
    try {
      const res = await updateGroupMutation.mutateAsync({
        id: pasteTarget.id,
        body: { invite_link: trimmed },
      });
      // BR-GRP-04, D-103: the members waiting for this group are brought into it now.
      toast.success(
        res.brought_in > 0
          ? `Link saved. ${res.brought_in} ${res.brought_in === 1 ? 'student is' : 'students are'} being brought into the group.`
          : 'Link saved.',
      );
      setPasteTarget(null);
    } catch {
      toast.error('Could not save the link. Try again.');
    }
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    try {
      await updateGroupMutation.mutateAsync({
        id: archiveTarget.id,
        body: { archived: true },
      });
      toast.success('Group archived.');
      setArchiveTarget(null);
    } catch {
      toast.error('Could not archive this group. Try again.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Groups
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <Checkbox
            label="Show archived"
            checked={showArchived}
            onCheckedChange={setShowArchived}
          />
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            disabled={isOffline}
            onClick={() => setNewBatchOpen(true)}
          >
            New batch period
          </Button>
        </div>
      </div>

      {waErrorText && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-sm border border-red-border bg-red-soft px-3.5 py-2.5 text-[13px] font-medium text-danger-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{waErrorText}</span>
        </div>
      )}

      {unplaced > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning-border bg-warning-soft px-4 py-3 text-[13px] text-warning-text">
          <p className="font-medium">
            {unplaced} {unplaced === 1 ? 'student' : 'students'} passed the learner&apos;s test but{' '}
            {unplaced === 1 ? 'is' : 'are'} in no group.
          </p>
          <Link
            to={`/b/${slug}/students?learners=passed&group_id=none`}
            className="inline-flex min-h-[44px] items-center font-semibold underline md:min-h-0"
          >
            Show them
          </Link>
        </div>
      )}

      {groupsQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
        </div>
      ) : groupsQuery.isError ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          message="Could not load groups."
          primaryAction={{ label: 'Try again', onClick: () => void groupsQuery.refetch() }}
        />
      ) : periods.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              message="No batch period yet. Create one: for the Boys group and for the Girls group the software makes the group on WhatsApp, or you paste the link of an existing one."
              primaryAction={{
                label: 'New batch period',
                onClick: () => setNewBatchOpen(true),
              }}
            />
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-5">
          {periods.map((period, idx) => (
            <div key={period.key} className="space-y-5">
              {idx > 0 && <LaneDivider />}
              <Card>
                <CardHeader>
                  <CardTitle as="h2">{formatPeriodRange(period.start, period.end)}</CardTitle>
                </CardHeader>
                <CardBody>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {period.groups.map((group) => (
                      <GroupTile
                        key={group.id}
                        group={group}
                        busy={busyGroupId === group.id}
                        offline={isOffline}
                        onOpen={(g) => navigate(`/b/${slug}/groups/${g.id}`)}
                        onCreateWa={(g) => void handleCreateWa(g)}
                        onPasteLink={openPasteDialog}
                        onCopyLink={(g) => void handleCopyLink(g)}
                        onArchive={setArchiveTarget}
                      />
                    ))}
                  </div>
                </CardBody>
              </Card>
            </div>
          ))}
        </div>
      )}

      <NewBatchDialog
        slug={slug}
        branchShortName={branchShortName}
        namePattern={namePattern}
        open={newBatchOpen}
        onOpenChange={setNewBatchOpen}
        onOpenGroup={(g) => navigate(`/b/${slug}/groups/${g.id}`)}
      />

      <Dialog
        open={Boolean(pasteTarget)}
        onOpenChange={(open) => {
          if (!open) setPasteTarget(null);
        }}
        size="sm"
        title="Paste invite link"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={updateGroupMutation.isPending}
              onClick={() => setPasteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={updateGroupMutation.isPending}
              disabled={isOffline}
              onClick={() => void handleSaveLink()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label="WhatsApp invite link"
            placeholder="https://chat.whatsapp.com/..."
            value={inviteLink}
            onChange={(e) => {
              setInviteLink(e.target.value);
              if (linkError) setLinkError(undefined);
            }}
            error={linkError}
          />
          <p className="text-[13px] text-text-secondary">
            Students waiting for this group are brought into it now.
          </p>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        title={archiveTarget ? `Archive ${archiveTarget.name}?` : 'Archive group?'}
        consequence="Archived groups are hidden and get no new students."
        confirmLabel="Archive"
        confirmVariant="danger-outline"
        loading={updateGroupMutation.isPending}
        onConfirm={() => void confirmArchive()}
      />
    </div>
  );
}
