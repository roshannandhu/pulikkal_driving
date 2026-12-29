import {
  ApiError,
  GROUP_ADD_ERROR_TEXT,
  GROUP_ADD_SKIP_TEXT,
  GROUP_STATE_LABELS,
  formatDate,
  formatPhoneDisplay,
  groupCountsLine,
  groupWaitingNotice,
  isGroupUsable,
  vcardFileName,
  vcardFor,
  type EpGrp10Response,
  type GroupMember,
} from '@pulikkal/shared';
import {
  CheckCheck,
  Contact,
  Copy,
  ListChecks,
  MessageSquare,
  Pencil,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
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
import { Tabs } from '../../../components/ui/Tabs';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useIsOffline } from '../../../lib/app-status';
import { BackButton } from '../../../lib/back-navigation';
import { downloadVcard } from '../../../lib/csv-export';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import {
  useAddGroupMembers,
  useAddOnWhatsApp,
  useCheckGroupMembers,
  useGroupDetail,
  useGroups,
  useMarkGroupMembersAdded,
  useRemoveGroupMember,
  useUpdateGroup,
} from '../api';
import { AddStudentsDialog } from '../components/add-students.dialog';
import { BringInDialog } from '../components/bring-in.dialog';
import { GroupChip } from '../components/GroupChip';
import { PlaceWaitingDialog } from '../components/place-waiting.dialog';
import { SendLinkDialog } from '../components/send-link.dialog';
import { formatInstant, formatPeriodRange, genderMismatchText } from '../labels';

const ADD_ERROR_TEXT: Record<string, string> = {
  WRONG_STATUS: "Direct adding is switched off for this branch's number. Send the link, or add them by hand.",
  GROUP_NOT_READY: 'This group has no invite link. Paste one first.',
  WA_NO_SENDER: 'No WhatsApp number is linked to this branch. Ask the owner.',
};

/** The skipped members of "Add on WhatsApp", as "names: reason" for each reason (docs/09). */
function skippedText(skipped: EpGrp10Response['skipped']): string {
  const byReason = new Map<string, string[]>();
  for (const item of skipped) {
    const text = GROUP_ADD_SKIP_TEXT[item.reason];
    byReason.set(text, [...(byReason.get(text) ?? []), item.student.name]);
  }
  return [...byReason.entries()]
    .map(([text, names]) => `${names.join(', ')}: ${text}${text.endsWith('.') ? '' : '.'}`)
    .join(' ');
}

// "Check who joined" reads the group once the gateway has answered; give up after 2 minutes (D-113).
const CHECK_GIVE_UP_MS = 120_000;

/**
 * SCR-GROUP-DETAIL (docs/09, BR-GRP-04 to 06, BR-GRP-11, BR-GRP-13, BR-GRP-14, D-100, D-103, D-113): who is
 * being added, who has the link and has still to join ("To add"), who is in the group, who needs a person,
 * "Check who joined", "Add on WhatsApp", the contacts file, "Mark as added" and "Send link".
 */
