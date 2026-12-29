import {
  formatINR,
  monthOf,
  todayIST,
  type CashWithInstructor,
  type Method,
  type Payment,
  type PaymentKind,
  type PaymentsQuery,
} from '@pulikkal/shared';
import { IndianRupee, Plus, ReceiptText, RotateCcw, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Checkbox } from '../../../components/ui/Checkbox';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { LoadMore } from '../../../components/ui/LoadMore';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { useStaff } from '../../students/api';
import { useCashWithInstructors, usePayments } from '../api';
import { CancelPaymentDialog } from '../components/cancel-payment.dialog';
import { MarkReceivedDialog } from '../components/mark-received.dialog';
import { PaymentsTable } from '../components/PaymentsTable';
import { ToApproveCard } from '../components/to-approve.card';

const FILTER_KEYS = [
  'q',
  'from',
  'to',
  'method',
  'kind',
  'voided',
  'collected_by_staff_id',
  'opening',
] as const;

function currentMonthRange(): { from: string; to: string } {
  const ym = monthOf(todayIST());
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${ym}-01`,
    to: `${ym}-${String(lastDay).padStart(2, '0')}`,
  };
}

/**
 * SCR-PAYMENTS (docs/09 §5): Payments and refunds list, API-computed totals, filters, receipt & cancel.
 */
export function PaymentsPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [cancelTarget, setCancelTarget] = useState<Payment | null>(null);
  const [handoverTarget, setHandoverTarget] = useState<CashWithInstructor | null>(null);

  const defaults = useMemo(() => currentMonthRange(), []);

  const filters = useMemo<Omit<PaymentsQuery, 'cursor'>>(() => {
    const q: Omit<PaymentsQuery, 'cursor'> = {};
    const search = searchParams.get('q');
    if (search) q.q = search;
    q.from = searchParams.get('from') ?? defaults.from;
    q.to = searchParams.get('to') ?? defaults.to;
    const method = searchParams.get('method');
    if (method === 'cash' || method === 'upi' || method === 'bank' || method === 'other') {
      q.method = method as Method;
    }
    const kind = searchParams.get('kind');
    if (kind === 'payment' || kind === 'refund') q.kind = kind as PaymentKind;
    const voided = searchParams.get('voided');
    if (voided === 'yes' || voided === 'no' || voided === 'all') q.voided = voided;
    else q.voided = 'all';
    const collectedBy = searchParams.get('collected_by_staff_id');
    if (collectedBy && /^[1-9]\d*$/.test(collectedBy)) {
      q.collected_by_staff_id = collectedBy;
    }
    const opening = searchParams.get('opening');
    if (opening === 'yes') q.opening = 'yes';
    return q;
  }, [searchParams, defaults]);

  const paymentsQuery = usePayments(slug, filters);
  const cashQuery = useCashWithInstructors(slug);
  const instructorsQuery = useStaff(slug, { instructors: '1' });

  const instructorOptions = useMemo(
    () => [
      { value: '', label: 'Anyone' },
      ...(instructorsQuery.data?.items ?? []).map((s) => ({
        value: String(s.id),
        label: s.name,
      })),
    ],
    [instructorsQuery.data],
  );

  const rows = useMemo(() => {
    const pages = paymentsQuery.data?.pages ?? [];
    return pages.flatMap((p) => p.items);
  }, [paymentsQuery.data]);

  const totals = paymentsQuery.data?.pages[0]?.totals ?? {
    received_paise: 0,
    refunded_paise: 0,
    voided_paise: 0,
    count: 0,
  };

  const activeNonSearchCount = useMemo(() => {
    let count = 0;
    for (const key of FILTER_KEYS) {
      if (key === 'q') continue;
      if (searchParams.get(key)) count += 1;
    }
    return count;
  }, [searchParams]);

  const hasAnyFilter = activeNonSearchCount > 0 || Boolean(filters.q);

  function updateFilter(key: (typeof FILTER_KEYS)[number], value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function clearAllFilters() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of FILTER_KEYS) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function openRecordPayment() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('pay', '1');
        return next;
      },
      { replace: true },
    );
  }

  const filterControls = (
    <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
      <DateField
        label="From"
        value={filters.from ?? ''}
        onChange={(v) => updateFilter('from', v)}
        wrapperClassName="md:w-[150px]"
      />
      <DateField
        label="To"
        value={filters.to ?? ''}
        onChange={(v) => updateFilter('to', v)}
        wrapperClassName="md:w-[150px]"
      />
      <Select
        label="Method"
        value={filters.method ?? ''}
        onChange={(v) => updateFilter('method', v)}
        options={[
          { value: '', label: 'All methods' },
          { value: 'cash', label: 'Cash' },
          { value: 'upi', label: 'UPI' },
          { value: 'bank', label: 'Bank' },
          { value: 'other', label: 'Other' },
        ]}
        wrapperClassName="md:w-[140px]"
      />
      <Select
        label="Type"
        value={filters.kind ?? ''}
        onChange={(v) => updateFilter('kind', v)}
        options={[
          { value: '', label: 'All types' },
          { value: 'payment', label: 'Payment' },
          { value: 'refund', label: 'Refund' },
        ]}
        wrapperClassName="md:w-[130px]"
      />
      <Select
        label="Cancelled"
        value={filters.voided ?? 'all'}
        onChange={(v) => updateFilter('voided', v === 'all' ? '' : v)}
        options={[
          { value: 'all', label: 'Show all' },
          { value: 'no', label: 'Hide cancelled' },
          { value: 'yes', label: 'Only cancelled' },
        ]}
        wrapperClassName="md:w-[155px]"
      />
      <Select
        label="Collected by"
        value={filters.collected_by_staff_id ?? ''}
        onChange={(v) => updateFilter('collected_by_staff_id', v)}
        options={instructorOptions}
        wrapperClassName="md:w-[160px]"
      />
      <div className="pb-1.5">
        <Checkbox
          label="Include opening figures"
          checked={filters.opening === 'yes'}
          onCheckedChange={(checked) => updateFilter('opening', checked ? 'yes' : '')}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Payments
        </h1>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" />}
          onClick={openRecordPayment}
        >
          Record payment
        </Button>
      </div>

      <ToApproveCard slug={slug} />

      {(cashQuery.data?.items.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle as="h2">Cash with instructors</CardTitle>
          </CardHeader>
          <CardBody className="divide-y divide-border p-0">
            {cashQuery.data!.items.map((item) => (
              <div
                key={item.instructor.id}
                className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
                  <span className="font-semibold text-text">{item.instructor.name}</span>
                  <span className="tabular font-bold text-text">
                    {formatINR(item.amount_paise)}
                  </span>
                  <span className="tabular text-text-muted">
                    {item.count} {item.count === 1 ? 'receipt' : 'receipts'}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  className="w-full sm:w-auto"
                  onClick={() => setHandoverTarget(item)}
                >
                  Mark received
                </Button>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <StatCard
          label="Received"
          value={totals.received_paise}
          from={totals.received_paise}
          roundTo={100}
          formatter={(v) => formatINR(v)}
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <StatCard
          label="Refunded"
          value={totals.refunded_paise}
          from={totals.refunded_paise}
          roundTo={100}
          formatter={(v) => formatINR(v)}
          icon={<RotateCcw className="h-4 w-4" />}
        />
        <StatCard
          label="Cancelled"
          value={totals.voided_paise}
          from={totals.voided_paise}
          roundTo={100}
          formatter={(v) => formatINR(v)}
          icon={<XCircle className="h-4 w-4" />}
        />
        <StatCard
          label="Entries"
          value={totals.count}
          from={totals.count}
          icon={<ReceiptText className="h-4 w-4" />}
        />
      </div>

      <FilterBar
        searchValue={filters.q ?? ''}
        onSearchChange={(next) => updateFilter('q', next.trim())}
        searchPlaceholder="Search receipt, student or reference…"
        activeCount={activeNonSearchCount}
        onClearAll={hasAnyFilter ? clearAllFilters : undefined}
        filters={filterControls}
      />

      {paymentsQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : paymentsQuery.isError ? (
        <EmptyState
          icon={<ReceiptText className="h-6 w-6" />}
          message="Could not load payments."
          primaryAction={{ label: 'Try again', onClick: () => void paymentsQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        hasAnyFilter ? (
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            message="No payments match these filters."
            primaryAction={{ label: 'Clear filters', onClick: clearAllFilters }}
          />
        ) : (
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            message="No payments in this period."
            primaryAction={{
              label: 'Record payment',
              icon: <Plus className="h-4 w-4" />,
              onClick: openRecordPayment,
            }}
          />
        )
      ) : (
        <>
          <PaymentsTable
            slug={slug}
            rows={rows}
            onCancel={(p) => setCancelTarget(p)}
            onOpenReceipt={(p) => navigate(`/b/${slug}/payments/${p.id}/receipt`)}
          />
          <LoadMore
            count={rows.length}
            hasMore={Boolean(paymentsQuery.hasNextPage)}
            loading={paymentsQuery.isFetchingNextPage}
            onLoadMore={() => void paymentsQuery.fetchNextPage()}
          />
        </>
      )}

      <CancelPaymentDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        slug={slug}
        payment={cancelTarget}
      />

      <MarkReceivedDialog
        open={Boolean(handoverTarget)}
        onOpenChange={(open) => {
          if (!open) setHandoverTarget(null);
        }}
        slug={slug}
        item={handoverTarget}
      />
    </div>
  );
}
