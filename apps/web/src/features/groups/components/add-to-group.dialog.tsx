import { ApiError } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { Select } from '../../../components/ui/Select';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useAddGroupMembers, useGroups } from '../api';

export interface AddToGroupDialogProps {
  slug: string;
  studentIds: number[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

export function AddToGroupDialog({
  slug,
  studentIds,
  open,
  onOpenChange,
  onDone,
}: AddToGroupDialogProps) {
  const isOffline = useIsOffline();
  const groupsQuery = useGroups(slug, false);
  const addMutation = useAddGroupMembers(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [groupId, setGroupId] = useState('');
  const [sendInvites, setSendInvites] = useState(true);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmMismatchOpen, setConfirmMismatchOpen] = useState(false);

  useEffect(() => {
    if (open) {
      idemKeys.current.clear();
      setGroupId('');
      setSendInvites(true);
      setError(undefined);
      setConfirmMismatchOpen(false);
    }
  }, [open]);

  const groups = groupsQuery.data?.items ?? [];
  const chosenGroup = groups.find((g) => String(g.id) === groupId);

  async function submit(confirmed?: string[]) {
    if (!groupId) {
      setError('Choose a group.');
      return;
    }
    setError(undefined);
    const id = Number(groupId);
    try {
      const res = await sendWithKey(idemKeys.current, 'submit', (key) =>
        addMutation.mutateAsync({
          id,
          body: {
            student_ids: studentIds,
            send_invites: sendInvites,
            ...(confirmed ? { confirm: confirmed } : {}),
          },
          idempotencyKey: key,
        }),
      );
      if (studentIds.length === 1) {
        toast.success(`Added to ${chosenGroup?.name ?? 'group'}.`);
      } else {
        toast.success(
          `${res.added} added, ${res.moved} moved. ${res.invites.queued} invites queued.`,
        );
      }
      setConfirmMismatchOpen(false);
      onDone?.();
      onOpenChange(false);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'CONFIRM_REQUIRED' &&
        err.confirm?.some((c) => c.code === 'GENDER_MISMATCH')
      ) {
        setConfirmMismatchOpen(true);
      } else {
        toast.error('Could not add to group. Try again.');
      }
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="sm"
        title="Add to group"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={addMutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={addMutation.isPending}
              disabled={isOffline || studentIds.length === 0}
              onClick={() => void submit()}
            >
              Add
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Group"
            value={groupId}
            onChange={(v) => {
              setGroupId(v);
              if (error) setError(undefined);
            }}
            options={[
              { value: '', label: 'Choose a group' },
              ...groups.map((g) => ({ value: String(g.id), label: g.name })),
            ]}
            error={error}
          />
          <Checkbox
            label="Send the invite link now"
            checked={sendInvites}
            onCheckedChange={setSendInvites}
          />
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmMismatchOpen}
        onOpenChange={setConfirmMismatchOpen}
        title="Some students do not match this group"
        consequence="Some of these students do not match this group (Boys or Girls). Add anyway?"
        confirmLabel="Add anyway"
        loading={addMutation.isPending}
        onConfirm={() => void submit(['GENDER_MISMATCH'])}
      />
    </>
  );
}
