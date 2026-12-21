import { ApiError, formatDate, todayIST, type Reminder, type SafetyClass } from '@pulikkal/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { IconButton } from '../../../components/ui/IconButton';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabs } from '../../../components/ui/Tabs';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useGroups } from '../../groups/api';
import { useSettings } from '../../settings/api';
import { formatEstimateLine } from '../../whatsapp/labels';
import { useCreateSafetyClass, useSafetyCandidates, useUpdateSafetyClass } from '../api';
import { describeReminderSchedule } from '../labels';

export interface SafetyClassDialogProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing?: SafetyClass;
  hasQueuedReminders?: boolean;
  onCreated?: (cls: SafetyClass) => void;
}

export function SafetyClassDialog({
  slug,
  open,
  onOpenChange,
  existing,
  hasQueuedReminders = false,
  onCreated,
}: SafetyClassDialogProps) {
  const isEdit = Boolean(existing);
  const isOffline = useIsOffline();
  const settingsQuery = useSettings(slug);
  const groupsQuery = useGroups(slug, false);
  const createMutation = useCreateSafetyClass(slug);
  const updateMutation = useUpdateSafetyClass(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [name, setName] = useState('');
  const [classDate, setClassDate] = useState(() => todayIST());
  const [startTime, setStartTime] = useState('09:00');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inviteTab, setInviteTab] = useState<'groups' | 'students'>('groups');
  const [selectedGroups, setSelectedGroups] = useState<Set<number>>(() => new Set());
  const [selectedStudents, setSelectedStudents] = useState<Set<number>>(() => new Set());
  const [studentSearch, setStudentSearch] = useState('');
  const [includeAttended, setIncludeAttended] = useState(false);

  const candidatesQuery = useSafetyCandidates(
    slug,
    {
      ...(studentSearch.trim() ? { q: studentSearch.trim() } : {}),
    },
    open && !isEdit,
  );

  useEffect(() => {
    if (!open) return;
    idemKeys.current.clear();
    setError(null);
    setInviteTab('groups');
    setSelectedGroups(new Set());
    setSelectedStudents(new Set());
    setStudentSearch('');
    setIncludeAttended(false);
    setNotify(true);

    if (existing) {
      setName(existing.name);
      setClassDate(existing.class_date);
      setStartTime(existing.start_time);
      setPlace(existing.place ?? '');
      setNote(existing.note ?? '');
      setReminders(existing.reminders.map((r) => ({ ...r })));
    } else {
      const defaults = settingsQuery.data?.safety_class;
      setName(defaults?.default_name ?? 'Road Safety Class');
      setClassDate(todayIST());
      setStartTime('09:00');
      setPlace(defaults?.default_place ?? '');
      setNote('');
      setReminders(
        defaults?.reminders
          ? defaults.reminders.map((r) => ({ ...r }))
          : [{ days_before: 1, time: '18:00' }],
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing?.id]);

  const groups = useMemo(() => groupsQuery.data?.items ?? [], [groupsQuery.data?.items]);
  const candidates = candidatesQuery.data?.items ?? [];

  const estimatedInviteCount = useMemo(() => {
    const ids = new Set<number>(selectedStudents);
    let groupMembersCount = 0;
    for (const g of groups) {
      if (selectedGroups.has(g.id)) groupMembersCount += g.member_count;
    }
    return selectedGroups.size > 0 && selectedStudents.size === 0
      ? groupMembersCount
      : Math.max(ids.size, groupMembersCount + ids.size);
  }, [groups, selectedGroups, selectedStudents]);

  const detailsChanged =
    isEdit &&
    existing &&
    (classDate !== existing.class_date ||
      startTime !== existing.start_time ||
      (place.trim() || null) !== existing.place);

  function addReminder() {
    if (reminders.length >= 4) return;
    setReminders((prev) => [...prev, { days_before: 0, time: '07:00' }]);
  }

  function updateReminder(index: number, patch: Partial<Reminder>) {
    setReminders((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function removeReminder(index: number) {
    setReminders((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit() {
    setError(null);
    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setError('Enter a name (2 to 60 characters).');
      return;
    }
    if (!classDate || (!isEdit && classDate < todayIST())) {
      setError('Choose today or a later date.');
      return;
    }
    if (!startTime) {
      setError('Enter the start time.');
      return;
    }
    if (reminders.length > 4) {
      setError('At most 4 reminders.');
      return;
    }
    for (const r of reminders) {
      if (!Number.isInteger(r.days_before) || r.days_before < 0 || r.days_before > 7) {
        setError('Enter 0 to 7 days.');
        return;
      }
    }

    try {
      if (isEdit && existing) {
        const res = await updateMutation.mutateAsync({
          id: existing.id,
          body: {
            name: trimmedName,
            class_date: classDate,
            start_time: startTime,
            place: place.trim(),
            note: note.trim(),
            reminders,
            ...(detailsChanged && hasQueuedReminders ? { notify } : {}),
          },
        });
        if (res.notified && res.notified.queued > 0) {
          toast.success(`Saved. ${res.notified.queued} students will be told.`);
        } else {
          toast.success('Saved.');
        }
        onOpenChange(false);
        return;
      }

      const res = await sendWithKey(idemKeys.current, 'submit', (key) =>
        createMutation.mutateAsync({
          body: {
            name: trimmedName,
            class_date: classDate,
            start_time: startTime,
            ...(place.trim() ? { place: place.trim() } : {}),
            ...(note.trim() ? { note: note.trim() } : {}),
            reminders,
            ...(selectedGroups.size > 0 ? { group_ids: [...selectedGroups] } : {}),
            ...(selectedStudents.size > 0 ? { student_ids: [...selectedStudents] } : {}),
            include_attended: includeAttended,
          },
          idempotencyKey: key,
        }),
      );

      const leftOutText =
        res.left_out.length > 0
          ? ` ${res.left_out.length} left out because they already attended or are archived.`
          : '';
      toast.success(
        `Class created. ${res.invited} students invited.${leftOutText} Each reminder: ${formatEstimateLine(res.estimate)}`,
      );
      onOpenChange(false);
      // On a phone the dialog gives back its history entry as it closes. The navigation to the new
      // class must come after that, or the give-back undoes it.
      window.setTimeout(() => onCreated?.(res.safety_class), 300);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CLASS_NOT_EDITABLE') {
        setError('A cancelled or finished class cannot be changed.');
      } else {
        toast.error(
          isEdit ? 'Could not save class. Try again.' : 'Could not create class. Try again.',
        );
      }
    }
  }

  const busy = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={isEdit ? 'Edit Road Safety Class' : 'New Road Safety Class'}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={isOffline}
            onClick={() => void handleSubmit()}
          >
            {isEdit ? 'Save' : 'Create class'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            wrapperClassName="sm:col-span-2"
          />
          <DateField
            label="Date"
            required
            min={isEdit ? undefined : todayIST()}
            value={classDate}
            onChange={setClassDate}
          />
          <DateField
            label="Start time"
            variant="time"
            required
            value={startTime}
            onChange={setStartTime}
          />
          <Input
            label="Place"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            wrapperClassName="sm:col-span-2"
          />
          <Textarea
            label="Note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            wrapperClassName="sm:col-span-2"
          />
        </div>

        <div className="space-y-3 rounded-md border border-border bg-subtle p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-text">Reminders (up to 4)</h3>
            <Button
              variant="secondary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              disabled={reminders.length >= 4}
              onClick={addReminder}
            >
              Add reminder
            </Button>
          </div>
          {reminders.length === 0 ? (
            <p className="text-[13px] text-text-muted">No reminders added.</p>
          ) : (
            <div className="space-y-3">
              {reminders.map((r, idx) => {
                const sched = describeReminderSchedule(classDate, startTime, r);
                return (
                  <div
                    key={idx}
                    className="space-y-1.5 rounded-sm border border-border bg-surface p-3"
                  >
                    <div className="flex flex-wrap items-end gap-2">
                      <Input
                        label="Days before"
                        type="number"
                        min={0}
                        max={7}
                        value={String(r.days_before)}
                        onChange={(e) =>
                          updateReminder(idx, { days_before: Number(e.target.value || 0) })
                        }
                        wrapperClassName="w-[110px]"
                      />
                      <DateField
                        label="Time"
                        variant="time"
                        value={r.time}
                        onChange={(v) => updateReminder(idx, { time: v })}
                        wrapperClassName="w-[140px]"
                      />
                      <IconButton
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove reminder ${idx + 1}`}
                        title="Remove reminder"
                        icon={<Trash2 className="h-4 w-4" />}
                        onClick={() => removeReminder(idx)}
                      />
                    </div>
                    <p
                      className={`text-[12px] font-medium ${
                        sched.ignored ? 'text-danger-text' : 'text-text-secondary'
                      }`}
                    >
                      {sched.text}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {isEdit && detailsChanged && hasQueuedReminders && (
          <Checkbox
            label="Tell the invited students about the change on WhatsApp"
            checked={notify}
            onCheckedChange={setNotify}
          />
        )}

        {!isEdit && (
          <div className="space-y-3">
            <h3 className="text-[13px] font-bold text-text">Invitees</h3>
            <Tabs
              value={inviteTab}
              onValueChange={(v) => setInviteTab(v as 'groups' | 'students')}
              items={[
                {
                  value: 'groups',
                  label: 'By group',
                  content: (
                    <div className="max-h-[200px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
                      {groups.length === 0 ? (
                        <p className="p-2 text-[13px] text-text-muted">No groups available.</p>
                      ) : (
                        groups.map((g) => (
                          <div
                            key={g.id}
                            className="flex min-h-[44px] items-center justify-between gap-2 px-2"
                          >
                            <Checkbox
                              label={g.name}
                              checked={selectedGroups.has(g.id)}
                              onCheckedChange={(checked) => {
                                setSelectedGroups((prev) => {
                                  const next = new Set(prev);
                                  if (checked) next.add(g.id);
                                  else next.delete(g.id);
                                  return next;
                                });
                              }}
                            />
                            <span className="tabular text-[12px] text-text-muted">
                              {g.member_count} {g.member_count === 1 ? 'member' : 'members'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  ),
                },
                {
                  value: 'students',
                  label: 'Pick students',
                  content: (
                    <div className="space-y-2">
                      <Input
                        label="Search students"
                        placeholder="Name, code or phone…"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                      />
                      <div className="max-h-[200px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
                        {candidatesQuery.isLoading ? (
                          <Skeleton shape="text" />
                        ) : candidates.length === 0 ? (
                          <p className="p-2 text-[13px] text-text-muted">No students found.</p>
                        ) : (
                          candidates.map((c) => (
                            <div
                              key={c.id}
                              className="flex min-h-[44px] items-center justify-between gap-2 px-2"
                            >
                              <Checkbox
                                label={`${c.name} (${c.code})`}
                                checked={selectedStudents.has(c.id)}
                                onCheckedChange={(checked) => {
                                  setSelectedStudents((prev) => {
                                    const next = new Set(prev);
                                    if (checked) next.add(c.id);
                                    else next.delete(c.id);
                                    return next;
                                  });
                                }}
                              />
                              {c.attended_on && (
                                <span className="shrink-0 text-[12px] font-medium text-success-text">
                                  Attended {formatDate(c.attended_on)}
                                </span>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ),
                },
              ]}
            />
            <Checkbox
              label="Also invite students who have already attended"
              checked={includeAttended}
              onCheckedChange={setIncludeAttended}
            />
            <p className="text-[13px] font-semibold text-text">
              {estimatedInviteCount} {estimatedInviteCount === 1 ? 'student' : 'students'} will be
              invited.
            </p>
          </div>
        )}
      </div>
    </Dialog>
  );
}
