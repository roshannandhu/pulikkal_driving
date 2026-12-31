import {
  ApiError,
  isGroupUsable,
  todayIST,
  type Reminder,
  type SafetyClass,
} from '@pulikkal/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { IconButton } from '../../../components/ui/IconButton';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useGroups } from '../../groups/api';
import { useSettings } from '../../settings/api';
import { formatEstimateLine } from '../../whatsapp/labels';
import { useCreateSafetyClass, useUpdateSafetyClass } from '../api';
import { describeReminderSchedule } from '../labels';
import { InviteePicker } from './InviteePicker';

export interface SafetyClassDialogProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing?: SafetyClass;
  onCreated?: (cls: SafetyClass) => void;
}

export function SafetyClassDialog({
  slug,
  open,
  onOpenChange,
  existing,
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

  const [selectedGroups, setSelectedGroups] = useState<Set<number>>(() => new Set());
  const [selectedStudents, setSelectedStudents] = useState<Set<number>>(() => new Set());
  const [includeAttended, setIncludeAttended] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSelectedGroups(new Set());
    setSelectedStudents(new Set());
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
  // D-143: only a ticked group that has a WhatsApp link is told.
  const tellsAGroup = groups.some((g) => selectedGroups.has(g.id) && isGroupUsable(g.wa_status));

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

  // D-143: a change of date, time or place can be told to the class's groups, when it has one.
  const canNotify =
    existing !== undefined &&
    existing.groups.length > 0 &&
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
            ...(canNotify ? { notify } : {}),
          },
        });
        toast.success(
          res.notified && res.notified.queued > 0 ? 'Saved. The groups will be told.' : 'Saved.',
        );
        onOpenChange(false);
        return;
      }

      const body = {
        name: trimmedName,
        class_date: classDate,
        start_time: startTime,
        ...(place.trim() ? { place: place.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        reminders,
        ...(selectedGroups.size > 0 ? { group_ids: [...selectedGroups] } : {}),
        ...(selectedStudents.size > 0 ? { student_ids: [...selectedStudents] } : {}),
        include_attended: includeAttended,
      };
      const res = await sendWithKey(idemKeys.current, 'submit', body, (key) =>
        createMutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );

      const leftOutText =
        res.left_out.length > 0
          ? ` ${res.left_out.length} left out because they already attended or are archived.`
          : '';
      // D-143: `estimate.count` is the number of group messages queued now.
      const waText =
        res.estimate.count > 0
          ? `The groups are told: ${formatEstimateLine(res.estimate)}`
          : 'No WhatsApp message was queued.';
      toast.success(`Class created. ${res.invited} students invited.${leftOutText} ${waText}`);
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
          {!isEdit && (
            <p className="text-[13px] text-text-secondary">
              The groups are told once now, when you create the class. Each reminder tells them
              again.
            </p>
          )}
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

        {canNotify && (
          <Checkbox
            label="Tell the groups about the change on WhatsApp"
            checked={notify}
            onCheckedChange={setNotify}
          />
        )}

        {!isEdit && (
          <div className="space-y-3">
            <h3 className="text-[13px] font-bold text-text">Invitees</h3>
            <InviteePicker
              slug={slug}
              selectedGroups={selectedGroups}
              setSelectedGroups={setSelectedGroups}
              selectedStudents={selectedStudents}
              setSelectedStudents={setSelectedStudents}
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
            {!tellsAGroup && (
              <p className="rounded-sm bg-warning-soft px-2.5 py-1.5 text-[13px] font-medium text-warning-text">
                No group is ticked, so no WhatsApp message will go.
              </p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
