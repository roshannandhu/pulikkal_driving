import {
  ApiError,
  formatDate,
  formatINR,
  todayIST,
  type DuesItem,
  type DuesQuery,
  type StudentCategory,
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  studentMarkVariant,
} from '@pulikkal/shared';
import { CheckCircle2, IndianRupee, MessageSquare } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Avatar } from '../../../components/ui/Avatar';
import { Badge } from '../../../components/ui/Badge';
import { formatDuesFlagBadge, OTHER_LABEL_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { LoadMore } from '../../../components/ui/LoadMore';
import { LPlate } from '../../../components/ui/LPlate';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useGroups } from '../../groups/api';
import { formatReminderToast } from '../../whatsapp/labels';
import { useDues, useRemindStudent } from '../api';
import { RemindManyDialog } from '../components/remind-many.dialog';

const FILTER_KEYS = ['q', 'category', 'group_id', 'test_within_days'] as const;

function daysUntil(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * SCR-DUES (docs/09 §5): Active students with outstanding balance, nearest test first.
 * Remind actions and Group filter arrive in Stage F11.
 */
export function DuesPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const isOffline = useIsOffline();
  const isPhone = useIsPhone();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [remindManyOpen, setRemindManyOpen] = useState(false);
  const today = todayIST();

  const filters = useMemo<Omit<DuesQuery, 'cursor'>>(() => {
    const q: Omit<DuesQuery, 'cursor'> = {};
    const search = searchParams.get('q');
    if (search) q.q = search;
    const cat = searchParams.get('category');
    if (cat === 'learning_licence' || cat === 'licence_only' || cat === 'learning') {
      q.category = cat as StudentCategory;
    }
    const grp = searchParams.get('group_id');
    if (grp) q.group_id = grp;
    const within = searchParams.get('test_within_days');
    if (within && /^\d+$/.test(within)) q.test_within_days = within;
    return q;
  }, [searchParams]);

  const duesQuery = useDues(slug, filters);
  const groupsQuery = useGroups(slug, false);
  const remindMutation = useRemindStudent(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const tickedIds = useMemo(
    () => [...selectedIds].map(Number).filter((n) => Number.isFinite(n) && n > 0),
    [selectedIds],
  );

  async function handleRemindRow(row: DuesItem) {
    try {
      const res = await sendWithKey(idemKeys.current, 'remind:' + row.id, null, (key) =>
        remindMutation.mutateAsync({
          studentId: row.id,
          idempotencyKey: key,
        }),
      );
      const msg = formatReminderToast(row.name, res.message);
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

  const rows = useMemo<DuesItem[]>(() => {
    const pages = duesQuery.data?.pages ?? [];
    return pages.flatMap((p) => p.items);
  }, [duesQuery.data]);

  const totals = duesQuery.data?.pages[0]?.totals ?? {
    students: 0,
    outstanding_paise: 0,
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

  function openPayForStudent(studentId: number) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('pay', String(studentId));
        return next;
      },
      { replace: true },
    );
  }

  const columns: DataTableColumn<DuesItem>[] = [
    {
      id: 'student',
      header: 'Student',
      cardRole: 'title',
      cell: (row) => (
        <div className="flex min-w-0 max-w-[200px] items-center gap-2">
          <Avatar name={row.name} size={32} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <LPlate size={16} variant={studentMarkVariant(row.category)} />
              <Link
                to={`/b/${slug}/students/${row.id}`}
                onClick={(e) => e.stopPropagation()}
                className="flex min-h-[44px] min-w-0 items-center font-semibold text-text hover:text-red hover:underline md:min-h-0"
              >
                <span className="truncate">{row.name}</span>
              </Link>
            </div>
            <p className="tabular text-[12px] text-text-muted">{row.code}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'test_date',
      header: 'Test date',
      cardRole: 'badge',
      cell: (row) => {
        if (!row.test_date) {
          return (
            <Badge tone={OTHER_LABEL_BADGE.no_test_date.tone}>
              {OTHER_LABEL_BADGE.no_test_date.label}
            </Badge>
          );
        }
        const badge = row.overdue
          ? formatDuesFlagBadge('overdue')
          : row.test_soon
            ? formatDuesFlagBadge('test_soon', daysUntil(today, row.test_date))
            : null;
        return (
          <div className="flex flex-col items-start gap-1">
            <span className="tabular whitespace-nowrap text-[13px] text-text">
              {formatDate(row.test_date)}
            </span>
            {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
          </div>
        );
      },
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'right',
      cardRole: 'value',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[15px] font-bold text-danger-text">
          {formatINR(row.money.balance_paise)}
        </span>
      ),
    },
    {
      id: 'paid_total',
      header: 'Paid of total',
      align: 'right',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] text-text-secondary">
          {isPhone ? 'Paid ' : ''}
          {formatINR(row.money.paid_paise)} of {formatINR(row.money.total_fee_paise)}
        </span>
      ),
    },
    {
      id: 'last_reminded',
      header: 'Last reminded',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] text-text-muted">
          {row.last_reminded_on
            ? `${isPhone ? 'Reminded ' : ''}${formatDate(row.last_reminded_on)}`
            : isPhone
              ? 'Not reminded yet'
              : 'Never'}
        </span>
      ),
    },
  ];

  // D-090: three types, Learning + Licence first. Four choices do not fit a phone, so it is a select there.
  const categoryControl = isPhone ? (
    <Select
      label="Type"
      value={filters.category ?? ''}
      onChange={(v) => updateFilter('category', v)}
      options={[
        { value: '', label: 'All types' },
        ...STUDENT_CATEGORIES.map((c) => ({ value: c, label: studentCategoryLabel(c) })),
      ]}
    />
  ) : (
    <SegmentedControl
      aria-label="Type"
      value={filters.category ?? 'all'}
      onChange={(v) => updateFilter('category', v === 'all' ? '' : v)}
      options={[
        { value: 'all', label: 'All' },
        ...STUDENT_CATEGORIES.map((c) => ({ value: c, label: studentCategoryLabel(c) })),
      ]}
    />
  );

  const groupOptions = [
    { value: '', label: 'All groups' },
    { value: 'none', label: 'Passed with no group' },
    ...(groupsQuery.data?.items ?? []).map((g) => ({
      value: String(g.id),
      label: g.name,
    })),
  ];

  const filterControls = (
    <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
      <Select
        label="Group"
        value={filters.group_id ?? ''}
        onChange={(v) => updateFilter('group_id', v)}
        options={groupOptions}
        wrapperClassName="md:w-[180px]"
      />
      <Select
        label="Test within"
        value={filters.test_within_days ?? ''}
        onChange={(v) => updateFilter('test_within_days', v)}
        options={[
          { value: '', label: 'Any time' },
          { value: '7', label: '7 days' },
          { value: '14', label: '14 days' },
          { value: '30', label: '30 days' },
        ]}
        wrapperClassName="md:w-[150px]"
      />
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            Dues
          </h1>
          {!duesQuery.isLoading && !duesQuery.isError && (
            <p className="tabular text-[14px] font-medium text-text-secondary">
              {totals.students} {totals.students === 1 ? 'student owes' : 'students owe'}{' '}
              <span className="font-bold text-danger-text">
                {formatINR(totals.outstanding_paise)}
              </span>
            </p>
          )}
        </div>
        <Button
          variant="whatsapp"
          icon={<MessageSquare className="h-4 w-4" />}
          disabled={isOffline || rows.length === 0}
          onClick={() => setRemindManyOpen(true)}
        >
          Remind…
        </Button>
      </div>

      <FilterBar
        searchValue={filters.q ?? ''}
        onSearchChange={(next) => updateFilter('q', next.trim())}
        searchPlaceholder="Search name, code or phone…"
        activeCount={activeNonSearchCount}
        onClearAll={hasAnyFilter ? clearAllFilters : undefined}
        pinnedControls={categoryControl}
        filters={filterControls}
      />

      {duesQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : duesQuery.isError ? (
        <EmptyState
          icon={<IndianRupee className="h-6 w-6" />}
          message="Could not load dues."
          primaryAction={{ label: 'Try again', onClick: () => void duesQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        hasAnyFilter ? (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6" />}
            message="No dues match these filters."
            primaryAction={{ label: 'Clear filters', onClick: clearAllFilters }}
          />
        ) : (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6" />}
            message="Nobody owes anything. All fees are paid."
          />
        )
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(r) => String(r.id)}
            selectable
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            maxSelection={200}
            rowActions={(r) => [
              {
                id: 'remind',
                label: 'Remind',
                variant: 'whatsapp',
                disabled: isOffline || remindMutation.isPending,
                onClick: () => void handleRemindRow(r),
              },
              {
                id: 'pay',
                label: 'Record payment',
                variant: 'secondary',
                onClick: () => openPayForStudent(r.id),
              },
            ]}
            aria-label="Dues list"
          />
          <LoadMore
            count={rows.length}
            hasMore={Boolean(duesQuery.hasNextPage)}
            loading={duesQuery.isFetchingNextPage}
            onLoadMore={() => void duesQuery.fetchNextPage()}
          />
        </>
      )}

      <RemindManyDialog
        slug={slug}
        studentIds={tickedIds}
        open={remindManyOpen}
        onOpenChange={setRemindManyOpen}
        onDone={() => setSelectedIds(new Set())}
      />
    </div>
  );
}
