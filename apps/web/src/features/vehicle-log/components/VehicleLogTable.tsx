import { formatDate, formatINR, sumPaise, type VehicleLog } from '@pulikkal/shared';
import { XCircle } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { formatLitres } from '../../money/labels';
import { FUEL_LABELS, formatKm } from '../labels';

export interface VehicleLogTableProps {
  rows: VehicleLog[];
  'aria-label': string;
  /**
   * The office's table on SCR-MONEY: adds Driver, the fuel badge, Note and "Cancel".
   * Without it the table is the in-charge's own list, which has no row action (docs/09 SCR-VEHICLE-LOG).
   */
  onCancel?: (log: VehicleLog) => void;
}

/**
 * The entries of the vehicle log (docs/09 SCR-VEHICLE-LOG "My entries", SCR-MONEY "Vehicle log").
 * A cancelled entry is muted, with a "Cancelled" badge and the office's reason. It is muted with the
 * muted text colour and a struck-through total, not with an opacity over the row, which would take
 * the badge and the reason below the contrast the text needs (T-UI-16).
 */
export function VehicleLogTable({ rows, 'aria-label': ariaLabel, onCancel }: VehicleLogTableProps) {
  const office = Boolean(onCancel);
  const isPhone = useIsPhone();

  const columns: DataTableColumn<VehicleLog>[] = [
    {
      id: 'date',
      header: 'Date',
      cardRole: 'meta',
      cell: (l) => <span className="whitespace-nowrap">{formatDate(l.log_date)}</span>,
    },
    {
      id: 'vehicle',
      header: 'Vehicle',
      cardRole: 'title',
      cell: (l) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={l.voided_at ? 'font-semibold text-text-muted' : 'font-semibold text-text'}>
              {l.vehicle.label}
            </span>
            {l.voided_at && <Badge tone="danger">Cancelled</Badge>}
          </div>
          <p className="text-[12px] text-text-muted tabular">{l.vehicle.vehicle_no}</p>
          {l.void_reason && (
            <p className="text-[12px] text-danger-text">{`Cancelled: ${l.void_reason}`}</p>
          )}
        </div>
      ),
    },
    ...(office
      ? ([
          {
            id: 'driver',
            header: 'Driver',
            cardRole: 'subtitle',
            cell: (l) => <span>{l.driver.name}</span>,
          },
        ] as DataTableColumn<VehicleLog>[])
      : []),
    {
      id: 'start_km',
      header: 'Start km',
      cardRole: 'hidden',
      align: 'right',
      // The office's table is wider (Driver, Note, Cancel): the readings give way so "Cancel" stays in view.
      hideBelow: office ? 'xl' : undefined,
      cell: (l) => <span className="tabular">{l.start_km.toLocaleString('en-IN')}</span>,
    },
    {
      id: 'end_km',
      header: 'End km',
      cardRole: 'hidden',
      align: 'right',
      hideBelow: office ? 'xl' : undefined,
      cell: (l) => <span className="tabular">{l.end_km.toLocaleString('en-IN')}</span>,
    },
    {
      id: 'km',
      header: 'Km',
      cardRole: 'meta',
      align: 'right',
      cell: (l) => <span className="whitespace-nowrap tabular">{formatKm(l.km)}</span>,
    },
    {
      id: 'fuel',
      header: 'Fuel',
      cardRole: 'meta',
      align: 'right',
      cell: (l) =>
        l.fuel_entry ? (
          <span className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap tabular">
            {`${formatINR(l.fuel_entry.amount_paise)} · ${formatLitres(l.fuel_entry.litres_milli)}`}
            {office && <Badge tone="neutral">{FUEL_LABELS[l.fuel]}</Badge>}
          </span>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
    {
      id: 'other',
      header: 'Other expenses',
      cardRole: 'meta',
      align: 'right',
      cell: (l) =>
        l.other_expenses.length > 0 ? (
          <span
            className="tabular"
            title={l.other_expenses.map((e) => `${e.note}: ${formatINR(e.amount_paise)}`).join('\n')}
          >
            {formatINR(sumPaise(l.other_expenses.map((e) => e.amount_paise)))}
            {office && (
              <span className="block text-[12px] text-text-muted">
                {l.other_expenses.map((e) => e.note).join(', ')}
              </span>
            )}
          </span>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
    {
      id: 'total',
      header: 'Total',
      cardRole: 'value',
      align: 'right',
      cell: (l) => (
        <span
          className={
            l.voided_at
              ? 'font-semibold tabular text-text-muted line-through'
              : 'font-semibold tabular text-text'
          }
        >
          {formatINR(l.total_paise)}
        </span>
      ),
    },
    ...(office
      ? ([
          {
            id: 'note',
            header: 'Note',
            cardRole: 'hidden',
            hideBelow: '2xl',
            cell: (l) => <span className="text-text-muted">{l.note ?? '—'}</span>,
          },
          {
            id: 'actions',
            header: 'Actions',
            cardRole: 'actions',
            align: 'right',
            cell: (l) =>
              l.voided_at ? null : (
                <Button
                  variant="danger-outline"
                  size="sm"
                  icon={<XCircle className="h-3.5 w-3.5" />}
                  onClick={() => onCancel?.(l)}
                >
                  Cancel
                </Button>
              ),
          },
        ] as DataTableColumn<VehicleLog>[])
      : []),
  ];

  return (
    <DataTable
      aria-label={ariaLabel}
      // The in-charge's list sits in 7 of 12 columns (docs/09) and has no control in it, so from
      // 768 px its eight columns scroll inside a frame that the keyboard can reach (T-UI-16). Phones
      // get cards. The office's table holds "Cancel" buttons, which make its frame reachable.
      variant={!office && !isPhone ? 'scroll' : 'default'}
      columns={columns}
      rows={rows}
      getRowId={(l) => String(l.id)}
    />
  );
}
