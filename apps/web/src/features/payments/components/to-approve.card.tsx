import {
  ApiError,
  formatDate,
  formatINR,
  studentCategoryLabel,
  studentMarkVariant,
  type MessageResult,
  type PendingCollection,
  type PendingStudent,
} from '@pulikkal/shared';
import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LPlate } from '../../../components/ui/LPlate';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { usePendingStudents } from '../../students/api';
import { formatEstimateFinishTime } from '../../whatsapp/labels';
import { useApproveCollection, usePendingCollections, useRejectCollection } from '../api';
import { PAYMENT_METHOD_LABELS } from '../labels';

/** After "Approved. Receipt {no}.": what the student was told (docs/09 SCR-PAYMENTS, the row Approve). */
const APPROVED_MESSAGE_TEXT: Record<MessageResult, string> = {
  queued: 'The student has been told.',
  off: 'No WhatsApp message was sent.',
  no_sender: 'No WhatsApp message was sent.',
  blocked: 'No WhatsApp message was sent.',
  invalid_number: 'No WhatsApp message was sent.',
};

const ALREADY_DECIDED = 'Someone has already decided this one.';

/** Height of one waiting row, for the places held while the lists load (D-139). */
const ROW_PLACE_PX = 96;
const HEADER_PX = 56;

/**
 * "To approve" on SCR-PAYMENTS (docs/09, BR-FEE-19, D-133): the collections instructors have sent for
 * approval, oldest first, with Approve and Reject. Drawn only while there is one. On SCR-DASH (D-136,
 * `withStudents`) it also holds the students instructors added, whose Approve and Reject the dashboard
 * handles. D-139: the count is the true number (`totals`), each list shows 50 with "Show more", a list
 * that fails says so with "Try again", and while the lists load the card holds as many rows as the
 * kept alert counts say (`expectedRows`), so nothing below it jumps.
 */
