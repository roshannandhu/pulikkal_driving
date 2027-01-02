import {
  type Payment,
  ApiError,
  formatDate,
  formatINR,
  formatPhoneDisplay,
  type AuditEntry,
  type Student,
  categoryHasClasses,
  categoryHasLicence,
  classSplitLine,
  feeBeforeDiscount,
  studentCategoryLabel,
  studentMarkVariant,
} from '@pulikkal/shared';
import {
  Archive,
  ExternalLink,
  FileText,
  IndianRupee,
  MessageSquare,
  TriangleAlert,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Avatar } from '../../../components/ui/Avatar';
import { Badge } from '../../../components/ui/Badge';
import {
  CLASS_STATUS_BADGE,
  PAYMENT_STATUS_BADGE,
  STAGE_BADGE,
  STUDENT_FLAG_BADGE,
} from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LoadMore } from '../../../components/ui/LoadMore';
import { LPlate } from '../../../components/ui/LPlate';
import { ProgressRing } from '../../../components/ui/ProgressRing';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabs, type TabItem } from '../../../components/ui/Tabs';
import { Timeline, type TimelineItem } from '../../../components/ui/Timeline';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { BackButton } from '../../../lib/back-navigation';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { ClassesTab } from '../../classes/components/ClassesTab';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { AddToGroupDialog } from '../../groups/components/add-to-group.dialog';
import { GroupChip } from '../../groups/components/GroupChip';
import { usePayments } from '../../payments/api';
import { CancelPaymentDialog } from '../../payments/components/cancel-payment.dialog';
import { PaymentsTable } from '../../payments/components/PaymentsTable';
import { useSettings } from '../../settings/api';
import { useSendTemplate, useStudentMessages } from '../../whatsapp/api';
import { MessagesTable } from '../../whatsapp/components/MessagesTable';
import { formatSkipReason } from '../../whatsapp/labels';
import { useStudent, useStudentHistory } from '../api';
import { StaffStudentActions } from '../components/StaffStudentActions';
import { GENDER_LABELS, licenceClassLabel } from '../labels';

