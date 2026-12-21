import { ApiError, formatDate, type GroupMember } from '@pulikkal/shared';
import { ArrowLeft, Copy, MessageSquare, Pencil, UserPlus, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { GROUP_STATUS_BADGE, OTHER_LABEL_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import {
  useAddGroupMembers,
  useGroupDetail,
  useGroups,
  useRemoveGroupMember,
  useSendGroupInvites,
  useUpdateGroup,
} from '../api';
import { AddStudentsDialog } from '../components/add-students.dialog';
import { SendInvitesDialog } from '../components/send-invites.dialog';
import { formatPeriodRange } from '../labels';

/**
 * SCR-GROUP-DETAIL (docs/09 §5, P5-T10): Members of one batch group, invites, move, remove, edit.
 * "Post in group" is added in step F11-S14.
 */
export function GroupDetailPage() {
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const { slug = '', id = '' } = useParams<{ slug: string; id: string }>();
  const navigate = useNavigate();
  const groupId = /^[1-9]\d*$/.test(id) ? Number(id) : null;
  const isOffline = useIsOffline();

  const detailQuery = useGroupDetail(slug, groupId);
  const groupsQuery = useGroups(slug, false);
  const sendInvitesMutation = useSendGroupInvites(slug);
  const updateGroupMutation = useUpdateGroup(slug);
  const addMembersMutation = useAddGroupMembers(slug);
  const removeMemberMutation = useRemoveGroupMember(slug);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [sendOpen, setSendOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [moveTarget, setMoveTarget] = useState<GroupMember | null>(null);
  const [moveGroupId, setMoveGroupId] = useState('');
  const [moveError, setMoveError] = useState<string | undefined>(undefined);
  const [removeTarget, setRemoveTarget] = useState<GroupMember | null>(null);

  const group = detailQuery.data?.group ?? null;
  const members = detailQuery.data?.members ?? [];

  useEffect(() => {
    if (editOpen && group) {
      setEditName(group.name);
      setEditStart(group.start_date);
      setEditEnd(group.end_date);
      setEditError(null);
    }
  }, [editOpen, group]);

  if (groupId === null) {
    return <NotFoundPage />;
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton shape="stat" />
        <Skeleton shape="table" />
      </div>
    );
  }

  if (detailQuery.isError) {
    if (detailQuery.error instanceof ApiError && detailQuery.error.code === 'NOT_FOUND') {
      return <NotFoundPage />;
    }
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        message="Could not load group."
        primaryAction={{ label: 'Try again', onClick: () => void detailQuery.refetch() }}
      />
    );
  }

  if (!group) {
    return <NotFoundPage />;
  }

  const statusBadge = GROUP_STATUS_BADGE[group.wa_status];
  const genderBadge = OTHER_LABEL_BADGE[group.gender === 'male' ? 'boys' : 'girls'];
  const nameEditable = group.wa_status === 'pending' || group.wa_status === 'failed';
  const otherGroups = (groupsQuery.data?.items ?? []).filter((g) => g.id !== group.id);
  const tickedIds = [...selectedIds].map(Number).filter((n) => Number.isFinite(n) && n > 0);

  async function handleCopyLink() {
    if (!group?.invite_link) return;
    try {
      await navigator.clipboard.writeText(group.invite_link);
      toast.success('Link copied.');
    } catch {
      toast.error('Could not copy link.');
    }
  }

  async function handleResend(member: GroupMember) {
    if (!group) return;
    try {
      const body = { student_ids: [member.student.id], resend: true, dry_run: false };
      const res = await sendWithKey(
        idemKeys.current,
        'resend:' + group.id + ':' + member.student.id,
        body,
        (key) =>
          sendInvitesMutation.mutateAsync({
            id: group.id,
            body,
            idempotencyKey: key,
          }),
      );
      if (res.queued > 0) {
        toast.success(`Invite queued for ${member.student.name}.`);
      } else {
        toast.info(`${member.student.name} was already sent an invite today.`);
      }
    } catch {
      toast.error('Could not resend invite. Try again.');
    }
  }

  async function handleMove() {
    if (!moveTarget) return;
    if (!moveGroupId) {
      setMoveError('Choose a group to move to.');
      return;
    }
    const targetId = Number(moveGroupId);
    const targetName = otherGroups.find((g) => g.id === targetId)?.name ?? 'group';
    try {
      const body = { student_ids: [moveTarget.student.id], send_invites: true };
      await sendWithKey(
        idemKeys.current,
        'move:' + targetId + ':' + moveTarget.student.id,
        body,
        (key) =>
          addMembersMutation.mutateAsync({
            id: targetId,
            body,
            idempotencyKey: key,
          }),
      );
      toast.success(`Moved to ${targetName}.`);
      setMoveTarget(null);
      setMoveGroupId('');
      void detailQuery.refetch();
    } catch {
      toast.error('Could not move student. Try again.');
    }
  }

  async function confirmRemove() {
    if (!group || !removeTarget) return;
    try {
      await removeMemberMutation.mutateAsync({
        groupId: group.id,
        studentId: removeTarget.student.id,
      });
      toast.success(`Removed ${removeTarget.student.name}.`);
      setRemoveTarget(null);
    } catch {
      toast.error('Could not remove member. Try again.');
    }
  }

  async function handleSaveEdit() {
    if (!group) return;
    setEditError(null);
    const trimmedName = editName.trim();
    if (nameEditable && (trimmedName.length < 1 || trimmedName.length > 60)) {
      setEditError('Enter a group name (up to 60 characters).');
      return;
    }
    if (!editStart || !editEnd || editEnd < editStart) {
      setEditError('The end date must be on or after the start date.');
      return;
    }
    const body: { name?: string; start_date?: string; end_date?: string } = {};
    if (nameEditable && trimmedName !== group.name) body.name = trimmedName;
    if (editStart !== group.start_date) body.start_date = editStart;
    if (editEnd !== group.end_date) body.end_date = editEnd;

    if (Object.keys(body).length === 0) {
      setEditOpen(false);
      return;
    }

    try {
      await updateGroupMutation.mutateAsync({ id: group.id, body });
      toast.success('Saved.');
      setEditOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GROUP_PERIOD_OVERLAP') {
        setEditError('These dates overlap an existing batch period.');
      } else if (err instanceof ApiError && err.code === 'GROUP_NAME_LOCKED') {
        setEditError('This group name cannot be changed after the WhatsApp group is created.');
      } else {
        toast.error('Could not save changes. Try again.');
      }
    }
  }

  const columns: DataTableColumn<GroupMember>[] = [
    {
      id: 'student',
      header: 'Student',
      cardRole: 'title',
      cell: (row) => (
        <div className="min-w-0">
          <Link
            to={`/b/${slug}/students/${row.student.id}`}
            onClick={(e) => e.stopPropagation()}
            className="flex min-h-[44px] min-w-0 items-center font-semibold text-text hover:text-red hover:underline md:min-h-0"
          >
            <span className="truncate">{row.student.name}</span>
          </Link>
          <p className="tabular text-[12px] text-text-muted">{row.student.code}</p>
        </div>
      ),
    },
    {
      id: 'whatsapp',
      header: 'WhatsApp',
      cardRole: 'subtitle',
      cell: (row) => (
        <span className="tabular text-[13px] text-text-secondary">{row.student.whatsapp}</span>
      ),
    },
    {
      id: 'added',
      header: 'Added',
      cardRole: 'meta',
      cell: (row) => (
        <div className="text-[12px] text-text-secondary">
          <p className="tabular">{formatDate(row.added_at.slice(0, 10))}</p>
          <p className="text-text-muted">
            {row.source === 'learners_passed' ? "Passed learner's test" : 'Added by staff'}
          </p>
        </div>
      ),
    },
    {
      id: 'invite',
      header: 'Invite',
      cardRole: 'badge',
      cell: (row) =>
        row.invite_sent_at ? (
          <Badge tone="whatsapp">Queued {formatDate(row.invite_sent_at.slice(0, 10))}</Badge>
        ) : (
          <Badge tone="neutral">Not sent</Badge>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link
          to={`/b/${slug}/groups`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-text-secondary hover:text-text md:min-h-0"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to groups
        </Link>
      </div>

      <Card>
        <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={genderBadge.tone}>{genderBadge.label}</Badge>
              <Badge tone={statusBadge.tone} dot>
                {statusBadge.label}
              </Badge>
            </div>
            <h1 className="break-words font-display text-[26px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
              {group.name}
            </h1>
            <p className="text-[13px] text-text-secondary">
              {formatPeriodRange(group.start_date, group.end_date)} · {group.member_count}{' '}
              {group.member_count === 1 ? 'member' : 'members'} · {group.invited_count} invited
            </p>
            {group.invite_link && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="max-w-[320px] truncate rounded-sm bg-subtle px-2.5 py-1 font-mono text-[12px] text-text-secondary">
                  {group.invite_link}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Copy className="h-3.5 w-3.5" />}
                  onClick={() => void handleCopyLink()}
                >
                  Copy
                </Button>
              </div>
            )}
            {group.wa_status === 'failed' && group.wa_error && (
              <p className="rounded-sm bg-red-soft px-2.5 py-1.5 text-[12px] font-medium text-danger-text">
                {group.wa_error}
              </p>
            )}
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Button
              variant="whatsapp"
              icon={<MessageSquare className="h-4 w-4" />}
              disabled={isOffline}
              onClick={() => setSendOpen(true)}
            >
              Send invites
            </Button>
            <Button
              variant="secondary"
              icon={<UserPlus className="h-4 w-4" />}
              disabled={isOffline}
              onClick={() => setAddOpen(true)}
            >
              Add students
            </Button>
            <Button
              variant="secondary"
              icon={<MessageSquare className="h-4 w-4" />}
              disabled={isOffline}
              onClick={() => navigate(`/b/${slug}/whatsapp?announce=group:${group.id}`)}
            >
              Post in group
            </Button>
            <Button
              variant="ghost"
              icon={<Pencil className="h-4 w-4" />}
              disabled={isOffline}
              onClick={() => setEditOpen(true)}
            >
              Edit
            </Button>
          </div>
        </CardBody>
      </Card>

      {members.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              message="No members yet. Students join when they are marked as having passed the learner's test, or add them here."
              primaryAction={{
                label: 'Add students',
                onClick: () => setAddOpen(true),
              }}
            />
          </CardBody>
        </Card>
      ) : (
        <DataTable
          columns={columns}
          rows={members}
          getRowId={(r) => String(r.student.id)}
          selectable
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          rowActions={(row) => [
            {
              id: 'resend',
              label: 'Resend',
              variant: 'ghost',
              disabled: isOffline || sendInvitesMutation.isPending,
              onClick: () => void handleResend(row),
            },
            {
              id: 'move',
              label: 'Move',
              variant: 'ghost',
              disabled: isOffline || otherGroups.length === 0,
              onClick: () => {
                setMoveTarget(row);
                setMoveGroupId(otherGroups[0] ? String(otherGroups[0].id) : '');
                setMoveError(undefined);
              },
            },
            {
              id: 'remove',
              label: 'Remove',
              variant: 'danger-outline',
              disabled: isOffline,
              onClick: () => setRemoveTarget(row),
            },
          ]}
          aria-label="Group members"
        />
      )}

      <SendInvitesDialog
        slug={slug}
        group={group}
        studentIds={tickedIds.length > 0 ? tickedIds : undefined}
        open={sendOpen}
        onOpenChange={setSendOpen}
      />

      <AddStudentsDialog slug={slug} group={group} open={addOpen} onOpenChange={setAddOpen} />

      <Dialog
        open={editOpen}
        onOpenChange={setEditOpen}
        size="sm"
        title="Edit group"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={updateGroupMutation.isPending}
              onClick={() => setEditOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={updateGroupMutation.isPending}
              disabled={isOffline}
              onClick={() => void handleSaveEdit()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {editError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {editError}
            </div>
          )}
          <Input
            label="Group name"
            value={editName}
            readOnly={!nameEditable}
            help={
              nameEditable
                ? undefined
                : 'Name cannot be changed after the WhatsApp group is created.'
            }
            onChange={(e) => setEditName(e.target.value)}
          />
          <DateField label="Start date" required value={editStart} onChange={setEditStart} />
          <DateField label="End date" required value={editEnd} onChange={setEditEnd} />
        </div>
      </Dialog>

      <Dialog
        open={Boolean(moveTarget)}
        onOpenChange={(open) => {
          if (!open) setMoveTarget(null);
        }}
        size="sm"
        title={moveTarget ? `Move ${moveTarget.student.name}` : 'Move student'}
        footer={
          <>
            <Button
              variant="ghost"
              disabled={addMembersMutation.isPending}
              onClick={() => setMoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={addMembersMutation.isPending}
              disabled={isOffline}
              onClick={() => void handleMove()}
            >
              Move
            </Button>
          </>
        }
      >
        <Select
          label="Move to group"
          value={moveGroupId}
          onChange={(v) => {
            setMoveGroupId(v);
            if (moveError) setMoveError(undefined);
          }}
          options={[
            { value: '', label: 'Choose a group' },
            ...otherGroups.map((g) => ({ value: String(g.id), label: g.name })),
          ]}
          error={moveError}
        />
      </Dialog>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title={removeTarget ? `Remove ${removeTarget.student.name}?` : 'Remove member?'}
        consequence={
          removeTarget
            ? `Remove ${removeTarget.student.name} from this group? This does not remove them from the WhatsApp group itself.`
            : ''
        }
        confirmLabel="Remove"
        confirmVariant="danger-outline"
        loading={removeMemberMutation.isPending}
        onConfirm={() => void confirmRemove()}
      />
    </div>
  );
}
