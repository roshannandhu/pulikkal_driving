import {
  formatDate,
  formatINR,
  monthOf,
  pricePerLitrePaise,
  todayIST,
  type EpTxn01Query,
  type Transaction,
} from '@pulikkal/shared';
import {
  Fuel,
  Hash,
  IndianRupee,
  Paperclip,
  Pencil,
  Plus,
  Tags,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { ExportExcelButton } from '../../../components/export/ExportExcelButton';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { IconButton } from '../../../components/ui/IconButton';
import { LoadMore } from '../../../components/ui/LoadMore';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { Tabs, type TabItem } from '../../../components/ui/Tabs';
import { toast } from '../../../components/ui/Toast';
import { api } from '../../../lib/api';
import { androidShareBlob, isAndroidApp } from '../../../lib/android';
import { useCategories, useTransactions, useVehicles } from '../api';
import { CancelTxnDialog } from '../components/cancel-txn.dialog';
import { CategoryDrawer } from '../components/CategoryDrawer';
import { TxnFormDialog } from '../components/txn-form.dialog';
import { VehicleLogTab } from '../components/VehicleLogTab';
import {
  formatLitres,
  METHOD_LABELS,
  MONEY_TAB_ADD_LABEL,
  MONEY_TAB_EMPTY_LABEL,
  monthBounds,
  type MoneyTab,
} from '../labels';

const FILTER_KEYS = ['q', 'category_id', 'vehicle_no', 'voided'] as const;

const EXCEL_KIND = {
  expenses: 'expenses',
  petrol: 'petrol',
  income: 'other-income',
  'vehicle-log': 'vehicle-log',
} as const;

/** The three tabs of money rows, and the Vehicle log tab (D-110). */
type PageTab = MoneyTab | 'vehicle-log';

function parseTab(raw: string | null): PageTab {
  if (raw === 'petrol' || raw === 'income' || raw === 'vehicle-log') return raw;
  return 'expenses';
}

/**
 * SCR-MONEY (docs/09 §5, P6-T09 part 1): Expenses, Petrol and Other income tabs, and the month's
 * vehicle log (D-110).
 */
export function MoneyPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [cancelTarget, setCancelTarget] = useState<Transaction | null>(null);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const pageTab = parseTab(searchParams.get('tab'));
  const isVehicleLog = pageTab === 'vehicle-log';
  // The money rows are not asked for on the Vehicle log tab; `tab` then only keeps the types whole.
  const tab: MoneyTab = isVehicleLog ? 'expenses' : pageTab;
  const defaultMonth = useMemo(() => monthOf(todayIST()), []);
  const month = searchParams.get('month') ?? defaultMonth;
  const range = useMemo(() => monthBounds(month), [month]);

  const categoriesQuery = useCategories(slug);
  const vehiclesQuery = useVehicles(slug, pageTab === 'petrol');

  const petrolCategory = useMemo(
    () => categoriesQuery.data?.items.find((c) => c.system_key === 'petrol') ?? null,
    [categoriesQuery.data],
  );

  const filters = useMemo<Omit<EpTxn01Query, 'cursor'>>(() => {
    const q: Omit<EpTxn01Query, 'cursor'> = {
      type: tab === 'income' ? 'income' : 'expense',
      from: range.from,
      to: range.to,
      voided: searchParams.get('voided') === 'all' ? 'all' : 'no',
    };
    const search = searchParams.get('q');
    if (search) q.q = search;
    if (tab === 'petrol') {
      if (petrolCategory) q.category_id = String(petrolCategory.id);
      const vehicleNo = searchParams.get('vehicle_no');
      if (vehicleNo) q.vehicle_no = vehicleNo;
    } else if (tab === 'expenses') {
      const catId = searchParams.get('category_id');
      if (catId && /^[1-9]\d*$/.test(catId)) q.category_id = catId;
    }
    return q;
  }, [tab, range, searchParams, petrolCategory]);

  // The file of the tab: the kind and the filters the tab has (docs/05 §15, D-111).
  const excelFilters = useMemo(() => {
    const get = (key: string) => searchParams.get(key) ?? '';
    const f: { category_id?: string; vehicle_no?: string; staff_id?: string } = {};
    if (pageTab === 'expenses' && /^[1-9]\d*$/.test(get('category_id'))) f.category_id = get('category_id');
    if ((pageTab === 'petrol' || pageTab === 'vehicle-log') && get('vehicle_no')) {
      f.vehicle_no = get('vehicle_no');
    }
    if (pageTab === 'vehicle-log' && /^[1-9]\d*$/.test(get('driver_staff_id'))) {
      f.staff_id = get('driver_staff_id');
    }
    return f;
  }, [pageTab, searchParams]);

  const txnsEnabled = !isVehicleLog && (tab !== 'petrol' || Boolean(petrolCategory));
  const txnsQuery = useTransactions(slug, filters, txnsEnabled);

  const rows = useMemo(
    () => (txnsQuery.data?.pages ?? []).flatMap((p) => p.items),
    [txnsQuery.data],
  );

  const totals = txnsQuery.data?.pages[0]?.totals ?? {
    expense_paise: 0,
    income_paise: 0,
    count: 0,
  };

  function updateParam(key: string, value: string) {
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

  function handleTabChange(nextTab: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', nextTab);
        next.delete('category_id');
        next.delete('vehicle_no');
        next.delete('driver_staff_id');
        return next;
      },
      { replace: true },
    );
  }

  function clearFilters() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const k of FILTER_KEYS) next.delete(k);
        return next;
      },
      { replace: true },
    );
  }

  async function handleOpenBill(key: string) {
    try {
      const blob = await api.epFile02(key);
      if (isAndroidApp()) {
        const lastPart = key.split('/').pop() || 'bill';
        const hasExt = /\.[a-z0-9]{2,5}$/i.test(lastPart);
        const ext = blob.type === 'application/pdf' ? '.pdf' : blob.type === 'image/png' ? '.png' : '.jpg';
        const fileName = hasExt ? lastPart : `${lastPart}${ext}`;
        await androidShareBlob(fileName, blob, { title: 'Bill' });
        return;
      }
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error('Could not open the file.');
    }
  }

  const activeFilterCount =
    (searchParams.get('category_id') ? 1 : 0) +
    (searchParams.get('vehicle_no') ? 1 : 0) +
    (searchParams.get('voided') === 'all' ? 1 : 0);

  const expenseCategories = useMemo(
    () => (categoriesQuery.data?.items ?? []).filter((c) => c.type === 'expense'),
    [categoriesQuery.data],
  );

  const filterControls = (
    <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
      {tab === 'expenses' && (
        <Select
          label="Category"
          value={searchParams.get('category_id') ?? ''}
          onChange={(v) => updateParam('category_id', v)}
          options={[
            { value: '', label: 'All categories' },
            ...expenseCategories.map((c) => ({ value: String(c.id), label: c.name })),
          ]}
          wrapperClassName="md:w-[190px]"
        />
      )}
      {tab === 'petrol' && (
        <Select
          label="Vehicle"
          value={searchParams.get('vehicle_no') ?? ''}
          onChange={(v) => updateParam('vehicle_no', v)}
          options={[
            { value: '', label: 'All vehicles' },
            ...(vehiclesQuery.data?.items ?? []).map((v) => ({
              value: v.vehicle_no,
              label: v.vehicle_no,
            })),
          ]}
          wrapperClassName="md:w-[170px]"
        />
      )}
      <div className="pb-1.5">
        <Checkbox
          label="Show cancelled"
          checked={searchParams.get('voided') === 'all'}
          onCheckedChange={(checked) => updateParam('voided', checked ? 'all' : '')}
        />
      </div>
    </div>
  );

  const isNewOpen = searchParams.get('new') === '1';
  const editParam = searchParams.get('edit');
  const resolvedEditTxn =
    editingTxn ??
    (editParam ? rows.find((r) => String(r.id) === editParam) ?? null : null);
  const formOpen = isNewOpen || Boolean(resolvedEditTxn);

  function closeForm() {
    setEditingTxn(null);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('new');
        next.delete('edit');
        return next;
      },
      { replace: true },
    );
  }

  function openNew() {
    setEditingTxn(null);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('new', '1');
        next.delete('edit');
        return next;
      },
      { replace: true },
    );
  }

  const columns: DataTableColumn<Transaction>[] = useMemo(() => {
    const base: DataTableColumn<Transaction>[] = [
      {
        id: 'date',
        header: 'Date',
        cardRole: 'meta',
        cell: (t) => <span className="whitespace-nowrap">{formatDate(t.txn_date)}</span>,
      },
      {
        id: 'category',
        header: 'Category',
        cardRole: 'title',
        cell: (t) => (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-text">{t.category.name}</span>
              {t.category.system_key === 'salary' && (
                <Badge tone="info">
                  {t.staff ? `Salary · ${t.staff.name}` : 'Salary'}
                </Badge>
              )}
              {t.voided_at && <Badge tone="danger">Cancelled</Badge>}
            </div>
            {t.salary_month && (
              <p className="text-[12px] text-text-muted">{`Month: ${t.salary_month}`}</p>
            )}
            {t.void_reason && (
              <p className="text-[12px] text-danger-text">{`Cancelled: ${t.void_reason}`}</p>
            )}
          </div>
        ),
      },
      ...(tab === 'petrol'
        ? ([
            {
              id: 'vehicle',
              header: 'Vehicle',
              cardRole: 'meta',
              cell: (t) => <span className="font-medium tabular">{t.vehicle_no ?? '—'}</span>,
            },
            {
              id: 'litres',
              header: 'Litres',
              cardRole: 'meta',
              align: 'right',
              cell: (t) => <span className="tabular">{formatLitres(t.litres_milli)}</span>,
            },
            {
              id: 'price_per_litre',
              header: 'Price / L',
              cardRole: 'hidden',
              align: 'right',
              cell: (t) => (
                <span className="tabular">
                  {(() => {
                    const price = pricePerLitrePaise(t.amount_paise, t.litres_milli ?? 0);
                    return price === null ? '—' : formatINR(price);
                  })()}
                </span>
              ),
            },
            {
              id: 'odometer',
              header: 'Odometer',
              cardRole: 'meta',
              align: 'right',
              cell: (t) => (
                <span className="tabular">
                  {t.odometer_km !== null ? `${t.odometer_km.toLocaleString('en-IN')} km` : '—'}
                </span>
              ),
            },
            {
              id: 'station',
              header: 'Station',
              cardRole: 'hidden',
              cell: (t) => <span>{t.station ?? '—'}</span>,
            },
          ] as DataTableColumn<Transaction>[])
        : []),
      {
        id: 'note',
        header: 'Note',
        cardRole: 'meta',
        cell: (t) => <span className="text-text-muted">{t.note ?? '—'}</span>,
      },
      {
        id: 'method',
        header: 'Method',
        cardRole: 'meta',
        cell: (t) => <span>{METHOD_LABELS[t.method]}</span>,
      },
      {
        id: 'amount',
        header: 'Amount',
        cardRole: 'value',
        align: 'right',
        cell: (t) => (
          <span
            className={
              t.voided_at
                ? 'font-semibold tabular text-text-muted line-through'
                : 'font-semibold tabular text-text'
            }
          >
            {formatINR(t.amount_paise)}
          </span>
        ),
      },
      {
        id: 'bill',
        header: 'Bill',
        cardRole: 'meta',
        cell: (t) =>
          t.bill_key ? (
            <IconButton
              variant="ghost"
              size="sm"
              aria-label={`Open bill for ${t.category.name}`}
              title="Open bill"
              icon={<Paperclip className="h-4 w-4" />}
              onClick={() => void handleOpenBill(t.bill_key!)}
            />
          ) : (
            <span className="text-text-muted">—</span>
          ),
      },
      {
        id: 'created_by',
        header: 'Entered by',
        cardRole: 'hidden',
        cell: (t) => <span className="text-text-muted">{t.created_by_name}</span>,
      },
      {
        id: 'actions',
        header: 'Actions',
        cardRole: 'actions',
        align: 'right',
        cell: (t) => {
          // A linked row is changed where it was entered (BR-VEH-07, BR-JOB-06): a badge stands
          // in place of "Edit" and "Cancel".
          if (t.link) {
            const link = t.link;
            return link.kind === 'vehicle_log' ? (
              <Badge variant="chip" tone="info" onClick={() => handleTabChange('vehicle-log')}>
                Vehicle log
              </Badge>
            ) : (
              <Badge
                variant="chip"
                tone="info"
                onClick={() => navigate(`/b/${slug}/paperwork?job=${link.id}`)}
              >
                Paperwork
              </Badge>
            );
          }
          const isSalary = t.category.system_key === 'salary' && t.staff;
          return (
            <div className="flex items-center justify-end gap-1">
              {!t.voided_at && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => {
                    if (isSalary) {
                      navigate(`/b/${slug}/staff/${t.staff!.id}`);
                    } else {
                      setEditingTxn(t);
                    }
                  }}
                >
                  Edit
                </Button>
              )}
              {!t.voided_at && (
                <Button
                  variant="danger-outline"
                  size="sm"
                  icon={<XCircle className="h-3.5 w-3.5" />}
                  onClick={() => setCancelTarget(t)}
                >
                  Cancel
                </Button>
              )}
            </div>
          );
        },
      },
    ];
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleTabChange only calls the stable setSearchParams
  }, [tab, slug, navigate]);

  const panelContent = (
    <div className="space-y-4 pt-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
        {tab === 'income' ? (
          <StatCard
            label="Other income"
            value={totals.income_paise}
            from={totals.income_paise}
            roundTo={100}
            formatter={(v) => formatINR(v)}
            icon={<IndianRupee className="h-5 w-5" />}
          />
        ) : (
          <StatCard
            label="Expenses"
            value={totals.expense_paise}
            from={totals.expense_paise}
            roundTo={100}
            formatter={(v) => formatINR(v)}
            icon={<Wallet className="h-5 w-5" />}
          />
        )}
        <StatCard
          label="Entries"
          value={totals.count}
          from={totals.count}
          icon={<Hash className="h-5 w-5" />}
        />
      </div>

      <FilterBar
        searchValue={searchParams.get('q') ?? ''}
        onSearchChange={(v) => updateParam('q', v)}
        searchPlaceholder="Search note, category or vehicle…"
        activeCount={activeFilterCount}
        onClearAll={activeFilterCount > 0 || searchParams.get('q') ? clearFilters : undefined}
        filters={filterControls}
      />

      {txnsQuery.isLoading || categoriesQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : txnsQuery.isError ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          message="Could not load entries."
          primaryAction={{ label: 'Try again', onClick: () => void txnsQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={tab === 'petrol' ? <Fuel className="h-6 w-6" /> : <Wallet className="h-6 w-6" />}
          message={MONEY_TAB_EMPTY_LABEL[tab]}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(t) => String(t.id)}
          />
          {txnsQuery.hasNextPage && (
            <LoadMore
              count={rows.length}
              hasMore={Boolean(txnsQuery.hasNextPage)}
              loading={txnsQuery.isFetchingNextPage}
              onLoadMore={() => void txnsQuery.fetchNextPage()}
            />
          )}
        </>
      )}
    </div>
  );

  const tabItems: TabItem[] = [
    { value: 'expenses', label: 'Expenses', content: panelContent },
    { value: 'petrol', label: 'Petrol', content: panelContent },
    { value: 'income', label: 'Other income', content: panelContent },
    {
      value: 'vehicle-log',
      label: 'Vehicle log',
      content: isVehicleLog ? <VehicleLogTab slug={slug} range={range} /> : null,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Expenses and income
        </h1>
        <div className="flex flex-wrap items-end gap-2">
          <DateField
            label="Month"
            variant="month"
            value={month}
            onChange={(v) => updateParam('month', v || defaultMonth)}
            wrapperClassName="w-[170px]"
          />
          <Button
            variant="secondary"
            icon={<Tags className="h-4 w-4" />}
            onClick={() => setCategoriesOpen(true)}
          >
            Categories
          </Button>
          <ExportExcelButton
            slug={slug}
            kind={EXCEL_KIND[pageTab]}
            filters={excelFilters}
            defaultPeriod={{ mode: 'month', month }}
          />
          {/* Only the Vehicle In-charge adds a vehicle log entry (EP-VEH-03). */}
          {!isVehicleLog && (
            <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {MONEY_TAB_ADD_LABEL[tab]}
            </Button>
          )}
        </div>
      </div>

      <Tabs
        aria-label="Money views"
        items={tabItems}
        value={pageTab}
        onValueChange={handleTabChange}
      />

      <TxnFormDialog
        slug={slug}
        open={formOpen && !isVehicleLog}
        tab={tab}
        editing={resolvedEditTxn}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
        onOpenCategories={() => setCategoriesOpen(true)}
      />

      <CategoryDrawer
        slug={slug}
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
      />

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
