import {
  formatDate,
  formatINR,
  JOB_STATUS_ORDER,
  jobStatusLabel,
  type EpJob01Query,
  type Job,
  type JobStatus,
} from '@pulikkal/shared';
import { ClipboardList, Hash, IndianRupee, Plus, Scale, Wallet } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ExportExcelButton } from '../../../components/export/ExportExcelButton';
import { Badge } from '../../../components/ui/Badge';
import { JOB_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { LoadMore } from '../../../components/ui/LoadMore';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import type { IdempotencyKeys } from '../../../lib/idempotency';
import { useSettings } from '../../settings/api';
import { useJobs } from '../api';
import { JobFormDialog } from '../components/job-form.dialog';
import { kindLabel } from '../labels';

const FILTER_KEYS = ['q', 'status', 'kind', 'from', 'to'] as const;
const STATUSES: JobStatus[] = [...JOB_STATUS_ORDER, 'cancelled'];
const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  ...STATUSES.map((s) => ({ value: s, label: jobStatusLabel(s) })),
];
const NO_TOTALS = { count: 0, agreed_paise: 0, paid_paise: 0, balance_paise: 0 };

const canTakePayment = (job: Job) => job.status !== 'cancelled' && job.balance_paise > 0;

/** SCR-JOBS (docs/09): the register of paperwork jobs (BR-JOB-08, D-108). */
export function JobsPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const isPhone = useIsPhone();
  // Kept by the page, so a key survives closing and reopening a dialog (D-084).
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const settingsQuery = useSettings(slug);
  const kinds = useMemo(() => settingsQuery.data?.paperwork_kinds ?? [], [settingsQuery.data]);
  const hasActiveKind = kinds.some((k) => k.active);

  const q = searchParams.get('q') ?? '';
  const statusParam = searchParams.get('status') ?? '';
  const status = STATUSES.find((s) => s === statusParam);
  const kind = searchParams.get('kind') ?? '';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const rangeInvalid = Boolean(from && to && to < from);

  const filters = useMemo<Omit<EpJob01Query, 'cursor'>>(
    () => ({
      ...(q ? { q } : {}),
      ...(status ? { status } : {}),
      ...(kind ? { kind } : {}),
      // A range that ends before it starts is not sent; the field says why.
      ...(from && !rangeInvalid ? { from } : {}),
      ...(to && !rangeInvalid ? { to } : {}),
    }),
    [q, status, kind, from, to, rangeInvalid],
  );
  const jobsQuery = useJobs(slug, filters);
  const rows = useMemo(() => (jobsQuery.data?.pages ?? []).flatMap((p) => p.items), [jobsQuery.data]);
  const totals = jobsQuery.data?.pages[0]?.totals ?? NO_TOTALS;
  const activeFilterCount = [status, kind, from, to].filter(Boolean).length;
  const hasFilters = activeFilterCount > 0 || Boolean(q);

  function setParams(patch: Record<string, string>) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  }

  const clearFilters = () => setParams(Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])));
  const openNew = () => setParams({ new: '1', job: '', take: '' });
  const openJob = (job: Job, pay = false) =>
    setParams({ job: String(job.id), take: pay ? '1' : '', new: '' });

  const jobParam = searchParams.get('job') ?? '';
  const jobId = /^[1-9]\d*$/.test(jobParam) ? Number(jobParam) : null;

  const columns = useMemo<DataTableColumn<Job>[]>(() => {
    const balance: DataTableColumn<Job> = {
      id: 'balance',
      header: 'Balance',
      cardRole: 'value',
      align: 'right',
      cell: (j) => (
        <span className={j.balance_paise > 0 ? 'tabular font-semibold text-danger-text' : 'tabular'}>
          {formatINR(j.balance_paise)}
        </span>
      ),
    };
    const statusBadge: DataTableColumn<Job> = {
      id: 'status',
      header: 'Status',
      cardRole: 'badge',
      cell: (j) => (
        <Badge tone={JOB_STATUS_BADGE[j.status].tone}>{JOB_STATUS_BADGE[j.status].label}</Badge>
      ),
    };
    // The card of docs/07 section 7: customer, phone and vehicle, kind and date, "Paid ₹x of ₹y".
    if (isPhone) {
      return [
        { id: 'customer', header: 'Customer', cardRole: 'title', cell: (j) => j.customer_name },
        {
          id: 'contact',
          header: 'Phone and vehicle',
          cardRole: 'subtitle',
          cell: (j) => [j.phone, j.vehicle_no].filter(Boolean).join(' · '),
        },
        {
          id: 'kind',
          header: 'Kind',
          cardRole: 'meta',
          cell: (j) => `${kindLabel(kinds, j.kind)} · ${formatDate(j.received_on)}`,
        },
        {
          id: 'paid',
          header: 'Paid',
          cardRole: 'meta',
          cell: (j) => `Paid ${formatINR(j.paid_paise)} of ${formatINR(j.agreed_fee_paise)}`,
        },
        balance,
        statusBadge,
      ];
    }
    return [
      {
        id: 'received_on',
        header: 'Received on',
        cardRole: 'meta',
        cell: (j) => <span className="whitespace-nowrap">{formatDate(j.received_on)}</span>,
      },
      {
        id: 'customer',
        header: 'Customer',
        cardRole: 'title',
        cell: (j) => (
          <div>
            <span className="font-semibold text-text">{j.customer_name}</span>
            <p className="tabular text-[12px] text-text-muted">{j.phone}</p>
          </div>
        ),
      },
      {
        id: 'vehicle',
        header: 'Vehicle',
        cardRole: 'meta',
        hideBelow: 'xl',
        cell: (j) => <span className="tabular">{j.vehicle_no ?? '—'}</span>,
      },
      { id: 'kind', header: 'Kind', cardRole: 'meta', cell: (j) => kindLabel(kinds, j.kind) },
      {
        id: 'agreed',
        header: 'Agreed fee',
        cardRole: 'meta',
        align: 'right',
        hideBelow: 'lg',
        cell: (j) => <span className="tabular">{formatINR(j.agreed_fee_paise)}</span>,
      },
      {
        id: 'paid',
        header: 'Paid',
        cardRole: 'meta',
        align: 'right',
        hideBelow: 'lg',
        cell: (j) => <span className="tabular">{formatINR(j.paid_paise)}</span>,
      },
      balance,
      statusBadge,
    ];
  }, [isPhone, kinds]);

  const statusValue = status ?? '';
  const filterControls = (
    <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
      {/* A segmented control from 1280 px, a select below it. */}
      <div className="hidden xl:block">
        <SegmentedControl
          aria-label="Status"
          options={STATUS_OPTIONS}
          value={statusValue}
          onChange={(v) => setParams({ status: v })}
        />
      </div>
      <Select
        label="Status"
        value={statusValue}
        onChange={(v) => setParams({ status: v })}
        options={STATUS_OPTIONS}
        wrapperClassName="md:w-[190px] xl:hidden"
      />
      <Select
        label="Kind"
        value={kind}
        onChange={(v) => setParams({ kind: v })}
        options={[
          { value: '', label: 'All kinds' },
          ...kinds.map((k) => ({ value: k.code, label: k.label })),
        ]}
        wrapperClassName="md:w-[190px]"
      />
      <DateField
        label="Received from"
        value={from}
        onChange={(v) => setParams({ from: v })}
        wrapperClassName="md:w-[170px]"
      />
      <DateField
        label="Received to"
        value={to}
        onChange={(v) => setParams({ to: v })}
        error={rangeInvalid ? 'The end date must be on or after the start date.' : undefined}
        wrapperClassName="md:w-[170px]"
      />
    </div>
  );

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            Paperwork
          </h1>
          {jobsQuery.isSuccess && (
            <span className="tabular text-[14px] font-medium text-text-secondary">
              {rows.length} loaded
            </span>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ExportExcelButton slug={slug} kind="paperwork" />
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              disabled={!hasActiveKind}
              onClick={openNew}
            >
              Add job
            </Button>
          </div>
          {settingsQuery.isSuccess && !hasActiveKind && (
            <p className="text-[12px] text-text-muted">Add a kind of paperwork in Settings first.</p>
          )}
        </div>
      </div>

      {/* On a phone the strip scrolls sideways, so the keyboard must reach it. */}
      <div
        role="group"
        aria-label="Totals"
        tabIndex={isPhone ? 0 : undefined}
        className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0 md:pb-0"
      >
        {(
          [
            ['Agreed', totals.agreed_paise, <Wallet key="i" className="h-5 w-5" />],
            ['Received', totals.paid_paise, <IndianRupee key="i" className="h-5 w-5" />],
            ['Balance', totals.balance_paise, <Scale key="i" className="h-5 w-5" />],
          ] as const
        ).map(([label, paise, icon]) => (
          <StatCard
            key={label}
            label={label}
            value={paise}
            from={paise}
            roundTo={100}
            formatter={(v) => formatINR(v)}
            icon={icon}
            className="min-w-[160px] shrink-0 md:min-w-0"
          />
        ))}
        <StatCard
          label="Jobs"
          value={totals.count}
          from={totals.count}
          icon={<Hash className="h-5 w-5" />}
          className="min-w-[160px] shrink-0 md:min-w-0"
        />
      </div>

      <FilterBar
        searchValue={q}
        onSearchChange={(v) => setParams({ q: v })}
        searchPlaceholder="Search name, phone or vehicle number…"
        activeCount={activeFilterCount}
        onClearAll={hasFilters ? clearFilters : undefined}
        filters={filterControls}
      />

      {jobsQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : jobsQuery.isError ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          message="Could not load the jobs."
          primaryAction={{ label: 'Try again', onClick: () => void jobsQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            message="No jobs match these filters."
            primaryAction={{ label: 'Clear filters', onClick: clearFilters }}
          />
        ) : (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            message="No paperwork jobs yet."
            primaryAction={hasActiveKind ? { label: 'Add job', onClick: openNew } : undefined}
          />
        )
      ) : (
        <>
          <DataTable
            aria-label="Paperwork jobs"
            columns={columns}
            rows={rows}
            getRowId={(j) => String(j.id)}
            onRowClick={(j) => openJob(j)}
            rowActions={(j) => [
              ...(isPhone ? [] : [{ id: 'open', label: 'Open', onClick: () => openJob(j) }]),
              ...(canTakePayment(j)
                ? [{ id: 'pay', label: 'Take payment', onClick: () => openJob(j, true) }]
                : []),
            ]}
          />
          {jobsQuery.hasNextPage && (
            <LoadMore
              count={rows.length}
              hasMore
              loading={jobsQuery.isFetchingNextPage}
              onLoadMore={() => void jobsQuery.fetchNextPage()}
            />
          )}
        </>
      )}

      <JobFormDialog
        slug={slug}
        isNew={searchParams.get('new') === '1' && hasActiveKind}
        jobId={jobId}
        // `take`, because `pay` opens the shell's "Record payment" dialog.
        payOpen={searchParams.get('take') === '1'}
        kinds={kinds}
        idemKeys={idemKeys.current}
        onClose={() => setParams({ new: '', job: '', take: '' })}
        onPayOpenChange={(open) => setParams({ take: open ? '1' : '' })}
      />
    </div>
  );
}
