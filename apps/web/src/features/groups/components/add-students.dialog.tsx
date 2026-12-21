import { ApiError, type Group, type StudentRow } from '@pulikkal/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useStudents } from '../../students/api';
import { useAddGroupMembers } from '../api';

export interface AddStudentsDialogProps {
  slug: string;
  group: Group;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function isStudentRow(val: unknown): val is StudentRow {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

export function AddStudentsDialog({ slug, group, open, onOpenChange }: AddStudentsDialogProps) {
  const isOffline = useIsOffline();
  const addMutation = useAddGroupMembers(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [sendInvites, setSendInvites] = useState(true);
  const [confirmMismatchOpen, setConfirmMismatchOpen] = useState(false);

  useEffect(() => {
    if (open) {
      idemKeys.current.clear();
      setSearch('');
      setSelected(new Set());
      setSendInvites(true);
      setConfirmMismatchOpen(false);
    }
  }, [open]);

  const studentsQuery = useStudents(slug, {
    status: 'active',
    ...(search.trim() ? { q: search.trim() } : {}),
  });

  const rows = useMemo<StudentRow[]>(() => {
    const pages = studentsQuery.data?.pages ?? [];
    const list: StudentRow[] = [];
    for (const p of pages) {
      for (const item of p.items) {
        if (isStudentRow(item)) list.push(item);
      }
    }
    return list;
  }, [studentsQuery.data]);

  function toggleStudent(id: number, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) {
        if (next.size >= 200) return prev;
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  async function submit(confirmed?: string[]) {
    if (selected.size === 0) return;
    try {
      const res = await sendWithKey(idemKeys.current, 'submit', (key) =>
        addMutation.mutateAsync({
          id: group.id,
          body: {
            student_ids: [...selected],
            send_invites: sendInvites,
            ...(confirmed ? { confirm: confirmed } : {}),
          },
          idempotencyKey: key,
        }),
      );
      toast.success(`${res.added} added, ${res.moved} moved from another group.`);
      setConfirmMismatchOpen(false);
      onOpenChange(false);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'CONFIRM_REQUIRED' &&
        err.confirm?.some((c) => c.code === 'GENDER_MISMATCH')
      ) {
        setConfirmMismatchOpen(true);
      } else {
        toast.error('Could not add students. Try again.');
      }
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title={`Add students to ${group.name}`}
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
              disabled={isOffline || selected.size === 0}
              onClick={() => void submit()}
            >
              Add
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Search students"
            placeholder="Name, code or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="max-h-[280px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
            {studentsQuery.isLoading ? (
              <Skeleton shape="text" />
            ) : rows.length === 0 ? (
              <p className="p-3 text-center text-[13px] text-text-muted">No matching students.</p>
            ) : (
              rows.map((s) => (
                <div
                  key={s.id}
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-sm px-2 py-1 hover:bg-subtle"
                >
                  <Checkbox
                    label={`${s.name} (${s.code})`}
                    checked={selected.has(s.id)}
                    onCheckedChange={(checked) => toggleStudent(s.id, checked)}
                  />
                  <span className="shrink-0 text-[12px] capitalize text-text-muted">
                    {s.gender ?? '—'}
                  </span>
                </div>
              ))
            )}
          </div>

          <p className="tabular text-[12px] text-text-muted">{selected.size} selected (max 200)</p>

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
