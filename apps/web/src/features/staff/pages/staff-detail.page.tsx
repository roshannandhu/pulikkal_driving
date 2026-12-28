import {
  ApiError,
  formatDate,
  formatINR,
  formatPhoneDisplay,
  monthOf,
  todayIST,
  type CashHandover,
  type Method,
  type SalaryMonth,
  type Transaction,
} from '@pulikkal/shared';
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ExportExcelButton } from '../../../components/export/ExportExcelButton';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { IconButton } from '../../../components/ui/IconButton';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { BackButton } from '../../../lib/back-navigation';
import { useMe } from '../../auth/api';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { useUpdateTransaction } from '../../money/api';
import { CancelTxnDialog } from '../../money/components/cancel-txn.dialog';
import { METHOD_LABELS } from '../../money/labels';
import { useCashHandovers, useCashWithInstructors } from '../../payments/api';
import {
  useStaffDetail,
  useStaffList,
  useStaffSalaryYear,
  useUpdateSalaryPayable,
} from '../api';
import { PaySalaryDialog } from '../components/pay-salary.dialog';
import { PermissionsCard } from '../components/permissions.card';
import { StaffDialog } from '../components/staff.dialog';
import { SALARY_KIND_LABELS } from '../labels';

const METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

/**
 * SCR-STAFF-DETAIL (docs/09 §5, P6-T10 part 2): Staff profile and month-by-month salary ledger.
 */
