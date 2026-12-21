import {
  type Payment,
  ApiError,
  formatDate,
  formatINR,
  formatPhoneDisplay,
  type AuditEntry,
  type DocumentKind,
  type Student,
  type StudentStage,
} from '@pulikkal/shared';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ArrowLeft,
  Archive,
  BellOff,
  Calendar,
  ExternalLink,
  FileText,
  IndianRupee,
  MessageSquare,
  MoreVertical,
  Pencil,
  RotateCcw,
  Trash2,
  TriangleAlert,
  UploadCloud,
  Users,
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
import { Button, ButtonGroup } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { Dropzone } from '../../../components/ui/Dropzone';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LoadMore } from '../../../components/ui/LoadMore';
import { LPlate } from '../../../components/ui/LPlate';
import { ProgressRing } from '../../../components/ui/ProgressRing';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Stepper } from '../../../components/ui/Stepper';
import { Tabs, type TabItem } from '../../../components/ui/Tabs';
import { Timeline, type TimelineItem } from '../../../components/ui/Timeline';
import { toast } from '../../../components/ui/Toast';
import { api } from '../../../lib/api';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { compressImage } from '../../../lib/image-compress';
import { ClassesTab } from '../../classes/components/ClassesTab';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { AddToGroupDialog } from '../../groups/components/add-to-group.dialog';
import { usePayments, useRemindStudent } from '../../payments/api';
import { CancelPaymentDialog } from '../../payments/components/cancel-payment.dialog';
import { PaymentsTable } from '../../payments/components/PaymentsTable';
import { RefundDialog } from '../../payments/components/refund.dialog';
import { useSettings } from '../../settings/api';
import { useSendTemplate, useStudentMessages } from '../../whatsapp/api';
import { MessagesTable } from '../../whatsapp/components/MessagesTable';
import { formatReminderToast, formatSkipReason } from '../../whatsapp/labels';
import {
  useAddStudentDocument,
  useArchiveStudent,
  useDeleteStudentDocument,
  useRestoreStudent,
  useStudent,
  useStudentDocuments,
  useStudentHistory,
  useUpdateStudent,
} from '../api';
import { LearnersPassedDialog } from '../components/learners-passed.dialog';
import { StudentFormDialog } from '../components/student-form.dialog';
import { TestDateDialog } from '../components/test-date.dialog';
import {
  DOCUMENT_KIND_LABELS,
  DOCUMENT_KIND_OPTIONS,
  DOCUMENT_RULE_MESSAGES,
  GENDER_LABELS,
  licenceClassLabel,
  STAGE_LABELS,
  STAGE_ORDER,
} from '../labels';