export function ToApproveCard({
  slug,
  withStudents = false,
  expectedRows = 0,
  onApproveStudent,
  onRejectStudent,
}: {
  slug: string;
  withStudents?: boolean;
  expectedRows?: number;
  onApproveStudent?: (student: PendingStudent) => void;
  onRejectStudent?: (student: PendingStudent) => void;
}) {
  const isOffline = useIsOffline();
  const query = usePendingCollections(slug);
  const studentsQuery = usePendingStudents(slug, withStudents);
  const approveMutation = useApproveCollection(slug);
  const rejectMutation = useRejectCollection(slug);
  // One key for each request and decision, kept until a definite answer (D-084).
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [approveTarget, setApproveTarget] = useState<PendingCollection | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PendingCollection | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  useEffect(() => {
    if (rejectTarget) {
      setReason('');
      setReasonError(null);
    }
  }, [rejectTarget]);

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const students = withStudents ? (studentsQuery.data?.pages.flatMap((page) => page.items) ?? []) : [];
  const total =
    (query.data?.pages[0]?.totals.count ?? items.length) +
    (withStudents ? (studentsQuery.data?.pages[0]?.totals.count ?? students.length) : 0);
  const loading = query.isPending || (withStudents && studentsQuery.isPending);
  const failed = query.isError || (withStudents && studentsQuery.isError);
  const retry = () => {
    if (query.isError) void query.refetch();
    if (withStudents && studentsQuery.isError) void studentsQuery.refetch();
  };

  if (loading && items.length === 0 && students.length === 0) {
    // Hold the place the kept alert counts promise: an empty spacer, filled with row placeholders after
    // 400 ms like any placeholder (docs/07 §5.3); nothing when they say 0 (D-139).
    if (expectedRows <= 0) return null;
    return (
      <div aria-busy="true" className="space-y-2" style={{ minHeight: HEADER_PX + expectedRows * ROW_PLACE_PX }}>
        {Array.from({ length: expectedRows }, (_, i) => (
          <Skeleton key={i} shape="custom" className="h-[88px] w-full rounded-md" />
        ))}
      </div>
    );
  }
  if (items.length === 0 && students.length === 0 && !failed) return null;
  // One list, oldest first by the moment each was sent (docs/09 SCR-DASH, Row A2).
  const rows = [
    ...items.map((item) => ({ kind: 'collection' as const, at: item.requested_at, item })),
    ...students.map((student) => ({ kind: 'student' as const, at: student.requested_at, student })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  async function approve(target: PendingCollection) {
    const name = target.student.name;
    try {
      const res = await sendWithKey(idemKeys.current, `approve:${target.id}`, {}, (key) =>
        approveMutation.mutateAsync({ id: target.id, idempotencyKey: key }),
      );
      toast.success(
        `Approved. Receipt ${res.payment.receipt_no}. ${APPROVED_MESSAGE_TEXT[res.message]}` +
          (res.handover ? ` Cash recorded as received from ${target.instructor.name}.` : ''),
      );
    } catch (err) {
      if (!(err instanceof ApiError)) {
        toast.error('Not saved. Check the internet and try again.');
        return;
      }
      // The balance in the text is the one the list shows after it is read again.
      const fresh =
        err.code === 'AMOUNT_EXCEEDS_BALANCE' || err.code === 'WRONG_STATUS'
          ? (await query.refetch()).data?.pages.flatMap((page) => page.items).find((c) => c.id === target.id)
          : undefined;
      handleApiError(err, {
        ruleMessages: {
          AMOUNT_EXCEEDS_BALANCE: `${name}'s balance is now ${formatINR((fresh ?? target).balance_paise)}, less than this request. Reject it, or ask ${target.instructor.name} to send a smaller amount.`,
          WRONG_STATUS: ALREADY_DECIDED,
          STUDENT_ARCHIVED: `${name} is archived. Restore the student first, or reject this request.`,
        },
        onRuleError: (msg) => toast.error(msg),
      });
    } finally {
      setApproveTarget(null);
    }
  }

  async function reject() {
    if (!rejectTarget) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5 || trimmed.length > 200) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }
    const body = { reason: trimmed };
    try {
      await sendWithKey(idemKeys.current, `reject:${rejectTarget.id}`, body, (key) =>
        rejectMutation.mutateAsync({ id: rejectTarget.id, body, idempotencyKey: key }),
      );
      toast.success('Rejected.');
      setRejectTarget(null);
    } catch (err) {
      if (!(err instanceof ApiError)) {
        toast.error('Not saved. Check the internet and try again.');
        return;
      }
      if (err.code === 'WRONG_STATUS') {
        void query.refetch();
        setRejectTarget(null);
      }
      handleApiError(err, {
        ruleMessages: { WRONG_STATUS: ALREADY_DECIDED },
        onRuleError: (msg) => toast.error(msg),
        onFieldErrors: (fields) =>
          setReasonError(fields.reason ?? Object.values(fields)[0] ?? null),
      });
    }
  }

  return (
    <>
      <Card data-testid="to-approve-card">
        <CardHeader>
          <CardTitle as="h2">
            <span className="inline-flex items-center gap-2">
              To approve {total > 0 && <Badge tone="danger">{total}</Badge>}
            </span>
          </CardTitle>
        </CardHeader>
        {/* Phones: each row is its own card (docs/09 SCR-DASH, SCR-PAYMENTS; D-139). */}
        <CardBody className="flex flex-col gap-2 p-3 md:block md:divide-y md:divide-border md:p-0">
          {rows.map((row) => {
            if (row.kind === 'student') {
              const s = row.student;
              return (
                <div
                  key={`student-${s.id}`}
                  data-testid={`to-approve-student-${s.id}`}
                  className="flex flex-col gap-3 rounded-xl border border-border px-4 py-3 md:flex-row md:items-center md:justify-between md:rounded-none md:border-0 md:px-5"
                >
                  <div className="min-w-0 space-y-1 text-[13px] text-text-secondary">
                    <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 break-words text-[16px] font-semibold text-text">
                        {s.form.name}
                      </span>
                      <LPlate size={20} variant={studentMarkVariant(s.form.category)} />
                      <span>
                        {studentCategoryLabel(s.form.category)} · {s.form.licence_class}
                      </span>
                    </p>
                    <p className="tabular">
                      Added by <span className="font-medium text-text">{s.instructor.name}</span>
                      {' · '}
                      {formatDate(s.requested_at)}, {formatEstimateFinishTime(s.requested_at)}
                    </p>
                    {s.form.payment && (
                      <p className="tabular font-medium text-text">
                        {formatINR(s.form.payment.amount_paise)}{' '}
                        {s.form.payment.method === 'cash' ? 'cash' : 'UPI'} taken
                      </p>
                    )}
                  </div>
                  <div className="grid shrink-0 grid-cols-2 gap-2 md:flex">
                    <Button
                      variant="primary"
                      disabled={isOffline}
                      onClick={() => onApproveStudent?.(s)}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="danger-outline"
                      disabled={isOffline}
                      onClick={() => onRejectStudent?.(s)}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              );
            }
            const item = row.item;
            return (
              <div
                key={item.id}
                data-testid={`to-approve-${item.id}`}
                className="flex flex-col gap-3 rounded-xl border border-border px-4 py-3 md:flex-row md:items-center md:justify-between md:rounded-none md:border-0 md:px-5"
              >
                <div className="min-w-0 space-y-1 text-[13px] text-text-secondary">
                  <p className="tabular text-[20px] font-bold leading-[1.2] text-text md:text-[16px]">
                    {formatINR(item.amount_paise)}
                  </p>
                  <p className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <Link
                      to={`/b/${slug}/students/${item.student.id}`}
                      className="inline-flex min-h-[44px] min-w-0 max-w-full items-center font-semibold text-text hover:text-red hover:underline md:min-h-0"
                    >
                      <span className="break-words">{item.student.name}</span>
                    </Link>
                    <span className="tabular whitespace-nowrap text-text-muted">{item.student.code}</span>
                  </p>
                  <p>
                    Collected by{' '}
                    <span className="font-medium text-text">{item.instructor.name}</span>
                    {' · '}
                    {PAYMENT_METHOD_LABELS[item.method]}
                    {item.reference ? ` (${item.reference})` : ''}
                  </p>
                  <p className="tabular">
                    Requested {formatDate(item.requested_at)},{' '}
                    {formatEstimateFinishTime(item.requested_at)}
                    {' · '}Balance now {formatINR(item.balance_paise)}
                  </p>
                </div>
                <div className="grid shrink-0 grid-cols-2 gap-2 md:flex">
                  <Button
                    variant="primary"
                    disabled={isOffline}
                    onClick={() => setApproveTarget(item)}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="danger-outline"
                    disabled={isOffline}
                    onClick={() => setRejectTarget(item)}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            );
          })}
          {failed && (
            <EmptyState
              icon={<AlertTriangle className="h-6 w-6" />}
              message="Could not load what waits for approval."
              primaryAction={{ label: 'Try again', onClick: retry }}
            />
          )}
          {(query.hasNextPage || (withStudents && studentsQuery.hasNextPage)) && (
            <div className="px-3 py-2 md:px-5">
              <Button
                variant="ghost"
                loading={query.isFetchingNextPage || studentsQuery.isFetchingNextPage}
                onClick={() => {
                  if (query.hasNextPage) void query.fetchNextPage();
                  if (withStudents && studentsQuery.hasNextPage) void studentsQuery.fetchNextPage();
                }}
              >
                Show more
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open && !approveMutation.isPending) setApproveTarget(null);
        }}
        title={
          approveTarget
            ? `Approve ${formatINR(approveTarget.amount_paise)} from ${approveTarget.student.name}?`
            : undefined
        }
        consequence={
          approveTarget
            ? 'The money will count, a receipt will be made and the student will be told on WhatsApp.' +
              (approveTarget.method === 'cash'
                ? ` The cash is recorded as received from ${approveTarget.instructor.name}.`
                : '')
            : undefined
        }
        cancelLabel="Cancel"
        confirmLabel="Approve"
        confirmVariant="primary"
        loading={approveMutation.isPending}
        onConfirm={() => {
          if (approveTarget) void approve(approveTarget);
        }}
      />

      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        size="sm"
        dirty={reason.trim().length > 0}
        title={
          rejectTarget
            ? `Reject ${formatINR(rejectTarget.amount_paise)} from ${rejectTarget.student.name}?`
            : 'Reject collection'
        }
        footer={
          <>
            <Button
              variant="ghost"
              disabled={rejectMutation.isPending}
              onClick={() => setRejectTarget(null)}
            >
              Go back
            </Button>
            <Button
              variant="danger-outline"
              loading={rejectMutation.isPending}
              disabled={isOffline}
              onClick={() => void reject()}
            >
              Reject
            </Button>
          </>
        }
      >
        {rejectTarget && (
          <div className="space-y-4">
            <Textarea
              label="Reason"
              required
              rows={3}
              maxLength={200}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setReasonError(null);
              }}
              error={reasonError ?? undefined}
            />
            <p className="text-[13px] text-text-secondary">
              Nothing is recorded and the student is not told. {rejectTarget.instructor.name} will
              be told it was rejected.
            </p>
          </div>
        )}
      </Dialog>
    </>
  );
}