export function StaffDetailPage() {
  const { slug = '', id = '' } = useParams<{ slug: string; id: string }>();
  const staffId = /^[1-9]\d*$/.test(id) ? Number(id) : null;
  const isOffline = useIsOffline();
  const isOwner = useMe().data?.user.role === 'super_admin';

  const currentMonth = useMemo(() => monthOf(todayIST()), []);
  const currentYear = currentMonth.slice(0, 4);
  const [searchParams, setSearchParams] = useSearchParams();
  const yearParam = searchParams.get('year');
  const year = yearParam && /^\d{4}$/.test(yearParam) ? yearParam : currentYear;
  function setYear(nextYear: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextYear && nextYear !== currentYear) next.set('year', nextYear);
        else next.delete('year');
        return next;
      },
      { replace: true },
    );
  }
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(() => new Set([currentMonth]));

  const [editStaffOpen, setEditStaffOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payableTarget, setPayableTarget] = useState<SalaryMonth | null>(null);
  const [payablePaise, setPayablePaise] = useState<number | null>(0);
  const [payableNote, setPayableNote] = useState('');
  const [payableError, setPayableError] = useState<string | null>(null);

  const [editTxnTarget, setEditTxnTarget] = useState<Transaction | null>(null);
  const [txnAmountPaise, setTxnAmountPaise] = useState<number | null>(null);
  const [txnDate, setTxnDate] = useState('');
  const [txnMethod, setTxnMethod] = useState<Method>('cash');
  const [txnMonth, setTxnMonth] = useState('');
  const [txnNote, setTxnNote] = useState('');
  const [txnError, setTxnError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<Transaction | null>(null);

  const detailQuery = useStaffDetail(slug, staffId);
  const staffListQuery = useStaffList(slug);
  const salaryQuery = useStaffSalaryYear(slug, staffId, year);
  const isInstructor = Boolean(detailQuery.data?.staff.is_instructor);
  const cashQuery = useCashWithInstructors(slug, isInstructor);
  const handoversQuery = useCashHandovers(slug, isInstructor ? staffId : null);
  const payableMutation = useUpdateSalaryPayable(slug);
  const updateTxnMutation = useUpdateTransaction(slug);

  useEffect(() => {
    if (!payableTarget) return;
    setPayablePaise(payableTarget.payable_paise);
    setPayableNote(payableTarget.note ?? '');
    setPayableError(null);
  }, [payableTarget]);

  useEffect(() => {
    if (!editTxnTarget) return;
    setTxnAmountPaise(editTxnTarget.amount_paise);
    setTxnDate(editTxnTarget.txn_date);
    setTxnMethod(editTxnTarget.method);
    setTxnMonth(editTxnTarget.salary_month ?? currentMonth);
    setTxnNote(editTxnTarget.note ?? '');
    setTxnError(null);
  }, [editTxnTarget, currentMonth]);

  if (staffId === null) {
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

  if (detailQuery.isError || !detailQuery.data) {
    const err = detailQuery.error;
    if (err instanceof ApiError && err.code === 'NOT_FOUND') {
      return <NotFoundPage />;
    }
    return (
      <EmptyState
        icon={<Wallet className="h-6 w-6" />}
        message="Could not load staff member."
        primaryAction={{ label: 'Try again', onClick: () => void detailQuery.refetch() }}
      />
    );
  }

  const { staff, login } = detailQuery.data;
  const studentsAssigned =
    staffListQuery.data?.items.find((i) => i.id === staff.id)?.students_assigned ?? 0;

  const months = salaryQuery.data?.months ?? [];
  const currentMonthSummary =
    months.find((m) => m.month === currentMonth) ??
    months[months.length - 1] ?? {
      month: currentMonth,
      payable_paise: staff.monthly_salary_paise,
      paid_paise: 0,
      pending_paise: staff.monthly_salary_paise,
      bonus_paise: 0,
      note: null,
      payments: [],
    };

  const yearOptions = (() => {
    const nowY = Number(currentYear);
    const minY = Math.min(nowY - 2, staff.join_date ? Number(staff.join_date.slice(0, 4)) : nowY - 1);
    const opts: { value: string; label: string }[] = [];
    for (let y = nowY + 1; y >= minY; y -= 1) {
      opts.push({ value: String(y), label: String(y) });
    }
    return opts;
  })();

  function toggleMonth(monthKey: string) {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(monthKey)) next.delete(monthKey);
      else next.add(monthKey);
      return next;
    });
  }

  async function savePayable() {
    if (!payableTarget) return;
    if (payablePaise === null || payablePaise < 0) {
      setPayableError('Enter 0 or more.');
      return;
    }
    if (payablePaise !== staff.monthly_salary_paise && !payableNote.trim()) {
      setPayableError("Say why this month's payable amount differs from the monthly salary.");
      return;
    }
    setPayableError(null);
    try {
      await payableMutation.mutateAsync({
        staffId: staff.id,
        month: payableTarget.month,
        body: {
          payable_paise: payablePaise,
          note: payableNote.trim() || null,
        },
      });
      toast.success('Payable amount saved.');
      setPayableTarget(null);
    } catch {
      setPayableError('Could not save payable amount. Try again.');
    }
  }

  async function saveTxnEdit() {
    if (!editTxnTarget) return;
    if (txnAmountPaise === null || txnAmountPaise <= 0) {
      setTxnError('Enter an amount above ₹0.');
      return;
    }
    setTxnError(null);
    try {
      await updateTxnMutation.mutateAsync({
        id: editTxnTarget.id,
        body: {
          amount_paise: txnAmountPaise,
          txn_date: txnDate,
          method: txnMethod,
          salary_month: txnMonth,
          note: txnNote.trim() || null,
        },
      });
      toast.success('Saved.');
      setEditTxnTarget(null);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_VOIDED') {
        setTxnError('A cancelled entry cannot be changed.');
        return;
      }
      setTxnError('Could not save changes. Try again.');
    }
  }

  return (
    <div className="space-y-5">
      <BackButton fallback={`/b/${slug}/staff`} fallbackLabel="Back to staff" />

      <Card>
        <CardBody className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
                {staff.name}
              </h1>
              {staff.is_instructor && <Badge tone="info">Instructor</Badge>}
              {!staff.active && <Badge tone="neutral">Inactive</Badge>}
            </div>
            <p className="text-[14px] text-text-secondary">
              {`${staff.designation} · ${formatPhoneDisplay(staff.phone)}`}
              {staff.join_date ? ` · Joined ${formatDate(staff.join_date)}` : ''}
            </p>
            <p className="text-[13px] text-text-muted">
              {login
                ? `Signs in as ${login.email} · ${login.role.replace('_', ' ')} · ${login.active ? 'active' : 'inactive'}`
                : 'No login. The owner can add one under Users.'}
            </p>
            {staff.address && <p className="text-[13px] text-text-muted">{staff.address}</p>}
            {staff.notes && <p className="text-[13px] text-text-muted">{staff.notes}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setPayOpen(true)}>
              Pay
            </Button>
            <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditStaffOpen(true)}>
              Edit
            </Button>
            <ExportExcelButton
              slug={slug}
              kind="salary"
              filters={{ staff_id: String(staff.id) }}
              defaultPeriod={{ mode: 'year', year: Number(year) }}
            />
          </div>
        </CardBody>
      </Card>

      {staff.is_instructor && (() => {
        const withNowPaise =
          cashQuery.data?.items.find((i) => i.instructor.id === staff.id)?.amount_paise ?? 0;
        const handovers = handoversQuery.data?.items ?? [];
        const handoverColumns: DataTableColumn<CashHandover>[] = [
          {
            id: 'received_on',
            header: 'Received on',
            cardRole: 'subtitle',
            cell: (r) => (
              <span className="tabular whitespace-nowrap text-[13px] text-text">
                {formatDate(r.received_on)}
              </span>
            ),
          },
          {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            cardRole: 'value',
            cell: (r) => (
              <span className="tabular whitespace-nowrap text-[14px] font-bold text-text">
                {formatINR(r.amount_paise)}
                {(r.deleted_paise ?? 0) > 0 && (
                  <span className="block text-[12px] font-normal text-text-secondary">
                    Deleted students: {formatINR(r.deleted_paise ?? 0)}
                  </span>
                )}
              </span>
            ),
          },
          {
            id: 'count',
            header: 'Receipts',
            align: 'right',
            cardRole: 'meta',
            cell: (r) => <span className="tabular text-[13px] text-text-secondary">{r.count}</span>,
          },
          {
            id: 'note',
            header: 'Note',
            cardRole: 'meta',
            cell: (r) => (
              <span className="text-[13px] text-text-secondary">{r.note ?? '—'}</span>
            ),
          },
          {
            id: 'created_by',
            header: 'Recorded by',
            cardRole: 'meta',
            cell: (r) => (
              <span className="text-[13px] text-text-secondary">{r.created_by_name}</span>
            ),
          },
        ];

        return (
          <div className="space-y-4">
            <Card className="max-w-sm">
              <CardBody className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Users className="h-5 w-5 text-text-muted" aria-hidden="true" />
                  <span className="text-[14px] font-medium text-text">
                    {`Students assigned: ${studentsAssigned}`}
                  </span>
                </div>
                <Link
                  to={`/b/${slug}/students?instructor_id=${staff.id}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[13px] font-semibold text-red hover:underline md:min-h-0 md:min-w-0"
                >
                  View
                </Link>
              </CardBody>
            </Card>

            <PermissionsCard
              slug={slug}
              staffId={staff.id}
              name={staff.name}
              permissions={staff.permissions}
              canEdit={isOwner}
            />

            <Card>
              <CardHeader>
                <CardTitle as="h2">Cash handed in</CardTitle>
              </CardHeader>
              <CardBody className="space-y-3">
                <p className="tabular text-[14px] font-semibold text-text">
                  With {staff.name} now: {formatINR(withNowPaise)}
                </p>
                {handoversQuery.isLoading ? (
                  <Skeleton shape="text" />
                ) : handovers.length === 0 ? (
                  <p className="text-[14px] text-text-muted">No cash handed in yet.</p>
                ) : (
                  <DataTable
                    columns={handoverColumns}
                    rows={handovers}
                    getRowId={(r) => String(r.id)}
                    aria-label="Cash handed in"
                  />
                )}
              </CardBody>
            </Card>
          </div>
        );
      })()}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-[20px] font-bold uppercase tracking-[0.02em] text-text">
          Salary ledger
        </h2>
        <Select
          label="Year"
          value={year}
          onChange={setYear}
          options={yearOptions}
          wrapperClassName="w-[120px]"
        />
      </div>

      {salaryQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : months.length === 0 ? (
        <EmptyState icon={<Wallet className="h-6 w-6" />} message="No months in this year." />
      ) : (
        <div className="space-y-3">
          {months.map((sm) => {
            const expanded = expandedMonths.has(sm.month);
            return (
              <Card key={sm.month}>
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleMonth(sm.month)}
                      aria-expanded={expanded}
                      className="flex min-h-[44px] items-center gap-2 text-left font-semibold text-text md:min-h-0"
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-text-muted" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-text-muted" />
                      )}
                      <span className="tabular">{sm.month}</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-4 text-[13px] tabular">
                      <div className="flex items-center gap-1">
                        <span className="text-text-muted">Payable</span>
                        <span className="font-semibold text-text">{formatINR(sm.payable_paise)}</span>
                        <IconButton
                          variant="ghost"
                          size="sm"
                          aria-label={`Edit payable for ${sm.month}`}
                          title="Edit payable"
                          icon={<Pencil className="h-3.5 w-3.5" />}
                          onClick={() => setPayableTarget(sm)}
                        />
                      </div>
                      <div>
                        <span className="text-text-muted">Paid </span>
                        <span className="font-semibold text-text">{formatINR(sm.paid_paise)}</span>
                      </div>
                      <div>
                        <span className="text-text-muted">Pending </span>
                        <span
                          className={
                            sm.pending_paise > 0
                              ? 'font-semibold text-danger-text'
                              : 'font-semibold text-text'
                          }
                        >
                          {formatINR(sm.pending_paise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-text-muted">Bonus </span>
                        <span className="font-semibold text-text">{formatINR(sm.bonus_paise)}</span>
                      </div>
                    </div>
                  </div>
                  {sm.note && <p className="text-[12px] text-text-muted">{`Note: ${sm.note}`}</p>}

                  {expanded && (
                    <div className="border-t border-border pt-3">
                      {sm.payments.length === 0 ? (
                        <p className="text-[13px] text-text-muted">No payments recorded for this month.</p>
                      ) : (
                        <div className="divide-y divide-border">
                          {sm.payments.map((tx) => (
                            <div
                              key={tx.id}
                              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium text-text">
                                    {tx.salary_kind ? SALARY_KIND_LABELS[tx.salary_kind] : 'Payment'}
                                  </span>
                                  <span className="text-text-muted">{formatDate(tx.txn_date)}</span>
                                  <span className="text-text-muted">{METHOD_LABELS[tx.method]}</span>
                                  {tx.voided_at && <Badge tone="danger">Cancelled</Badge>}
                                </div>
                                {tx.note && <p className="text-[12px] text-text-muted">{tx.note}</p>}
                                {tx.void_reason && (
                                  <p className="text-[12px] text-danger-text">{`Cancelled: ${tx.void_reason}`}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={
                                    tx.voided_at
                                      ? 'font-semibold tabular text-text-muted line-through'
                                      : 'font-semibold tabular text-text'
                                  }
                                >
                                  {formatINR(tx.amount_paise)}
                                </span>
                                {!tx.voided_at && (
                                  <>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setEditTxnTarget(tx)}
                                    >
                                      Edit
                                    </Button>
                                    <Button
                                      variant="danger-outline"
                                      size="sm"
                                      icon={<XCircle className="h-3.5 w-3.5" />}
                                      onClick={() => setCancelTarget(tx)}
                                    >
                                      Cancel
                                    </Button>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      <StaffDialog
        slug={slug}
        open={editStaffOpen}
        editing={staff}
        onOpenChange={setEditStaffOpen}
      />

      <PaySalaryDialog
        slug={slug}
        open={payOpen}
        staff={staff}
        month={currentMonthSummary.month}
        payablePaise={currentMonthSummary.payable_paise}
        paidPaise={currentMonthSummary.paid_paise}
        pendingPaise={currentMonthSummary.pending_paise}
        onOpenChange={setPayOpen}
      />

      <Dialog
        open={Boolean(payableTarget)}
        onOpenChange={(open) => {
          if (!open) setPayableTarget(null);
        }}
        size="sm"
        title={payableTarget ? `Payable for ${payableTarget.month}` : 'Payable amount'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPayableTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={payableMutation.isPending}
              disabled={isOffline}
              onClick={() => void savePayable()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {payableError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {payableError}
            </div>
          )}
          <MoneyField
            label="Payable amount"
            required
            value={payablePaise}
            onChange={setPayablePaise}
          />
          <Textarea
            label="Note"
            value={payableNote}
            onChange={(e) => setPayableNote(e.target.value)}
            maxLength={500}
          />
        </div>
      </Dialog>

      <Dialog
        open={Boolean(editTxnTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTxnTarget(null);
        }}
        size="sm"
        title="Edit payment"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditTxnTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={updateTxnMutation.isPending}
              disabled={isOffline}
              onClick={() => void saveTxnEdit()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {txnError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {txnError}
            </div>
          )}
          <MoneyField label="Amount" required value={txnAmountPaise} onChange={setTxnAmountPaise} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField label="Date" required value={txnDate} onChange={setTxnDate} />
            <DateField label="Month" variant="month" required value={txnMonth} onChange={setTxnMonth} />
          </div>
          <SegmentedControl
            aria-label="Payment method"
            options={METHOD_OPTIONS}
            value={txnMethod}
            onChange={(v) => setTxnMethod(v as Method)}
            fullWidth
          />
          <Textarea label="Note" value={txnNote} onChange={(e) => setTxnNote(e.target.value)} maxLength={500} />
        </div>
      </Dialog>

      <CancelTxnDialog
        slug={slug}
        transaction={cancelTarget}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      />
    </div>
  );
}
