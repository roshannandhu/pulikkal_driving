import {
  formatINR,
  type EpVeh02Query,
  type VehicleLog,
  type VehicleLogTotals,
} from '@pulikkal/shared';
import { Fuel, Gauge, IndianRupee, Route, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Checkbox } from '../../../components/ui/Checkbox';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LoadMore } from '../../../components/ui/LoadMore';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { ExportExcelButton } from '../../../components/export/ExportExcelButton';
import { useSettings } from '../../settings/api';
import { useVehicleLog } from '../../vehicle-log/api';
import { VehicleLogTable } from '../../vehicle-log/components/VehicleLogTable';
import { formatKm } from '../../vehicle-log/labels';
import { formatLitres } from '../labels';
import { CancelVehicleLogDialog } from './cancel-vehicle-log.dialog';

const NO_TOTALS: VehicleLogTotals = {
  entries: 0,
  km: 0,
  fuel_paise: 0,
  litres_milli: 0,
  other_paise: 0,
  total_paise: 0,
  cost_per_km_paise: null,
};

const costPerKm = (paise: number | null) => (paise === null ? '—' : formatINR(paise));

type TotalsRow = VehicleLogTotals & { id: string; name: string; sub?: string };

/** The small tables "By vehicle" and "Driver expense" (BR-VEH-08). */
function totalsColumns(nameHeader: string, withCostPerKm: boolean): DataTableColumn<TotalsRow>[] {
  return [
    {
      id: 'name',
      header: nameHeader,
      cardRole: 'title',
      cell: (r) => (
        <div>
          <span className="font-semibold text-text">{r.name}</span>
          {r.sub && <p className="text-[12px] text-text-muted tabular">{r.sub}</p>}
        </div>
      ),
    },
    {
      id: 'entries',
      header: 'Entries',
      cardRole: 'meta',
      align: 'right',
      cell: (r) => <span className="tabular">{r.entries}</span>,
    },
    {
      id: 'km',
      header: 'Km',
      cardRole: 'meta',
      align: 'right',
      cell: (r) => <span className="whitespace-nowrap tabular">{formatKm(r.km)}</span>,
    },
    {
      id: 'fuel',
      header: 'Fuel',
      cardRole: 'meta',
      align: 'right',
      cell: (r) => <span className="tabular">{formatINR(r.fuel_paise)}</span>,
    },
    {
      id: 'other',
      header: 'Other',
      cardRole: 'meta',
      align: 'right',
      cell: (r) => <span className="tabular">{formatINR(r.other_paise)}</span>,
    },
    {
      id: 'total',
      header: 'Total',
      cardRole: 'value',
      align: 'right',
      cell: (r) => <span className="font-semibold tabular">{formatINR(r.total_paise)}</span>,
    },
    ...(withCostPerKm
      ? ([
          {
            id: 'cost_per_km',
            header: 'Cost per km',
            cardRole: 'meta',
            align: 'right',
            cell: (r) => <span className="tabular">{costPerKm(r.cost_per_km_paise)}</span>,
          },
        ] as DataTableColumn<TotalsRow>[])
      : []),
  ];
}

/**
 * The Vehicle log tab of SCR-MONEY (docs/09, D-110): what the Vehicle In-charge entered in the month,
 * with totals, by vehicle and by driver, and "Cancel" with a reason (EP-VEH-02, EP-VEH-04).
 */