function isStaffStudent(val: unknown): val is Student {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

function HistoryDetails({ entry }: { entry: AuditEntry }) {
  const before = (entry.before ?? {}) as Record<string, unknown>;
  const after = (entry.after ?? {}) as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  if (keys.length === 0) return null;

  return (
    <dl className="space-y-1.5">
      {keys.map((k) => (
        <div key={k} className="grid grid-cols-1 gap-1 sm:grid-cols-3">
          <dt className="font-semibold text-text">{k}</dt>
          <dd className="text-text-muted">{before[k] === undefined ? '—' : String(before[k])}</dd>
          <dd className="font-medium text-text">
            {after[k] === undefined ? '—' : String(after[k])}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * SCR-STUDENT-PROFILE (docs/09 §5): Header, actions, Overview, and History tabs.
 */
export function StudentProfilePage() {
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const { slug = '', id: rawId = '' } = useParams<{ slug: string; id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isOffline = useIsOffline();

  const studentId = /^[1-9]\d*$/.test(rawId) ? Number(rawId) : null;
  const studentQuery = useStudent(slug, studentId);
  const settingsQuery = useSettings(slug);
  const historyQuery = useStudentHistory(slug, studentId ?? 0);
  const paymentsQuery = usePayments(slug, {
    student_id: studentId ? String(studentId) : undefined,
    opening: 'yes',
    voided: 'all',
  });
  const messagesQuery = useStudentMessages(slug, studentId);

  const sendTemplateMutation = useSendTemplate(slug);

  const [addToGroupOpen, setAddToGroupOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Payment | null>(null);

  const activeTab = (() => {
    const t = searchParams.get('tab');
    if (t === 'payments' || t === 'classes' || t === 'messages' || t === 'history') {
      return t;
    }
    return 'overview';
  })();

  function setTab(next: string) {
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === 'overview') p.delete('tab');
        else p.set('tab', next);
        return p;
      },
      { replace: true },
    );
  }

  if (studentId === null) {
    return <NotFoundPage />;
  }

  if (studentQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton shape="stat" />
        <Skeleton shape="table" />
      </div>
    );
  }

  if (studentQuery.isError) {
    if (studentQuery.error instanceof ApiError && studentQuery.error.status === 404) {
      return <NotFoundPage />;
    }
    return (
      <EmptyState
        icon={<TriangleAlert className="h-6 w-6" />}
        message="Could not load student."
        primaryAction={{ label: 'Try again', onClick: () => void studentQuery.refetch() }}
      />
    );
  }

  const student =
    studentQuery.data && isStaffStudent(studentQuery.data.student)
      ? studentQuery.data.student
      : null;

  if (!student) {
    return <NotFoundPage />;
  }

  const isArchived = student.status === 'archived';
  const payBadge = PAYMENT_STATUS_BADGE[student.money.payment_status];
  const stageBadge = STAGE_BADGE[student.stage];
  const licenceClasses = settingsQuery.data?.licence_classes;

  async function handleResendWelcome() {
    if (!student) return;
    try {
      const body = { kind: 'welcome' as const, student_ids: [student.id], dry_run: false };
      const res = await sendWithKey(idemKeys.current, 'welcome', body, (key) =>
        sendTemplateMutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      if (res.queued > 0) {
        toast.success('Welcome message queued.');
      } else if (res.skipped[0]) {
        toast.info(formatSkipReason(res.skipped[0].reason));
      } else {
        toast.info('Welcome message was not queued.');
      }
    } catch {
      toast.error('Could not resend welcome message. Try again.');
    }
  }

  const safetyText =
    student.safety.state === 'attended'
      ? `Attended on ${formatDate(student.safety.date)}`
      : student.safety.state === 'invited'
        ? `Invited for ${formatDate(student.safety.date)}`
        : 'Not attended yet';

  const historyItems: TimelineItem[] = (historyQuery.data?.pages ?? [])
    .flatMap((p) => p.items)
    .map((entry) => ({
      id: String(entry.id),
      title: entry.summary,
      meta: `${entry.actor_name} · ${formatDate(entry.at)}`,
      details: entry.before || entry.after ? <HistoryDetails entry={entry} /> : undefined,
    }));

  const tabItems: TabItem[] = [
    {
      value: 'overview',
      label: 'Overview',
      content: (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left details */}
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle as="h2">Student details</CardTitle>
            </CardHeader>
            <CardBody>
              <dl className="divide-y divide-border text-[14px]">
                {[
                  ['Code', student.code],
                  ['Type', studentCategoryLabel(student.category)],
                  ['Licence class', licenceClassLabel(student.licence_class, licenceClasses)],
                  ['WhatsApp', formatPhoneDisplay(student.whatsapp)],
                  [
                    'Alternative phone',
                    student.alt_phone ? formatPhoneDisplay(student.alt_phone) : '—',
                  ],
                  ['Gender', student.gender ? GENDER_LABELS[student.gender] : '—'],
                  ['Date of birth', student.dob ? formatDate(student.dob) : '—'],
                  ['Enrolment date', formatDate(student.enrol_date)],
                  ['Licence application no.', student.licence_app_no ?? '—'],
                  ...(categoryHasLicence(student.category)
                    ? [
                        ['Licence number', student.licence_no ?? '—'],
                        [
                          'Licence issued on',
                          student.licence_issued_on ? formatDate(student.licence_issued_on) : '—',
                        ],
                      ]
                    : []),
                  ...(categoryHasLicence(student.category)
                    ? [
                        [
                          "Learner's test date",
                          student.learners_test_date ? formatDate(student.learners_test_date) : '—',
                        ],
                        [
                          "Learner's test passed on",
                          student.learners_passed_on ? formatDate(student.learners_passed_on) : '—',
                        ],
                        [
                          'Driving test date',
                          student.test_date ? formatDate(student.test_date) : '—',
                        ],
                      ]
                    : []),
                  ['Address', student.address ?? '—'],
                  ['Notes', student.notes ?? '—'],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="grid grid-cols-1 gap-0.5 py-2.5 sm:grid-cols-3 sm:gap-3"
                  >
                    <dt className="text-[13px] font-medium text-text-muted">{label}</dt>
                    <dd className="break-words text-text sm:col-span-2">{val}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>

          {/* Right summary cards */}
          <div className="space-y-4 lg:col-span-6">
            <Card>
              <CardHeader>
                <CardTitle as="h2">Fee</CardTitle>
              </CardHeader>
              <CardBody className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-text-muted">Status</span>
                  <Badge tone={payBadge.tone}>{payBadge.label}</Badge>
                </div>
                {student.discount_paise > 0 && (
                  <div className="space-y-0.5 text-[13px] text-text-secondary">
                    <p className="tabular">
                      Standard fee{' '}
                      <span className="font-semibold text-text">
                        {formatINR(
                          feeBeforeDiscount(student.money.total_fee_paise, student.discount_paise),
                        )}
                      </span>
                    </p>
                    <p className="tabular">
                      Discount{' '}
                      <span className="font-semibold text-text">
                        {formatINR(student.discount_paise)}
                      </span>
                      {student.discount_reason ? ` · ${student.discount_reason}` : ''}
                    </p>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2 rounded-sm bg-subtle p-3 text-center">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.04em] text-text-muted">Total</p>
                    <p className="tabular text-[15px] font-bold text-text">
                      {formatINR(student.money.total_fee_paise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.04em] text-text-muted">Paid</p>
                    <p className="tabular text-[15px] font-bold text-success-text">
                      {formatINR(student.money.paid_paise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.04em] text-text-muted">
                      Balance
                    </p>
                    <p className="tabular text-[15px] font-bold text-danger-text">
                      {formatINR(student.money.balance_paise)}
                    </p>
                  </div>
                </div>
              </CardBody>
            </Card>

            {student.classes && (
              <Card>
                <CardHeader
                  action={
                    <Button variant="ghost" size="sm" onClick={() => setTab('classes')}>
                      Open classes
                    </Button>
                  }
                >
                  <CardTitle as="h2">Classes</CardTitle>
                </CardHeader>
                <CardBody className="flex flex-wrap items-center gap-4">
                  <ProgressRing
                    size="md"
                    completed={student.classes.completed_classes}
                    total={student.classes.total_classes}
                    label="Class progress"
                  />
                  <div className="space-y-1">
                    <Badge tone={CLASS_STATUS_BADGE[student.classes.class_status].tone}>
                      {CLASS_STATUS_BADGE[student.classes.class_status].label}
                    </Badge>
                    <p className="tabular text-[14px] text-text-secondary">
                      {classSplitLine(student.classes)}
                    </p>
                    <p className="tabular text-[14px] text-text-secondary">
                      {student.classes.completed_classes * student.classes.hours_per_class} h done ·{' '}
                      {Math.max(
                        0,
                        student.classes.total_classes - student.classes.completed_classes,
                      )}{' '}
                      classes left
                    </p>
                  </div>
                </CardBody>
              </Card>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {/* Every type is placed in a group (D-113); the chip and the red mark are BR-GRP-17 (D-129). */}
              <Card variant="compact" data-testid="card-group">
                <CardHeader
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      // A student with no gender can never be put in a group (BR-GRP-05).
                      disabled={isArchived || isOffline || student.gender === null}
                      onClick={() => setAddToGroupOpen(true)}
                    >
                      Add to group
                    </Button>
                  }
                >
                  <CardTitle as="h2">Group</CardTitle>
                </CardHeader>
                <CardBody className="space-y-2">
                  <GroupChip
                    state={student.group?.state ?? 'no_group'}
                    studentGender={student.gender}
                    wrongGender={student.group?.wrong_gender}
                    groupName={
                      student.group ? (
                        <Link
                          to={`/b/${slug}/groups/${student.group.id}`}
                          className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-text hover:text-red hover:underline md:min-h-0"
                        >
                          {student.group.name}
                        </Link>
                      ) : undefined
                    }
                  />
                  {student.group?.wrong_gender && student.gender && (
                    <p className="text-[13px] text-text-secondary">
                      {student.name} is {student.gender === 'male' ? 'a boy' : 'a girl'} and this is
                      a {student.gender === 'male' ? 'Girls' : 'Boys'} group.
                    </p>
                  )}
                  {!student.group && student.gender === null && (
                    <p className="text-[13px] text-text-secondary">
                      Set the gender first (Edit details).
                    </p>
                  )}
                </CardBody>
              </Card>
              <Card variant="compact">
                <CardHeader>
                  <CardTitle as="h2">Road Safety Class</CardTitle>
                </CardHeader>
                <CardBody>
                  <p className="text-[14px] text-text">{safetyText}</p>
                </CardBody>
              </Card>
            </div>
          </div>
        </div>
      ),
    },
    {
      value: 'payments',
      label: 'Payments',
      content: (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="tabular text-[14px] text-text-secondary">
              Total{' '}
              <span className="font-semibold text-text">
                {formatINR(student.money.total_fee_paise)}
              </span>{' '}
              · Paid{' '}
              <span className="font-semibold text-success-text">
                {formatINR(student.money.paid_paise)}
              </span>{' '}
              · Balance{' '}
              <span className="font-semibold text-danger-text">
                {formatINR(student.money.balance_paise)}
              </span>
            </p>
          </div>

          {paymentsQuery.isLoading ? (
            <Skeleton shape="table" />
          ) : paymentsQuery.isError ? (
            <EmptyState
              icon={<IndianRupee className="h-6 w-6" />}
              message="Could not load payments."
              primaryAction={{ label: 'Try again', onClick: () => void paymentsQuery.refetch() }}
            />
          ) : (
            (() => {
              const payRows = (paymentsQuery.data?.pages ?? []).flatMap((p) => p.items);
              if (payRows.length === 0) {
                return (
                  <EmptyState
                    icon={<IndianRupee className="h-6 w-6" />}
                    message="No payments yet."
                    primaryAction={
                      isArchived
                        ? undefined
                        : {
                            label: 'Take payment',
                            onClick: () =>
                              setSearchParams(
                                (prev) => {
                                  const next = new URLSearchParams(prev);
                                  next.set('pay', String(student.id));
                                  return next;
                                },
                                { replace: true },
                              ),
                          }
                    }
                  />
                );
              }
              return (
                <PaymentsTable
                  slug={slug}
                  rows={payRows}
                  hideStudentColumn
                  onCancel={(p) => setCancelTarget(p)}
                  onOpenReceipt={(p) => navigate(`/b/${slug}/payments/${p.id}/receipt`)}
                />
              );
            })()
          )}
        </div>
      ),
    },
    ...(categoryHasClasses(student.category) && student.classes
      ? [
          {
            value: 'classes',
            label: 'Classes',
            content: <ClassesTab slug={slug} student={student} keys={idemKeys.current} />,
          },
        ]
      : []),
    {
      value: 'messages',
      label: 'Messages',
      content: (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              variant="secondary"
              size="sm"
              loading={sendTemplateMutation.isPending}
              disabled={isArchived || isOffline}
              onClick={() => void handleResendWelcome()}
            >
              Resend welcome
            </Button>
          </div>
          {messagesQuery.isLoading ? (
            <Skeleton shape="table" />
          ) : messagesQuery.isError ? (
            <EmptyState
              icon={<MessageSquare className="h-6 w-6" />}
              message="Could not load messages."
              primaryAction={{ label: 'Try again', onClick: () => void messagesQuery.refetch() }}
            />
          ) : (
            (() => {
              const msgRows = (messagesQuery.data?.pages ?? []).flatMap((p) => p.items);
              if (msgRows.length === 0) {
                return (
                  <EmptyState
                    icon={<MessageSquare className="h-6 w-6" />}
                    message="No messages for this student."
                  />
                );
              }
              return (
                <>
                  <MessagesTable
                    slug={slug}
                    branchName={settingsQuery.data?.profile.name ?? slug}
                    rows={msgRows}
                    hideStudentColumn
                    onChanged={() => void messagesQuery.refetch()}
                  />
                  <LoadMore
                    count={msgRows.length}
                    hasMore={Boolean(messagesQuery.hasNextPage)}
                    loading={messagesQuery.isFetchingNextPage}
                    onLoadMore={() => void messagesQuery.fetchNextPage()}
                  />
                </>
              );
            })()
          )}
        </div>
      ),
    },
    {
      value: 'history',
      label: 'History',
      content: historyQuery.isLoading ? (
        <Skeleton shape="text" />
      ) : historyItems.length === 0 ? (
        <EmptyState icon={<FileText className="h-6 w-6" />} message="Nothing recorded yet." />
      ) : (
        <Card>
          <CardBody>
            <Timeline items={historyItems} />
            <LoadMore
              count={historyItems.length}
              hasMore={Boolean(historyQuery.hasNextPage)}
              loading={historyQuery.isFetchingNextPage}
              onLoadMore={() => void historyQuery.fetchNextPage()}
            />
          </CardBody>
        </Card>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <BackButton fallback={`/b/${slug}/students`} fallbackLabel="Back to students" />

      {student.wa_invalid && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-sm border border-red-border bg-red-soft px-4 py-3 text-[13px] font-medium text-danger-text"
        >
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>This number is not on WhatsApp, so messages are not sent. Correct the number.</span>
        </div>
      )}

      {isArchived && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-sm border border-border bg-muted px-4 py-3 text-[13px] font-medium text-text-secondary"
        >
          <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Archived on {formatDate(student.archived_at)}
            {student.archived_reason ? `: ${student.archived_reason}` : ''}
          </span>
        </div>
      )}

      <Card>
        <CardBody className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <Avatar name={student.name} size={52} className="shrink-0" />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <LPlate size={20} variant={studentMarkVariant(student.category)} />
                <h1 className="break-words font-display text-[26px] font-bold uppercase leading-[1.1] text-text">
                  {student.name}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular text-[13px] font-semibold text-text-muted">
                  {student.code}
                </span>
                <Badge tone={payBadge.tone}>{payBadge.label}</Badge>
                <Badge tone="neutral">{studentCategoryLabel(student.category)}</Badge>
                {categoryHasLicence(student.category) && (
                  <Badge tone={stageBadge.tone}>{stageBadge.label}</Badge>
                )}
                {student.past && (
                  <Badge tone={STUDENT_FLAG_BADGE.past.tone}>{STUDENT_FLAG_BADGE.past.label}</Badge>
                )}
                {student.wa_blocked && (
                  <Badge tone={STUDENT_FLAG_BADGE.wa_blocked.tone}>
                    {STUDENT_FLAG_BADGE.wa_blocked.label}
                  </Badge>
                )}
                {isArchived && (
                  <Badge tone={STUDENT_FLAG_BADGE.archived.tone}>
                    {STUDENT_FLAG_BADGE.archived.label}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-text-secondary">
                <a
                  href={`https://wa.me/91${student.whatsapp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tabular inline-flex min-h-[44px] items-center gap-1 py-2 font-medium text-whatsapp-text hover:underline md:min-h-0 md:py-0"
                >
                  {formatPhoneDisplay(student.whatsapp)}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <span>Enrolled {formatDate(student.enrol_date)}</span>
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      <StaffStudentActions slug={slug} student={student} keys={idemKeys.current} />

      <Tabs
        items={tabItems}
        value={activeTab}
        onValueChange={setTab}
        aria-label="Student profile sections"
      />

      <CancelPaymentDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        slug={slug}
        payment={cancelTarget}
      />

      <AddToGroupDialog
        slug={slug}
        studentIds={[student.id]}
        studentName={student.name}
        open={addToGroupOpen}
        onOpenChange={setAddToGroupOpen}
      />
    </div>
  );
}
