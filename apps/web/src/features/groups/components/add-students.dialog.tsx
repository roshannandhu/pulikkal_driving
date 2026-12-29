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
import { genderMismatchText } from '../labels';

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
  const [confirmMismatchOpen, setConfirmMismatchOpen] = useState(false);
  const [genderError, setGenderError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSearch('');
      setSelected(new Set());
      setConfirmMismatchOpen(false);
      setGenderError(null);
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
    setGenderError(null);
    try {
      const body = {
        student_ids: [...selected],
        ...(confirmed ? { confirm: confirmed } : {}),
      };
      const res = await sendWithKey(idemKeys.current, 'addStudents:' + group.id, body, (key) =>
        addMutation.mutateAsync({
          id: group.id,
          body,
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
      } else if (err instanceof ApiError && err.code === 'GENDER_REQUIRED') {
        // The server's message names the students; nothing was added and the dialog stays (BR-GRP-05, D-129).
        setConfirmMismatchOpen(false);
        setGenderError(err.message);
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
          {genderError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {genderError}
            </div>
          )}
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
                    // A student with no gender can never be put in a group (BR-GRP-05, D-129).
                    disabled={s.gender === null}
                    onCheckedChange={(checked) => toggleStudent(s.id, checked)}
                  />
                  <span
                    className={`shrink-0 text-[12px] text-text-muted${s.gender ? ' capitalize' : ''}`}
                  >
                    {s.gender ?? 'Set gender first'}
                  </span>
                </div>
              ))
            )}
          </div>

          <p className="tabular text-[12px] text-text-muted">{selected.size} selected (max 200)</p>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmMismatchOpen}
        onOpenChange={setConfirmMismatchOpen}
        softRules={[{ code: 'GENDER_MISMATCH', message: genderMismatchText() }]}
        loading={addMutation.isPending}
        onConfirm={() => void submit(['GENDER_MISMATCH'])}
      />
    </>
  );
}
