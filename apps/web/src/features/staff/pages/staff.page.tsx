import {
  formatINR,
  formatPhoneDisplay,
  monthOf,
  todayIST,
  type SalaryOverviewItem,
} from '@pulikkal/shared';
import { Banknote, CheckCircle2, Clock, Gift, Plus, Users, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ExportExcelButton } from '../../../components/export/ExportExcelButton';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { useSalaryOverview, useStaffList } from '../api';
import { PaySalaryDialog } from '../components/pay-salary.dialog';
import { StaffDialog } from '../components/staff.dialog';

interface MergedRow extends SalaryOverviewItem {
  students_assigned: number;
}

/**
 * SCR-STAFF (docs/09 §5, P6-T10 part 1): Staff list and monthly salary summary.
 */
export function StaffPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultMonth = useMemo(() => monthOf(todayIST()), []);
  const month = searchParams.get('month') ?? defaultMonth;
  const activeParam = searchParams.get('active') ?? '1';

  const [staffDialogOpen, setStaffDialogOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<MergedRow | null>(null);

  const staffQuery = useStaffList(slug, {
    ...(activeParam === 'all' ? {} : { active: activeParam === '0' ? '0' : '1' }),
  });
  const salaryQuery = useSalaryOverview(slug, month);

  const rows = useMemo<MergedRow[]>(() => {
    const assignedMap = new Map(
      (staffQuery.data?.items ?? []).map((s) => [s.id, s.students_assigned]),
    );
    return (salaryQuery.data?.items ?? []).map((item) => ({
      ...item,
      students_assigned: assignedMap.get(item.staff.id) ?? 0,
    }));
  }, [staffQuery.data, salaryQuery.data]);

  const totals = salaryQuery.data?.totals ?? {
    payable_paise: 0,
    paid_paise: 0,
    pending_paise: 0,
    bonus_paise: 0,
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

  const columns: DataTableColumn<MergedRow>[] = [
    {
      id: 'name',
      header: 'Staff',
      cardRole: 'title',
      cell: (r) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-text">{r.staff.name}</span>
            {r.staff.is_instructor && <Badge tone="info">Instructor</Badge>}
            {!r.staff.active && <Badge tone="neutral">Inactive</Badge>}
          </div>
          <p className="text-[12px] text-text-muted">{r.staff.designation}</p>
        </div>
      ),
    },
    {
      id: 'phone',
      header: 'Phone',
      cardRole: 'meta',
      cell: (r) => <span className="tabular">{formatPhoneDisplay(r.staff.phone)}</span>,
    },
    {
      id: 'monthly',
      header: 'Monthly salary',
      cardRole: 'hidden',
      align: 'right',
      cell: (r) => <span className="tabular">{formatINR(r.staff.monthly_salary_paise)}</span>,
    },
    {
      id: 'payable',
      header: 'Payable',
      cardRole: 'meta',
      align: 'right',
      cell: (r) => <span className="tabular">{formatINR(r.payable_paise)}</span>,
    },
    {
      id: 'paid',
      header: 'Paid',
      cardRole: 'meta',
      align: 'right',
      cell: (r) => <span className="tabular">{formatINR(r.paid_paise)}</span>,
    },
    {
      id: 'pending',
      header: 'Pending',
      cardRole: 'value',
      align: 'right',
      cell: (r) => (
        <span
          className={
            r.pending_paise > 0
              ? 'font-semibold tabular text-danger-text'
              : 'font-semibold tabular text-text'
          }
        >
          {formatINR(r.pending_paise)}
        </span>
      ),
    },
    {
      id: 'students',
      header: 'Students',
      cardRole: 'hidden',
      align: 'right',
      cell: (r) => (
        <span className="tabular">{r.staff.is_instructor ? r.students_assigned : '—'}</span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cardRole: 'actions',
      align: 'right',
      cell: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => setPayTarget(r)}>
            Pay
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/b/${slug}/staff/${r.staff.id}`)}
          >
            Open
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Staff and salary
        </h1>
        <div className="flex flex-wrap items-end gap-2">
          <DateField
            label="Month"
            variant="month"
            value={month}
            onChange={(v) => updateParam('month', v || defaultMonth)}
            wrapperClassName="w-[170px]"
          />
          <Select
            label="Status"
            value={activeParam}
            onChange={(v) => updateParam('active', v === '1' ? '' : v)}
            options={[
              { value: '1', label: 'Active' },
              { value: '0', label: 'Inactive' },
              { value: 'all', label: 'All' },
            ]}
            wrapperClassName="w-[130px]"
          />
          <ExportExcelButton slug={slug} kind="salary" defaultPeriod={{ mode: 'month', month }} />
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setStaffDialogOpen(true)}
          >
            Add staff
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Payable"
          value={totals.payable_paise}
          from={totals.payable_paise}
          roundTo={100}
          formatter={(v) => formatINR(v)}
          icon={<Wallet className="h-5 w-5" />}
        />
        <StatCard
          label="Paid"
          value={totals.paid_paise}
          from={totals.paid_paise}
          roundTo={100}
          formatter={(v) => formatINR(v)}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Pending"
          value={totals.pending_paise}
          from={totals.pending_paise}
          roundTo={100}
          formatter={(v) => formatINR(v)}
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          label="Bonus"
          value={totals.bonus_paise}
          from={totals.bonus_paise}
          roundTo={100}
          formatter={(v) => formatINR(v)}
          icon={<Gift className="h-5 w-5" />}
        />
      </div>

      {salaryQuery.isLoading || staffQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : salaryQuery.isError ? (
        <EmptyState
          icon={<Banknote className="h-6 w-6" />}
          message="Could not load staff."
          primaryAction={{ label: 'Try again', onClick: () => void salaryQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          message="No staff yet. Add instructors and office staff here."
          primaryAction={{ label: 'Add staff', onClick: () => setStaffDialogOpen(true) }}
        />
      ) : (
        <DataTable columns={columns} rows={rows} getRowId={(r) => String(r.staff.id)} />
      )}

      <StaffDialog
        slug={slug}
        open={staffDialogOpen}
        onOpenChange={setStaffDialogOpen}
      />

      <PaySalaryDialog
        slug={slug}
        open={Boolean(payTarget)}
        staff={payTarget?.staff ?? null}
        month={month}
        payablePaise={payTarget?.payable_paise ?? 0}
        paidPaise={payTarget?.paid_paise ?? 0}
        pendingPaise={payTarget?.pending_paise ?? 0}
        onOpenChange={(open) => {
          if (!open) setPayTarget(null);
        }}
      />
    </div>
  );
}
