import { ApiError, formatDate, type Attendance } from '@pulikkal/shared';
import { ArrowLeft, CalendarDays, MapPin, MessageSquare, Pencil, Phone, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { SAFETY_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabs } from '../../../components/ui/Tabs';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { useGroups } from '../../groups/api';
import { useMarkWaMessageSent, useWaMessages } from '../../whatsapp/api';
import {
  useAddSafetyInvitees,
  useCancelSafetyClass,
  useRemoveSafetyInvitee,
  useSafetyCandidates,
  useSafetyClassDetail,
} from '../api';
import { AttendanceList } from '../components/AttendanceList';
import { NextClassDialog } from '../components/next-class.dialog';
import { SafetyClassDialog } from '../components/safety-class.dialog';
import { describeReminderSchedule, formatTime12h, formatWeekdayDate } from '../labels';

/**
 * SCR-SAFETY-DETAIL part 1 (docs/09 §5, P5-T12): Header, actions, invitees list.
 * Attendance marking, Reminders card and "Reminder did not reach" are added in step F11-S11.
 */
export function SafetyDetailPage() {
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const { slug = '', id = '' } = useParams<{ slug: string; id: string }>();
  const navigate = useNavigate();
  const classId = /^[1-9]\d*$/.test(id) ? Number(id) : null;
  const isOffline = useIsOffline();

  const detailQuery = useSafetyClassDetail(slug, classId);
  const groupsQuery = useGroups(slug, false);
  const cancelMutation = useCancelSafetyClass(slug);
  const addInviteesMutation = useAddSafetyInvitees(slug);
  const removeInviteeMutation = useRemoveSafetyInvitee(slug);
  const markSentMutation = useMarkWaMessageSent(slug);
  const expiredQuery = useWaMessages(slug, {
    status: 'expired',
    related_type: 'safety_class',
    related_id: classId ? String(classId) : undefined,
  });

  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelNotify, setCancelNotify] = useState(true);
  const [nextOpen, setNextOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addTab, setAddTab] = useState<'groups' | 'students'>('groups');
  const [selectedGroups, setSelectedGroups] = useState<Set<number>>(() => new Set());
  const [selectedStudents, setSelectedStudents] = useState<Set<number>>(() => new Set());
  const [studentSearch, setStudentSearch] = useState('');
  const [includeAttended, setIncludeAttended] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<Attendance | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const candidatesQuery = useSafetyCandidates(
    slug,
    { ...(studentSearch.trim() ? { q: studentSearch.trim() } : {}) },
    addOpen,
  );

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
  const hasQueuedReminders = remindersSent.some((r) => r.queued > 0);
  const isCancelled = cls.status === 'cancelled';
  const carryOverCount = attendance.filter((a) => a.status !== 'present').length;
  const statusDesc = SAFETY_STATUS_BADGE[cls.status];
  const groups = groupsQuery.data?.items ?? [];
  const candidates = candidatesQuery.data?.items ?? [];
  const expiredRows = (expiredQuery.data?.pages ?? []).flatMap((p) => p.items);

  async function handleMarkReminderSent(outboxId: number) {
    try {
      await markSentMutation.mutateAsync(outboxId);
      toast.success('Marked as sent.');
      void expiredQuery.refetch();
      void detailQuery.refetch();
    } catch {
      toast.error('Could not update reminder. Try again.');
    }
  }

  async function handleCancel() {
    if (!cls) return;
    setErrorBanner(null);
    try {
      const res = await cancelMutation.mutateAsync({
        id: cls.id,
        body: { notify: cancelNotify },
      });
      const told =
        res.notified && res.notified.queued > 0 ? ` ${res.notified.queued} students told.` : '';
      toast.success(`Class cancelled.${told}`);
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
        <Link
          to={`/b/${slug}/safety-classes`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-text-secondary hover:text-text md:min-h-0"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Road Safety Class
        </Link>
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
            <CardBody>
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
              <CardTitle as="h2">Reminder did not reach</CardTitle>
            </CardHeader>
            <CardBody>
              {expiredRows.length === 0 ? (
                <p className="text-[13px] text-text-muted">No expired reminders for this class.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {expiredRows.map((msg) => (
                    <li key={msg.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold text-text">{msg.student?.name ?? msg.target}</p>
                        <p className="tabular text-[12px] text-text-muted">{msg.target}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {msg.target_type === 'phone' && (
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
                          onClick={() => void handleMarkReminderSent(msg.id)}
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

      <SafetyClassDialog
        slug={slug}
        existing={cls}
        hasQueuedReminders={hasQueuedReminders}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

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
            Cancel this class? Reminders not yet sent are stopped.
          </p>
          <Checkbox
            label="Tell the invited students on WhatsApp"
            checked={cancelNotify}
            onCheckedChange={setCancelNotify}
          />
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
          <Tabs
            value={addTab}
            onValueChange={(v) => setAddTab(v as 'groups' | 'students')}
            items={[
              {
                value: 'groups',
                label: 'By group',
                content: (
                  <div className="max-h-[220px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
                    {groups.length === 0 ? (
                      <p className="p-2 text-[13px] text-text-muted">No groups available.</p>
                    ) : (
                      groups.map((g) => (
                        <div
                          key={g.id}
                          className="flex min-h-[44px] items-center justify-between px-2"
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
                            {g.member_count}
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
                    <div className="max-h-[220px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
                      {candidatesQuery.isLoading ? (
                        <Skeleton shape="text" />
                      ) : (
                        candidates.map((c) => (
                          <div
                            key={c.id}
                            className="flex min-h-[44px] items-center justify-between px-2"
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
                              <span className="text-[12px] text-success-text">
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
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title={removeTarget ? `Remove ${removeTarget.student.name}?` : 'Remove student?'}
        consequence={
          removeTarget
            ? `Remove ${removeTarget.student.name} from this class? Their reminders are stopped.`
            : ''
        }
        confirmLabel="Remove"
        confirmVariant="danger-outline"
        loading={removeInviteeMutation.isPending}
        onConfirm={() => void confirmRemove()}
      />
    </div>
  );
}