function isStaffStudent(val: unknown): val is Student {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
 * SCR-STUDENT-PROFILE (docs/09 §5): Header, actions, Overview, Documents, and History tabs.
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
  const docsQuery = useStudentDocuments(slug, studentId ?? 0);
  const historyQuery = useStudentHistory(slug, studentId ?? 0);
  const paymentsQuery = usePayments(slug, {
    student_id: studentId ? String(studentId) : undefined,
    opening: 'yes',
    voided: 'all',
  });
  const messagesQuery = useStudentMessages(slug, studentId);

  const updateMutation = useUpdateStudent(slug, studentId ?? 0);
  const archiveMutation = useArchiveStudent(slug, studentId ?? 0);
  const restoreMutation = useRestoreStudent(slug, studentId ?? 0);
  const addDocMutation = useAddStudentDocument(slug, studentId ?? 0);
  const deleteDocMutation = useDeleteStudentDocument(slug, studentId ?? 0);
  const remindMutation = useRemindStudent(slug);
  const sendTemplateMutation = useSendTemplate(slug);

  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [learnersOpen, setLearnersOpen] = useState(false);
  const [testDateOpen, setTestDateOpen] = useState(false);
  const [addToGroupOpen, setAddToGroupOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Payment | null>(null);
  const [docDialogOpen, setDocDialogOpen] = useState(false);
  const [docKind, setDocKind] = useState<DocumentKind>('id_proof');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docUploading, setDocUploading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [deleteDocId, setDeleteDocId] = useState<number | null>(null);

  const activeTab = (() => {
    const t = searchParams.get('tab');
    if (
      t === 'payments' ||
      t === 'classes' ||
      t === 'documents' ||
      t === 'messages' ||
      t === 'history'
    ) {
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
  const stageIndex = Math.max(0, STAGE_ORDER.indexOf(student.stage));
  const licenceClasses = settingsQuery.data?.licence_classes;

  async function handleToggleWaBlocked() {
    if (!student) return;
    const next = !student.wa_blocked;
    try {
      await updateMutation.mutateAsync({ wa_blocked: next });
      toast.success(
        next ? 'No WhatsApp messages will be sent to this student.' : 'Messages are on again.',
      );
    } catch (err) {
      handleApiError(err);
    }
  }

  async function handleStageChange(nextStage: string) {
    if (!student || nextStage === student.stage) return;
    try {
      await updateMutation.mutateAsync({ stage: nextStage as StudentStage });
      toast.success(`Stage changed to ${STAGE_LABELS[nextStage as StudentStage]}.`);
    } catch (err) {
      handleApiError(err);
    }
  }

  async function handleArchive(reason?: string) {
    if (!reason) return;
    try {
      await archiveMutation.mutateAsync(reason);
      setArchiveOpen(false);
      toast.success('Archived.');
    } catch (err) {
      handleApiError(err);
    }
  }

  async function handleRestore() {
    try {
      await restoreMutation.mutateAsync();
      toast.success('Restored.');
    } catch (err) {
      handleApiError(err);
    }
  }

  async function handleRemind() {
    if (!student) return;
    try {
      const res = await sendWithKey(idemKeys.current, 'remind:' + student.id, null, (key) =>
        remindMutation.mutateAsync({
          studentId: student.id,
          idempotencyKey: key,
        }),
      );
      const msg = formatReminderToast(student.name, res.message);
      if (msg.tone === 'success') toast.success(msg.text);
      else if (msg.tone === 'error') toast.error(msg.text);
      else toast.info(msg.text);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NO_BALANCE') {
        toast.error('There is no balance to remind about.');
      } else {
        toast.error('Could not send reminder. Try again.');
      }
    }
  }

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

  async function handleUploadDocument() {
    if (!docFile || docUploading) return;
    setDocError(null);
    setDocUploading(true);
    try {
      const processed = await compressImage(docFile);
      const uploaded = await api.epFile01(processed, 'document', docFile.name);
      await addDocMutation.mutateAsync({
        kind: docKind,
        key: uploaded.key,
        file_name: docFile.name,
      });
      toast.success('Document added.');
      setDocFile(null);
      setDocDialogOpen(false);
    } catch (err) {
      handleApiError(err, {
        ruleMessages: DOCUMENT_RULE_MESSAGES,
        onFieldErrors: (fields) => setDocError(Object.values(fields)[0] ?? 'Check the file.'),
        onRuleError: (msg) => setDocError(msg),
      });
    } finally {
      setDocUploading(false);
    }
  }

  async function handleViewDocument(key: string) {
    try {
      const blob = await api.epFile02(key);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error('Could not open the file.');
    }
  }

  async function handleDeleteDocument() {
    if (deleteDocId === null) return;
    try {
      await deleteDocMutation.mutateAsync(deleteDocId);
      toast.success('Document removed.');
      setDeleteDocId(null);
    } catch (err) {
      handleApiError(err);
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
                  ['Category', student.category === 'learning' ? 'Learning' : 'Licence Only'],
                  ['Licence class', licenceClassLabel(student.licence_class, licenceClasses)],
                  ['WhatsApp', formatPhoneDisplay(student.whatsapp)],
                  [
                    'Alternative phone',
                    student.alt_phone ? formatPhoneDisplay(student.alt_phone) : '—',
                  ],
                  ['Gender', student.gender ? GENDER_LABELS[student.gender] : '—'],
                  ['Date of birth', student.dob ? formatDate(student.dob) : '—'],
                  ['Enrolment date', formatDate(student.enrol_date)],
                  ['Instructor', student.instructor?.name ?? '—'],
                  ['Licence application no.', student.licence_app_no ?? '—'],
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
              <CardHeader
                action={
                  student.money.balance_paise > 0 ? (
                    <Button
                      variant="whatsapp"
                      size="sm"
                      icon={<MessageSquare className="h-3.5 w-3.5" />}
                      loading={remindMutation.isPending}
                      disabled={isArchived || isOffline}
                      onClick={() => void handleRemind()}
                    >
                      Remind
                    </Button>
                  ) : undefined
                }
              >
                <CardTitle as="h2">Fee</CardTitle>
              </CardHeader>
              <CardBody className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-text-muted">Status</span>
                  <Badge tone={payBadge.tone}>{payBadge.label}</Badge>
                </div>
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

            <Card>
              <CardHeader>
                <CardTitle as="h2">Licence progress</CardTitle>
              </CardHeader>
              <CardBody className="space-y-4">
                <Stepper
                  variant="status"
                  currentIndex={stageIndex}
                  steps={STAGE_ORDER.map((st) => ({
                    id: st,
                    label: STAGE_LABELS[st],
                    failed: st === 'test_failed',
                  }))}
                />
                <div className="space-y-1 text-[13px] text-text-secondary">
                  {student.learners_passed_on && (
                    <p>Learner&apos;s test passed on {formatDate(student.learners_passed_on)}</p>
                  )}
                  {student.test_date && <p>Test date: {formatDate(student.test_date)}</p>}
                </div>
                <Select
                  label="Change stage"
                  value={student.stage}
                  disabled={isArchived || isOffline || updateMutation.isPending}
                  onChange={(v) => void handleStageChange(v)}
                  options={STAGE_ORDER.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
                />
              </CardBody>
            </Card>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Card variant="compact">
                <CardHeader
                  action={
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isArchived || isOffline}
                      onClick={() => setAddToGroupOpen(true)}
                    >
                      Add to group
                    </Button>
                  }
                >
                  <CardTitle as="h2">Group</CardTitle>
                </CardHeader>
                <CardBody>
                  {student.group ? (
                    <Link
                      to={`/b/${slug}/groups/${student.group.id}`}
                      className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-text hover:text-red hover:underline md:min-h-0"
                    >
                      {student.group.name}
                    </Link>
                  ) : (
                    <p className="text-[14px] text-text-secondary">Not in a group</p>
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
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={isOffline || student.money.paid_paise <= 0}
                onClick={() => setRefundOpen(true)}
              >
                Refund
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<IndianRupee className="h-4 w-4" />}
                disabled={isArchived || isOffline}
                onClick={() =>
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev);
                    next.set('pay', String(student.id));
                    return next;
                  })
                }
              >
                Record payment
              </Button>
            </div>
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
                            label: 'Record payment',
                            onClick: () =>
                              setSearchParams((prev) => {
                                const next = new URLSearchParams(prev);
                                next.set('pay', String(student.id));
                                return next;
                              }),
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
    ...(student.category === 'learning' && student.classes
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
      value: 'documents',
      label: 'Documents',
      count: docsQuery.data?.items.length,
      content: (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              variant="primary"
              icon={<UploadCloud className="h-4 w-4" />}
              disabled={isArchived || isOffline}
              onClick={() => {
                setDocError(null);
                setDocFile(null);
                setDocDialogOpen(true);
              }}
            >
              Add document
            </Button>
          </div>

          {docsQuery.isLoading ? (
            <Skeleton shape="stat" />
          ) : docsQuery.isError ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              message="Could not load documents."
              primaryAction={{ label: 'Try again', onClick: () => void docsQuery.refetch() }}
            />
          ) : (docsQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              message="No documents yet."
              primaryAction={
                isArchived
                  ? undefined
                  : {
                      label: 'Add document',
                      onClick: () => setDocDialogOpen(true),
                    }
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {docsQuery.data!.items.map((doc) => (
                <Card key={doc.id} variant="compact">
                  <CardHeader>
                    <CardTitle as="h3">{DOCUMENT_KIND_LABELS[doc.kind]}</CardTitle>
                  </CardHeader>
                  <CardBody className="space-y-2">
                    <p className="truncate text-[14px] font-medium text-text">{doc.file_name}</p>
                    <p className="tabular text-[12px] text-text-muted">
                      {formatFileSize(doc.size_bytes)} · {formatDate(doc.created_at)} ·{' '}
                      {doc.created_by_name}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<ExternalLink className="h-4 w-4" />}
                        onClick={() => void handleViewDocument(doc.key)}
                      >
                        View
                      </Button>
                      <Button
                        variant="danger-outline"
                        size="sm"
                        icon={<Trash2 className="h-4 w-4" />}
                        disabled={isArchived || isOffline}
                        onClick={() => setDeleteDocId(doc.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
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
      <Link
        to={`/b/${slug}/students`}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-text-secondary hover:text-text md:min-h-0"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to students</span>
      </Link>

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
                <LPlate
                  size={20}
                  variant={student.category === 'licence_only' ? 'licence' : 'learning'}
                />
                <h1 className="break-words font-display text-[26px] font-bold uppercase leading-[1.1] text-text">
                  {student.name}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular text-[13px] font-semibold text-text-muted">
                  {student.code}
                </span>
                <Badge tone={payBadge.tone}>{payBadge.label}</Badge>
                <Badge tone={stageBadge.tone}>{stageBadge.label}</Badge>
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
                {student.instructor && <span>Instructor: {student.instructor.name}</span>}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="primary"
              icon={<IndianRupee className="h-4 w-4" />}
              disabled={isArchived || isOffline}
              onClick={() =>
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.set('pay', String(student.id));
                  return next;
                })
              }
            >
              Record payment
            </Button>
            <Button
              variant="secondary"
              icon={<Pencil className="h-4 w-4" />}
              disabled={isArchived || isOffline}
              onClick={() => setEditOpen(true)}
            >
              Edit
            </Button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button variant="ghost" icon={<MoreVertical className="h-4 w-4" />}>
                  More
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={4}
                  className="z-(--z-dropdown) min-w-[200px] rounded-sm border border-border bg-surface p-1 shadow-sm"
                >
                  <DropdownMenu.Item
                    disabled={isOffline || student.money.paid_paise <= 0}
                    onSelect={() => setRefundOpen(true)}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-text outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Refund</span>
                  </DropdownMenu.Item>
                  {!student.learners_passed_on && (
                    <DropdownMenu.Item
                      disabled={isArchived || isOffline}
                      onSelect={() => setLearnersOpen(true)}
                      className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-text outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]"
                    >
                      <Users className="h-4 w-4" aria-hidden="true" />
                      <span>Mark learner&apos;s test passed</span>
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Item
                    disabled={isArchived || isOffline}
                    onSelect={() => setTestDateOpen(true)}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-text outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]"
                  >
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                    <span>Set test date</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    disabled={isArchived || isOffline}
                    onSelect={() => void handleToggleWaBlocked()}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-text outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]"
                  >
                    <BellOff className="h-4 w-4" aria-hidden="true" />
                    <span>{student.wa_blocked ? 'Allow WhatsApp messages' : 'Do not message'}</span>
                  </DropdownMenu.Item>
                  {isArchived ? (
                    <DropdownMenu.Item
                      disabled={isOffline}
                      onSelect={() => void handleRestore()}
                      className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-text outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Restore</span>
                    </DropdownMenu.Item>
                  ) : (
                    <DropdownMenu.Item
                      disabled={isOffline}
                      onSelect={() => setArchiveOpen(true)}
                      className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-danger-text outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]"
                    >
                      <Archive className="h-4 w-4" aria-hidden="true" />
                      <span>Archive</span>
                    </DropdownMenu.Item>
                  )}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </CardBody>
      </Card>

      <Tabs
        items={tabItems}
        value={activeTab}
        onValueChange={setTab}
        aria-label="Student profile sections"
      />

      {editOpen && (
        <StudentFormDialog
          open={editOpen}
          keys={idemKeys.current}
          onOpenChange={setEditOpen}
          slug={slug}
          mode="edit"
          studentId={student.id}
        />
      )}

      {refundOpen && (
        <RefundDialog
          open={refundOpen}
          keys={idemKeys.current}
          onOpenChange={setRefundOpen}
          slug={slug}
          student={student}
        />
      )}

      <CancelPaymentDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        slug={slug}
        payment={cancelTarget}
      />

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive this student?"
        consequence="Archived students get no messages and cannot take payments or classes."
        confirmLabel="Archive"
        confirmVariant="danger-outline"
        requireReason
        loading={archiveMutation.isPending}
        onConfirm={(reason) => void handleArchive(reason)}
      />

      <ConfirmDialog
        open={deleteDocId !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteDocId(null);
        }}
        title="Remove this document from the student?"
        confirmLabel="Delete"
        confirmVariant="danger-outline"
        loading={deleteDocMutation.isPending}
        onConfirm={() => void handleDeleteDocument()}
      />

      <Dialog
        open={docDialogOpen}
        onOpenChange={(next) => {
          setDocDialogOpen(next);
          if (!next) {
            setDocError(null);
            setDocFile(null);
          }
        }}
        title="Add document"
        size="sm"
        footer={
          <ButtonGroup>
            <Button variant="ghost" onClick={() => setDocDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={docUploading}
              disabled={!docFile || isOffline}
              onClick={() => void handleUploadDocument()}
            >
              Upload
            </Button>
          </ButtonGroup>
        }
      >
        <div className="space-y-4">
          {docError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {docError}
            </div>
          )}
          <Select
            label="Type"
            value={docKind}
            onChange={(v) => setDocKind(v as DocumentKind)}
            options={DOCUMENT_KIND_OPTIONS}
          />
          <Dropzone
            accept="image/jpeg,image/png,image/webp,application/pdf"
            label={docFile ? docFile.name : 'Choose a photo (JPG, PNG, WebP) or PDF'}
            caption="Photos are resized to 1600 px automatically"
            onFileSelect={(file) => {
              setDocError(null);
              setDocFile(file);
            }}
          />
          {docFile && (
            <p className="text-[13px] text-text-secondary">
              Selected: <span className="font-medium text-text">{docFile.name}</span> (
              {formatFileSize(docFile.size)})
            </p>
          )}
        </div>
      </Dialog>

      {/* Keep unused navigate import avoided if not needed */}
      <LearnersPassedDialog
        slug={slug}
        studentIds={[student.id]}
        open={learnersOpen}
        onOpenChange={setLearnersOpen}
      />

      <TestDateDialog
        slug={slug}
        studentIds={[student.id]}
        open={testDateOpen}
        onOpenChange={setTestDateOpen}
      />

      <AddToGroupDialog
        slug={slug}
        studentIds={[student.id]}
        open={addToGroupOpen}
        onOpenChange={setAddToGroupOpen}
      />

      <span
        className="sr-only"
        data-branch={slug}
        onClick={() => navigate(`/b/${slug}/students`)}
      />
    </div>
  );
}
