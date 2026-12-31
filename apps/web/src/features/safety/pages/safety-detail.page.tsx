import { ApiError, type Attendance } from '@pulikkal/shared';
import { CalendarDays, MapPin, MessageSquare, Pencil, Phone, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { SAFETY_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { BackButton } from '../../../lib/back-navigation';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { useMarkWaMessageSent, useWaMessages } from '../../whatsapp/api';
import { messageTypeLabel } from '../../whatsapp/labels';
import {
  useAddSafetyInvitees,
  useCancelSafetyClass,
  useRemoveSafetyInvitee,
  useSafetyClassDetail,
} from '../api';
import { AttendanceList } from '../components/AttendanceList';
import { InviteePicker } from '../components/InviteePicker';
import { NextClassDialog } from '../components/next-class.dialog';
import { SafetyClassDialog } from '../components/safety-class.dialog';
import { describeReminderSchedule, formatTime12h, formatWeekdayDate } from '../labels';

/**
 * SCR-SAFETY-DETAIL (docs/09 §5, P5-T12; D-143): header with the groups the class tells, actions,
 * attendance, the Reminders card and "Message did not reach".
 */
export function SafetyDetailPage() {
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const { slug = '', id = '' } = useParams<{ slug: string; id: string }>();
  const navigate = useNavigate();
  const classId = /^[1-9]\d*$/.test(id) ? Number(id) : null;
  const isOffline = useIsOffline();

  const detailQuery = useSafetyClassDetail(slug, classId);
  const cancelMutation = useCancelSafetyClass(slug);
  const addInviteesMutation = useAddSafetyInvitees(slug);
  const removeInviteeMutation = useRemoveSafetyInvitee(slug);
  const markSentMutation = useMarkWaMessageSent(slug);
  // D-143: every message of the class; the card shows those that failed or expired.
  // ponytail: one page of 200, the most EP-WA-06 gives. Read more pages if a class ever has more.
  const messagesQuery = useWaMessages(slug, {
    related_type: 'safety_class',
    related_id: classId ? String(classId) : undefined,
    limit: '200',
  });

  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelNotify, setCancelNotify] = useState(true);
  const [nextOpen, setNextOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [selectedGroups, setSelectedGroups] = useState<Set<number>>(() => new Set());
  const [selectedStudents, setSelectedStudents] = useState<Set<number>>(() => new Set());
  const [includeAttended, setIncludeAttended] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<Attendance | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  if (classId === null) {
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
        icon={<CalendarDays className="h-6 w-6" />}
        message="Could not load Road Safety Class."
        primaryAction={{ label: 'Try again', onClick: () => void detailQuery.refetch() }}
      />
    );
  }

  const cls = detailQuery.data?.safety_class;
  if (!cls) {
    return <NotFoundPage />;
  }

  const attendance = detailQuery.data?.attendance ?? [];
  const remindersSent = detailQuery.data?.reminders_sent ?? [];
  const isCancelled = cls.status === 'cancelled';
  const carryOverCount = attendance.filter((a) => a.status !== 'present').length;
  const statusDesc = SAFETY_STATUS_BADGE[cls.status];
  // D-143: the class tells its groups; with no group no WhatsApp message goes.
  const hasGroups = cls.groups.length > 0;
  const unreachedRows = (messagesQuery.data?.pages ?? [])
    .flatMap((p) => p.items)
    .filter((m) => m.status === 'failed' || m.status === 'expired');

  async function handleMarkSent(outboxId: number) {
    try {
      await markSentMutation.mutateAsync(outboxId);
      toast.success('Marked as sent.');
      void messagesQuery.refetch();
      void detailQuery.refetch();
    } catch {
      toast.error('Could not update this message. Try again.');
    }
  }

  async function handleCopyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Message text copied.');
    } catch {
      toast.error('Could not copy the text.');
    }
  }

  async function handleCancel() {
    if (!cls) return;
    setErrorBanner(null);
    try {
      const res = await cancelMutation.mutateAsync({
        id: cls.id,
        body: { notify: hasGroups && cancelNotify },
      });
      toast.success(
        res.notified && res.notified.queued > 0
          ? 'Class cancelled. The groups will be told.'
          : 'Class cancelled.',
      );
      setCancelOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CLASS_NOT_EDITABLE') {
        setErrorBanner('A cancelled or finished class cannot be changed.');
        setCancelOpen(false);
      } else {
        toast.error('Could not cancel class. Try again.');
      }
    }
  }

  async function handleAddInvitees() {
    if (!cls || (selectedGroups.size === 0 && selectedStudents.size === 0)) return;
    try {
      const body = {
        ...(selectedGroups.size > 0 ? { group_ids: [...selectedGroups] } : {}),
        ...(selectedStudents.size > 0 ? { student_ids: [...selectedStudents] } : {}),
        include_attended: includeAttended,
      };
      const res = await sendWithKey(idemKeys.current, 'addInvitees:' + cls.id, body, (key) =>
        addInviteesMutation.mutateAsync({
          id: cls.id,
          body,
          idempotencyKey: key,
        }),
      );
      const leftOutText = res.left_out.length > 0 ? ` ${res.left_out.length} left out.` : '';
      toast.success(`${res.invited} students added.${leftOutText}`);
      setAddOpen(false);
      setSelectedGroups(new Set());
      setSelectedStudents(new Set());
    } catch {
      toast.error('Could not add students. Try again.');
    }
  }

  async function confirmRemove() {
    if (!cls || !removeTarget) return;
    setErrorBanner(null);
    try {
      await removeInviteeMutation.mutateAsync({
        classId: cls.id,
        studentId: removeTarget.student.id,
      });
      toast.success(`Removed ${removeTarget.student.name}.`);
      setRemoveTarget(null);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVITEE_MARKED') {
        setErrorBanner('This student is already marked. Change the mark instead.');
      } else {
        toast.error('Could not remove student. Try again.');
      }
      setRemoveTarget(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <BackButton
          fallback={`/b/${slug}/safety-classes`}
          fallbackLabel="Back to Road Safety Class"
        />
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="rounded-sm border border-red-border bg-red-soft px-4 py-3 text-[13px] font-medium text-danger-text"
        >
          {errorBanner}
        </div>
      )}

      <div className="pb-2">
        <Card>
          <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusDesc.tone}>{statusDesc.label}</Badge>
                <Badge tone="neutral">Invited {cls.counts.invited}</Badge>
                <Badge tone="success">Present {cls.counts.present}</Badge>
                <Badge tone="danger">Absent {cls.counts.absent}</Badge>
              </div>
              <h1 className="break-words font-display text-[26px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
                {cls.name}
              </h1>
              <p className="text-[13px] text-text-secondary">
                {formatWeekdayDate(cls.class_date)} · {formatTime12h(cls.start_time)}
              </p>
              {cls.place && (
                <p className="inline-flex items-center gap-1.5 text-[13px] text-text-secondary">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{cls.place}</span>
                </p>
              )}
              {cls.note && <p className="text-[13px] text-text-muted">{cls.note}</p>}
              {hasGroups ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] text-text-secondary">Tells on WhatsApp:</span>
                  {cls.groups.map((g) => (
                    // A group name can be 60 characters: on a phone it is cut with "…" in the card.
                    <Badge key={g.id} variant="chip" className="max-w-full [&>span]:truncate">
                      {g.name}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="rounded-sm bg-warning-soft px-2.5 py-1.5 text-[13px] font-medium text-warning-text">
                  No WhatsApp group, so nobody is told on WhatsApp. Tick a group under Add students.
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<Pencil className="h-3.5 w-3.5" />}
                disabled={isOffline || isCancelled}
                onClick={() => setEditOpen(true)}
              >
                Edit
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                disabled={isOffline || isCancelled}
                onClick={() => setAddOpen(true)}
              >
                Add students
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isOffline}
                onClick={() => setNextOpen(true)}
              >
                Create next class
              </Button>
              <Button
                variant="danger-outline"
                size="sm"
                disabled={isOffline || isCancelled}
                onClick={() => {
                  setCancelNotify(true);
                  setCancelOpen(true);
                }}
              >
                Cancel class
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <AttendanceList
            slug={slug}
            safetyClass={cls}
            attendance={attendance}
            onRemoveInvitee={setRemoveTarget}
            onAddStudents={() => setAddOpen(true)}
          />
        </div>

        <div className="space-y-5 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle as="h2">Reminders</CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              {!hasGroups && (
                <p className="text-[13px] text-text-secondary">
                  No group is linked, so no reminder is sent.
                </p>
              )}
              {cls.reminders.length === 0 ? (
                <p className="text-[13px] text-text-muted">No reminders set for this class.</p>
              ) : (
                <ul className="space-y-3">
                  {cls.reminders.map((rem, idx) => {
                    const sched = describeReminderSchedule(cls.class_date, cls.start_time, rem);
                    const stats = remindersSent.find((s) => s.index === idx);
                    const hasStats =
                      stats &&
                      (stats.queued > 0 || stats.sent > 0 || stats.failed > 0 || stats.expired > 0);
                    return (
                      <li key={idx} className="rounded-sm border border-border bg-subtle p-3">
                        <p className="text-[13px] font-semibold text-text">
                          {rem.days_before === 0
                            ? 'Same day'
                            : `${rem.days_before} ${rem.days_before === 1 ? 'day' : 'days'} before`}{' '}
                          at {formatTime12h(rem.time)}
                          {sched.dateLabel ? ` (${sched.dateLabel})` : ''}
                        </p>
                        {sched.ignored ? (
                          <p className="mt-1 text-[12px] font-medium text-danger-text">
                            Ignored: after the class starts
                          </p>
                        ) : hasStats && stats ? (
                          <p className="tabular mt-1 text-[12px] text-text-secondary">
                            Queued {stats.queued} · Sent {stats.sent} · Failed {stats.failed} ·
                            Expired {stats.expired}
                          </p>
                        ) : sched.dueIn ? (
                          <p className="mt-1 text-[12px] text-text-muted">{sched.dueIn}</p>
                        ) : (
                          <p className="mt-1 text-[12px] text-text-muted">{sched.text}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle as="h2">Message did not reach</CardTitle>
            </CardHeader>
            <CardBody>
              {unreachedRows.length === 0 ? (
                <p className="text-[13px] text-text-muted">
                  No message failed or expired for this class.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {unreachedRows.map((msg) => (
                    <li key={msg.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold text-text">
                          {msg.target_type === 'group'
                            ? (msg.group_name ?? 'WhatsApp group')
                            : (msg.student?.name ?? msg.target)}
                        </p>
                        <p className="tabular text-[12px] text-text-muted">
                          {msg.target_type === 'group'
                            ? messageTypeLabel(msg.template_kind)
                            : msg.target}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {msg.target_type === 'group' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleCopyText(msg.body)}
                          >
                            Copy text
                          </Button>
                        ) : (
                          <a
                            href={`tel:+91${msg.target}`}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 text-[13px] font-semibold text-text hover:bg-subtle md:min-h-[32px]"
                          >
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            Call
                          </a>
                        )}
                        {msg.manual_link && (
                          <Button
                            variant="whatsapp"
                            size="sm"
                            icon={<MessageSquare className="h-3.5 w-3.5" />}
                            onClick={() =>
                              window.open(msg.manual_link!, '_blank', 'noopener,noreferrer')
                            }
                          >
                            Open in WhatsApp
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isOffline || markSentMutation.isPending}
                          onClick={() => void handleMarkSent(msg.id)}
                        >
                          Mark as sent
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <SafetyClassDialog slug={slug} existing={cls} open={editOpen} onOpenChange={setEditOpen} />

      <NextClassDialog
        slug={slug}
        sourceClass={cls}
        carryOverCount={carryOverCount}
        open={nextOpen}
        onOpenChange={setNextOpen}
        onCreated={(next) => navigate(`/b/${slug}/safety-classes/${next.id}`)}
      />

      <Dialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        size="sm"
        title="Cancel this class?"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={cancelMutation.isPending}
              onClick={() => setCancelOpen(false)}
            >
              Go back
            </Button>
            <Button
              variant="danger-outline"
              loading={cancelMutation.isPending}
              disabled={isOffline}
              onClick={() => void handleCancel()}
            >
              Cancel class
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-[14px] text-text-secondary">
            Cancel this class? Messages not yet sent are stopped.
          </p>
          {hasGroups && (
            <Checkbox
              label="Tell the groups on WhatsApp"
              checked={cancelNotify}
              onCheckedChange={setCancelNotify}
            />
          )}
        </div>
      </Dialog>

      <Dialog
        open={addOpen}
        onOpenChange={setAddOpen}
        size="md"
        title="Add students"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={addInviteesMutation.isPending}
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={addInviteesMutation.isPending}
              disabled={isOffline || (selectedGroups.size === 0 && selectedStudents.size === 0)}
              onClick={() => void handleAddInvitees()}
            >
              Add
            </Button>
          </>
        }
      >
        <div className="space-y-3">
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
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title={removeTarget ? `Remove ${removeTarget.student.name}?` : 'Remove student?'}
        consequence={removeTarget ? `Remove ${removeTarget.student.name} from this class?` : ''}
        confirmLabel="Remove"
        confirmVariant="danger-outline"
        loading={removeInviteeMutation.isPending}
        onConfirm={() => void confirmRemove()}
      />
    </div>
  );
}