export function GroupDetailPage() {
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const { slug = '', id = '' } = useParams<{ slug: string; id: string }>();
  const navigate = useNavigate();
  const groupId = /^[1-9]\d*$/.test(id) ? Number(id) : null;
  const isOffline = useIsOffline();

  // `check`: a check is waiting for the gateway; the group is read every 5 s until it changes.
  const [check, setCheck] = useState<{ from: string | null } | null>(null);
  const detailQuery = useGroupDetail(slug, groupId, check !== null);
  const groupsQuery = useGroups(slug, false);
  const checkMutation = useCheckGroupMembers(slug);
  const markAddedMutation = useMarkGroupMembersAdded(slug);
  const addOnWaMutation = useAddOnWhatsApp(slug);
  const updateGroupMutation = useUpdateGroup(slug);
  const addMembersMutation = useAddGroupMembers(slug);
  const removeMemberMutation = useRemoveGroupMember(slug);

  const isPhone = useIsPhone();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'in_group' ? 'in_group' : 'to_add';
  function setTab(nextTab: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextTab === 'in_group') next.set('tab', 'in_group');
        else next.delete('tab');
        return next;
      },
      { replace: true },
    );
  }
  const [toAddSel, setToAddSel] = useState<Set<string>>(() => new Set());
  const [inGroupSel, setInGroupSel] = useState<Set<string>>(() => new Set());
  const [sendTarget, setSendTarget] = useState<{ id: number; name: string }[] | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [bringInOpen, setBringInOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [moveTarget, setMoveTarget] = useState<GroupMember | null>(null);
  const [moveGroupId, setMoveGroupId] = useState('');
  const [moveError, setMoveError] = useState<string | undefined>(undefined);
  const [moveConfirmOpen, setMoveConfirmOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<GroupMember | null>(null);

  const group = detailQuery.data?.group ?? null;
  const members = useMemo(() => detailQuery.data?.members ?? [], [detailQuery.data?.members]);

  useEffect(() => {
    if (editOpen && group) {
      setEditName(group.name);
      setEditStart(group.start_date);
      setEditEnd(group.end_date);
      setEditError(null);
    }
  }, [editOpen, group]);

  // BR-GRP-14: the check is done when `members_checked_at` is not what it was when the button was pressed.
  useEffect(() => {
    if (!check || !group) return;
    if (group.members_checked_at !== check.from) {
      const inNow = members.filter((m) => m.wa_added_at !== null).length;
      toast.success(`Checked: ${inNow} in the group, ${members.length - inNow} still to add.`);
      setCheck(null);
    }
  }, [check, group, members]);

  useEffect(() => {
    if (!check) return;
    const timer = setTimeout(() => {
      setCheck(null);
      toast.error('The check is taking long. Try again in a few minutes.');
    }, CHECK_GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [check]);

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
  const otherGroups = (groupsQuery.data?.items ?? []).filter((g) => g.id !== group.id);
  const toAdd = members.filter((m) => m.wa_added_at === null);
  const inGroup = members.filter((m) => m.wa_added_at !== null);
  const tickedToAdd = toAdd.filter((m) => toAddSel.has(String(m.student.id)));
  const tickedInGroup = inGroup.filter((m) => inGroupSel.has(String(m.student.id)));
  // The link can be sent only from a group that has an invite link (BR-GRP-06, D-100).
  const linkAllowed = isGroupUsable(group.wa_status);
  const waitingNotice = groupWaitingNotice(group);
  // BR-GRP-16: the members who are not in the group and have no add queued; the button is for a group that
  // has a link and is not archived (D-129).
  const notJoined = members.filter((m) => m.state === 'to_add' || m.state === 'link_sent').length;
  const showBringIn = linkAllowed && !group.archived && notJoined > 0;

  async function handleCopyLink() {
    if (!group?.invite_link) return;
    try {
      await navigator.clipboard.writeText(group.invite_link);
      toast.success('Link copied.');
    } catch {
      toast.error('Could not copy link.');
    }
  }

  async function handleCheck() {
    if (!group) return;
    try {
      await sendWithKey(idemKeys.current, 'check:' + group.id, {}, (key) =>
        checkMutation.mutateAsync({ id: group.id, idempotencyKey: key }),
      );
      setCheck({ from: group.members_checked_at });
    } catch (err) {
      const known = err instanceof ApiError ? ADD_ERROR_TEXT[err.code] : undefined;
      toast.error(known ?? 'Could not check the group. Try again.');
    }
  }

  async function handleSaveContacts() {
    if (!group) return;
    const rows = tickedToAdd.length > 0 ? tickedToAdd : toAdd;
    if (rows.length === 0) return;
    const text = vcardFor(
      group.name,
      rows.map((r) => ({ name: r.student.name, whatsapp: r.student.whatsapp })),
    );
    try {
      await downloadVcard(vcardFileName(group.name), text);
      toast.success(
        `${rows.length} contacts saved. Open the file on the school's phone, add them in WhatsApp, then press Mark as added.`,
      );
    } catch {
      toast.error('Could not open the file. Try again.');
    }
  }

  async function handleMark(rows: GroupMember[], added: boolean) {
    if (!group || rows.length === 0) return;
    try {
      await markAddedMutation.mutateAsync({
        id: group.id,
        body: { student_ids: rows.map((r) => r.student.id), added },
      });
      toast.success(`${rows.length} marked as ${added ? 'added' : 'not added'}.`);
      (added ? setToAddSel : setInGroupSel)(new Set());
    } catch {
      toast.error('Could not save. Try again.');
    }
  }

  // "Add on WhatsApp" (BR-GRP-13, D-103): the school's number adds these members, within the day's limit.
  async function handleAddOnWhatsApp(rows: GroupMember[]) {
    if (!group || rows.length === 0) return;
    const body = { student_ids: rows.map((r) => r.student.id) };
    try {
      const res = await sendWithKey(
        idemKeys.current,
        'wa-add:' + group.id + ':' + body.student_ids.join(','),
        body,
        (key) => addOnWaMutation.mutateAsync({ id: group.id, body, idempotencyKey: key }),
      );
      if (res.queued > 0) {
        toast.success(
          rows.length === 1
            ? `${rows[0].student.name} is being added to the WhatsApp group.`
            : `${res.queued} ${res.queued === 1 ? 'is' : 'are'} being added to the WhatsApp group.`,
        );
      }
      // What was left out stays on the screen until it is read, with the reason for each.
      if (res.skipped.length > 0) {
        toast.error(`${res.skipped.length} not added on WhatsApp.`, skippedText(res.skipped));
      }
      setToAddSel(new Set());
    } catch (err) {
      const known = err instanceof ApiError ? ADD_ERROR_TEXT[err.code] : undefined;
      toast.error(known ?? 'Could not add on WhatsApp. Try again.');
    }
  }

  async function handleMove(confirmed?: string[]) {
    if (!moveTarget) return;
    if (!moveGroupId) {
      setMoveError('Choose a group to move to.');
      return;
    }
    const targetId = Number(moveGroupId);
    const targetName = otherGroups.find((g) => g.id === targetId)?.name ?? 'group';
    try {
      const body = {
        student_ids: [moveTarget.student.id],
        ...(confirmed ? { confirm: confirmed } : {}),
      };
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
      setMoveConfirmOpen(false);
      setMoveTarget(null);
      setMoveGroupId('');
      void detailQuery.refetch();
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'CONFIRM_REQUIRED' &&
        err.confirm?.some((c) => c.code === 'GENDER_MISMATCH')
      ) {
        setMoveConfirmOpen(true);
      } else if (err instanceof ApiError && err.code === 'GENDER_REQUIRED') {
        // The server's message names the students (BR-GRP-05, D-129).
        toast.error(err.message);
      } else {
        toast.error('Could not move student. Try again.');
      }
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
    if (trimmedName.length < 1 || trimmedName.length > 60) {
      setEditError('Enter a group name (up to 60 characters).');
      return;
    }
    if (!editStart || !editEnd || editEnd < editStart) {
      setEditError('The end date must be on or after the start date.');
      return;
    }
    const body: { name?: string; start_date?: string; end_date?: string } = {};
    if (trimmedName !== group.name) body.name = trimmedName;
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
      // Below 1280 px the row actions need the room ("Add on WhatsApp", D-103); the phone card shows it.
      hideBelow: 'xl',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] text-text-secondary">
          {formatPhoneDisplay(row.student.whatsapp)}
        </span>
      ),
    },
    {
      id: 'added',
      header: 'Added',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => (
        <div className="text-[12px] text-text-secondary">
          <p className="tabular whitespace-nowrap">{formatDate(row.added_at)}</p>
          <p className="text-text-muted">
            {row.source === 'enrolment'
              ? 'Enrolled'
              : row.source === 'learners_passed'
                ? "Passed learner's test"
                : 'Added by staff'}
          </p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cardRole: 'badge',
      cell: (row) => {
        // BR-GRP-17: the chip and the red mark come from the member's `state` and `wrong_gender`.
        const label =
          row.state === 'link_sent' && row.invite_sent_at
            ? `${GROUP_STATE_LABELS.link_sent} ${formatInstant(row.invite_sent_at)}`
            : undefined;
        // Why the last direct add did not add them, until they are in the group (BR-WA-54).
        const reason = row.state !== 'in_group' && row.add_error ? GROUP_ADD_ERROR_TEXT[row.add_error] : null;
        return (
          <div className="flex flex-col items-start gap-1">
            <GroupChip state={row.state} wrongGender={row.wrong_gender} label={label} />
            {reason && <p className="text-[12px] leading-[1.3] text-text-secondary">{reason}</p>}
          </div>
        );
      },
    },
  ];

  const rowActions = (row: GroupMember) => [
    ...(group.direct_add && row.wa_added_at === null && row.add_queued_at === null
      ? [
          {
            id: 'wa-add',
            label: 'Add on WhatsApp',
            variant: 'ghost' as const,
            disabled: isOffline || addOnWaMutation.isPending,
            onClick: () => void handleAddOnWhatsApp([row]),
          },
        ]
      : []),
    ...(linkAllowed && row.wa_added_at === null
      ? [
          {
            id: 'link',
            label: 'Send link',
            variant: 'ghost' as const,
            disabled: isOffline,
            onClick: () => setSendTarget([{ id: row.student.id, name: row.student.name }]),
          },
        ]
      : []),
    {
      id: 'move',
      label: 'Move',
      variant: 'ghost' as const,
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
      variant: 'danger-outline' as const,
      disabled: isOffline,
      onClick: () => setRemoveTarget(row),
    },
  ];

  const toAddSection =
    toAdd.length === 0 ? (
      <p className="rounded-md border border-border bg-surface px-4 py-6 text-center text-[14px] text-text-muted">
        Everyone is in the group.
      </p>
    ) : (
      <DataTable
        columns={columns}
        rows={toAdd}
        getRowId={(r) => String(r.student.id)}
        selectable
        selectedIds={toAddSel}
        onSelectionChange={setToAddSel}
        bulkActions={
          <>
            {group.direct_add && (
              <Button
                variant="primary"
                size="sm"
                loading={addOnWaMutation.isPending}
                disabled={isOffline || tickedToAdd.length === 0}
                onClick={() => void handleAddOnWhatsApp(tickedToAdd)}
              >
                {`Add ${tickedToAdd.length} on WhatsApp`}
              </Button>
            )}
            <Button
              variant={group.direct_add ? 'secondary' : 'primary'}
              size="sm"
              loading={markAddedMutation.isPending}
              disabled={isOffline || tickedToAdd.length === 0}
              onClick={() => void handleMark(tickedToAdd, true)}
            >
              {`Mark ${tickedToAdd.length} as added`}
            </Button>
            {linkAllowed && (
              <Button
                variant="whatsapp"
                size="sm"
                icon={<MessageSquare className="h-3.5 w-3.5" />}
                disabled={isOffline || tickedToAdd.length === 0}
                onClick={() =>
                  setSendTarget(tickedToAdd.map((m) => ({ id: m.student.id, name: m.student.name })))
                }
              >
                {`Send link to ${tickedToAdd.length}`}
              </Button>
            )}
          </>
        }
        rowActions={rowActions}
        aria-label="Students to add"
      />
    );

  const inGroupSection =
    inGroup.length === 0 ? (
      <p className="rounded-md border border-border bg-surface px-4 py-6 text-center text-[14px] text-text-muted">
        Nobody is marked as added yet.
      </p>
    ) : (
      <DataTable
        columns={columns}
        rows={inGroup}
        getRowId={(r) => String(r.student.id)}
        selectable
        selectedIds={inGroupSel}
        onSelectionChange={setInGroupSel}
        bulkActions={
          <Button
            variant="ghost"
            size="sm"
            loading={markAddedMutation.isPending}
            disabled={isOffline || tickedInGroup.length === 0}
            onClick={() => void handleMark(tickedInGroup, false)}
          >
            {`Mark ${tickedInGroup.length} as not added`}
          </Button>
        }
        rowActions={rowActions}
        aria-label="Students in the group"
      />
    );

  return (
    <div className="space-y-5">
      <div>
        <BackButton fallback={`/b/${slug}/groups`} fallbackLabel="Back to groups" />
      </div>

      <Card>
        <CardBody className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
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
              {formatPeriodRange(group.start_date, group.end_date)} · {groupCountsLine(group)}
            </p>
            {waitingNotice && (
              <p className="rounded-sm bg-warning-soft px-2.5 py-1.5 text-[13px] font-medium text-warning-text">
                {waitingNotice}
              </p>
            )}
            <p className="text-[12px] text-text-muted">
              {group.members_checked_at
                ? `Last checked ${formatInstant(group.members_checked_at)}`
                : 'Never checked'}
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
            {group.wa_error && (
              <p className="rounded-sm bg-red-soft px-2.5 py-1.5 text-[12px] font-medium text-danger-text">
                {group.wa_error}
              </p>
            )}
          </div>

          {/* Seven buttons do not fit beside the text: beside it they wrap inside 560 px (D-129). */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center xl:max-w-[560px] xl:shrink-0 xl:justify-end">
            {showBringIn && (
              <Button
                variant="primary"
                icon={<UserCheck className="h-4 w-4" />}
                className="col-span-2 sm:col-auto"
                disabled={isOffline}
                onClick={() => setBringInOpen(true)}
              >
                {`Bring in ${notJoined} not joined`}
              </Button>
            )}
            {!group.archived && (
              <Button
                variant="secondary"
                icon={<ListChecks className="h-4 w-4" />}
                className="col-span-2 sm:col-auto"
                disabled={isOffline}
                onClick={() => setPlaceOpen(true)}
              >
                Place waiting students
              </Button>
            )}
            <Button
              variant={toAdd.length > 0 && !showBringIn ? 'primary' : 'secondary'}
              icon={<CheckCheck className="h-4 w-4" />}
              className="col-span-2 sm:col-auto"
              loading={checkMutation.isPending || check !== null}
              disabled={isOffline || !linkAllowed}
              onClick={() => void handleCheck()}
            >
              {check !== null ? 'Checking…' : 'Check who joined'}
            </Button>
            <Button
              variant="secondary"
              icon={<Contact className="h-4 w-4" />}
              disabled={toAdd.length === 0}
              onClick={handleSaveContacts}
            >
              Save contacts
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
              message="No members yet. Students join when they are added to the school, or add them here."
              primaryAction={{
                label: 'Add students',
                onClick: () => setAddOpen(true),
              }}
            />
          </CardBody>
        </Card>
      ) : isPhone ? (
        <Tabs
          aria-label="Group members"
          value={tab}
          onValueChange={setTab}
          items={[
            { value: 'to_add', label: 'To add', count: toAdd.length, content: toAddSection },
            { value: 'in_group', label: 'In the group', count: inGroup.length, content: inGroupSection },
          ]}
        />
      ) : (
        <div className="space-y-6">
          <section className="space-y-3" aria-label="To add">
            <h2 className="font-display text-[20px] font-bold uppercase tracking-[0.02em] text-text">
              {`To add (${toAdd.length})`}
            </h2>
            {toAddSection}
          </section>
          <section className="space-y-3" aria-label="In the group">
            <h2 className="font-display text-[20px] font-bold uppercase tracking-[0.02em] text-text">
              {`In the group (${inGroup.length})`}
            </h2>
            {inGroupSection}
          </section>
        </div>
      )}

      <SendLinkDialog
        slug={slug}
        group={group}
        students={sendTarget ?? []}
        open={sendTarget !== null}
        onOpenChange={(open) => {
          if (!open) setSendTarget(null);
        }}
        onSent={() => setToAddSel(new Set())}
      />

      <AddStudentsDialog slug={slug} group={group} open={addOpen} onOpenChange={setAddOpen} />

      <BringInDialog slug={slug} group={group} open={bringInOpen} onOpenChange={setBringInOpen} />

      <PlaceWaitingDialog slug={slug} group={group} open={placeOpen} onOpenChange={setPlaceOpen} />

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
        open={moveConfirmOpen}
        onOpenChange={setMoveConfirmOpen}
        softRules={[{ code: 'GENDER_MISMATCH', message: genderMismatchText() }]}
        loading={addMembersMutation.isPending}
        onConfirm={() => void handleMove(['GENDER_MISMATCH'])}
      />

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
