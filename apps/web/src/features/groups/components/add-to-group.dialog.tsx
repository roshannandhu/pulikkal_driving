import { ApiError } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { Select } from '../../../components/ui/Select';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useAddGroupMembers, useGroups } from '../api';
import { genderMismatchText } from '../labels';

export interface AddToGroupDialogProps {
  slug: string;
  studentIds: number[];
  /** The one student of the profile: the confirm then names them (docs/09 SCR-STUDENT-PROFILE). */
  studentName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

export function AddToGroupDialog({
  slug,
  studentIds,
  studentName,
  open,
  onOpenChange,
  onDone,
}: AddToGroupDialogProps) {
  const isOffline = useIsOffline();
  const groupsQuery = useGroups(slug, false);
  const addMutation = useAddGroupMembers(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [groupId, setGroupId] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmMismatchOpen, setConfirmMismatchOpen] = useState(false);
  const [genderError, setGenderError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setGroupId('');
      setError(undefined);
      setConfirmMismatchOpen(false);
      setGenderError(null);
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
    setGenderError(null);
    const id = Number(groupId);
    try {
      const body = {
        student_ids: studentIds,
        ...(confirmed ? { confirm: confirmed } : {}),
      };
      const res = await sendWithKey(idemKeys.current, 'addToGroup:' + id, body, (key) =>
        addMutation.mutateAsync({
          id,
          body,
          idempotencyKey: key,
        }),
      );
      if (studentName) {
        // The profile (docs/09 SCR-STUDENT-PROFILE): one student, and what the software does next.
        toast.success(
          `Added to ${chosenGroup?.name ?? 'group'}. The software adds them on WhatsApp, or sends the link.`,
        );
      } else {
        toast.success(
          `${res.added} added, ${res.moved} moved. The software brings them into the WhatsApp group.`,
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
      } else if (err instanceof ApiError && err.code === 'GENDER_REQUIRED') {
        // The server's message names the students; nothing was added (BR-GRP-05, D-129). The list shows it
        // in the dialog, which stays open; the profile, which has one student, shows a toast.
        setConfirmMismatchOpen(false);
        if (studentName) toast.error(err.message);
        else setGenderError(err.message);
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
          {genderError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {genderError}
            </div>
          )}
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
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmMismatchOpen}
        onOpenChange={setConfirmMismatchOpen}
        softRules={[
          {
            code: 'GENDER_MISMATCH',
            message: genderMismatchText(studentName),
          },
        ]}
        loading={addMutation.isPending}
        onConfirm={() => void submit(['GENDER_MISMATCH'])}
      />
    </>
  );
}