export function VehicleLogTab({ slug, range }: { slug: string; range: { from: string; to: string } }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [cancelTarget, setCancelTarget] = useState<VehicleLog | null>(null);
  const settingsQuery = useSettings(slug);

  const vehicleNo = searchParams.get('vehicle_no') ?? '';
  const driverId = searchParams.get('driver_staff_id') ?? '';
  const showCancelled = searchParams.get('voided') === 'all';

  const filters = useMemo<Omit<EpVeh02Query, 'cursor'>>(
    () => ({
      from: range.from,
      to: range.to,
      voided: showCancelled ? 'all' : 'no',
      ...(vehicleNo ? { vehicle_no: vehicleNo } : {}),
      ...(/^[1-9]\d*$/.test(driverId) ? { driver_staff_id: driverId } : {}),
    }),
    [range, showCancelled, vehicleNo, driverId],
  );
  const logQuery = useVehicleLog(slug, filters);
  const first = logQuery.data?.pages[0];
  const rows = useMemo(() => (logQuery.data?.pages ?? []).flatMap((p) => p.items), [logQuery.data]);
  const totals = first?.totals ?? NO_TOTALS;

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

  const byVehicle: TotalsRow[] = (first?.by_vehicle ?? []).map((v) => ({
    ...v,
    id: v.vehicle.vehicle_no,
    name: v.vehicle.label,
    sub: v.vehicle.vehicle_no,
  }));
  const byDriver: TotalsRow[] = (first?.by_driver ?? []).map((d) => ({
    ...d,
    id: String(d.driver.id),
    name: d.driver.name,
  }));

  return (
    <div className="space-y-4 pt-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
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
          formatter={(v) => `${formatINR(v)} · ${formatLitres(totals.litres_milli)}`}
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
        <StatCard
          label="Cost per km"
          value={totals.cost_per_km_paise ?? 0}
          from={totals.cost_per_km_paise ?? 0}
          formatter={(v) => (totals.cost_per_km_paise === null ? '—' : formatINR(v))}
          icon={<Route className="h-5 w-5" />}
        />
      </div>

      {/* CMP-FilterBar always carries a search field, and this tab has none (reported to design-system-builder). */}
      <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
        <Select
          label="Vehicle"
          value={vehicleNo}
          onChange={(v) => updateParam('vehicle_no', v)}
          options={[
            { value: '', label: 'All vehicles' },
            ...(settingsQuery.data?.vehicles ?? []).map((v) => ({
              value: v.vehicle_no,
              label: `${v.label} · ${v.vehicle_no}`,
            })),
          ]}
          wrapperClassName="md:w-[230px]"
        />
        <Select
          label="Driver"
          value={driverId}
          onChange={(v) => updateParam('driver_staff_id', v)}
          options={[
            { value: '', label: 'All drivers' },
            ...byDriver.map((d) => ({ value: d.id, label: d.name })),
          ]}
          wrapperClassName="md:w-[190px]"
        />
        <div className="pb-1.5">
          <Checkbox
            label="Show cancelled"
            checked={showCancelled}
            onCheckedChange={(checked) => updateParam('voided', checked ? 'all' : '')}
          />
        </div>
      </div>

      {logQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : logQuery.isError ? (
        <EmptyState
          icon={<Fuel className="h-6 w-6" />}
          message="Could not load the vehicle log."
          primaryAction={{ label: 'Try again', onClick: () => void logQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Fuel className="h-6 w-6" />} message="No vehicle log entries this month." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle as="h2">By vehicle</CardTitle>
              </CardHeader>
              <CardBody>
                {/* A summary table with no control in it: the report-table variant keeps its
                    columns and lets the keyboard reach its frame when it is narrow (docs/07). */}
                <DataTable
                  variant="scroll"
                  aria-label="By vehicle"
                  columns={totalsColumns('Vehicle', true)}
                  rows={byVehicle}
                  getRowId={(r) => r.id}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader
                action={
                  <ExportExcelButton
                    slug={slug}
                    kind="driver-expense"
                    filters={{
                      ...(vehicleNo ? { vehicle_no: vehicleNo } : {}),
                      ...(/^[1-9]\d*$/.test(driverId) ? { staff_id: driverId } : {}),
                    }}
                    defaultPeriod={{ mode: 'month', month: range.from.slice(0, 7) }}
                  />
                }
              >
                <CardTitle as="h2">Driver expense</CardTitle>
              </CardHeader>
              <CardBody>
                <DataTable
                  variant="scroll"
                  aria-label="Driver expense"
                  columns={totalsColumns('Driver', false)}
                  rows={byDriver}
                  getRowId={(r) => r.id}
                />
              </CardBody>
            </Card>
          </div>

          <VehicleLogTable aria-label="Vehicle log entries" rows={rows} onCancel={setCancelTarget} />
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

      <CancelVehicleLogDialog
        slug={slug}
        log={cancelTarget}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      />
    </div>
  );
}
