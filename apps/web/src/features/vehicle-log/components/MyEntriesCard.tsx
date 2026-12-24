import { formatINR, monthOf, todayIST, type VehicleLogTotals } from '@pulikkal/shared';
import { Fuel, Gauge, IndianRupee, Wrench } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LoadMore } from '../../../components/ui/LoadMore';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { monthBounds } from '../../money/labels';
import { useVehicleLog } from '../api';
import { formatKm } from '../labels';
import { VehicleLogTable } from './VehicleLogTable';

const NO_TOTALS: VehicleLogTotals = {
  entries: 0,
  km: 0,
  fuel_paise: 0,
  litres_milli: 0,
  other_paise: 0,
  total_paise: 0,
  cost_per_km_paise: null,
};

/**
 * "My entries" of SCR-VEHICLE-LOG (docs/09): the in-charge's own entries of a month, with their
 * totals. The server returns only this user's entries (BR-VEH-08). There is no row action.
 */
export function MyEntriesCard({ slug }: { slug: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultMonth = useMemo(() => monthOf(todayIST()), []);
  const month = searchParams.get('month') ?? defaultMonth;
  const range = useMemo(() => monthBounds(month), [month]);
  // Cancelled entries are listed too, muted: the in-charge reads the office's reason.
  const logQuery = useVehicleLog(slug, { from: range.from, to: range.to, voided: 'all' });

  const rows = useMemo(() => (logQuery.data?.pages ?? []).flatMap((p) => p.items), [logQuery.data]);
  const totals = logQuery.data?.pages[0]?.totals ?? NO_TOTALS;

  function setMonth(value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value && value !== defaultMonth) next.set('month', value);
        else next.delete('month');
        return next;
      },
      { replace: true },
    );
  }

  return (
    <Card>
      <CardHeader
        action={
          <DateField
            label="Month"
            variant="month"
            value={month}
            onChange={setMonth}
            wrapperClassName="w-[170px]"
          />
        }
      >
        <CardTitle as="h2">My entries</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StatCard
            label="Km run"
            value={totals.km}
            from={totals.km}
            formatter={formatKm}
            icon={<Gauge className="h-5 w-5" />}
          />
          <StatCard
            label="Fuel"
            value={totals.fuel_paise}
            from={totals.fuel_paise}
            formatter={(v) => formatINR(v)}
            icon={<Fuel className="h-5 w-5" />}
          />
          <StatCard
            label="Other expenses"
            value={totals.other_paise}
            from={totals.other_paise}
            formatter={(v) => formatINR(v)}
            icon={<Wrench className="h-5 w-5" />}
          />
          <StatCard
            label="Total"
            value={totals.total_paise}
            from={totals.total_paise}
            formatter={(v) => formatINR(v)}
            icon={<IndianRupee className="h-5 w-5" />}
          />
        </div>

        {logQuery.isLoading ? (
          <Skeleton shape="table" />
        ) : logQuery.isError ? (
          <EmptyState
            icon={<Fuel className="h-6 w-6" />}
            message="Could not load your entries."
            primaryAction={{ label: 'Try again', onClick: () => void logQuery.refetch() }}
          />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Fuel className="h-6 w-6" />} message="No entries this month." />
        ) : (
          <>
            <VehicleLogTable aria-label="My entries" rows={rows} />
            {logQuery.hasNextPage && (
              <LoadMore
                count={rows.length}
                hasMore
                loading={logQuery.isFetchingNextPage}
                onLoadMore={() => void logQuery.fetchNextPage()}
              />
            )}
          </>
        )}

        <p className="text-[13px] text-text-muted">
          To correct an entry, ask the office to cancel it. Then enter it again.
        </p>
      </CardBody>
    </Card>
  );
}
