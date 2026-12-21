import { formatDate, formatINR, type Payment } from '@pulikkal/shared';
import { Link } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { OTHER_LABEL_BADGE, PAYMENT_KIND_BADGE } from '../../../components/ui/badge-tones';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { PAYMENT_METHOD_LABELS } from '../labels';

export interface PaymentsTableProps {
  slug: string;
  rows: Payment[];
  hideStudentColumn?: boolean;
  onCancel: (payment: Payment) => void;
  onOpenReceipt: (payment: Payment) => void;
}

/**
 * Shared payments table used by SCR-PAYMENTS and the student profile Payments tab.
 * Cancelled rows show muted text, struck-through amount, "Cancelled" badge, and reason.
 */
export function PaymentsTable({
  slug,
  rows,
  hideStudentColumn = false,
  onCancel,
  onOpenReceipt,
}: PaymentsTableProps) {
  const columns: DataTableColumn<Payment>[] = [
    {
      id: 'receipt_no',
      header: 'Receipt no.',
      cardRole: 'subtitle',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] font-semibold text-text">
          {row.receipt_no}
        </span>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      cardRole: 'meta',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] text-text-secondary">
          {formatDate(row.paid_on)}
        </span>
      ),
    },
    ...(!hideStudentColumn
      ? [
          {
            id: 'student',
            header: 'Student',
            cardRole: 'title' as const,
            cell: (row: Payment) => (
              <div className="min-w-0 max-w-[180px]">
                <Link
                  to={`/b/${slug}/students/${row.student.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="flex min-h-[44px] min-w-0 items-center font-semibold text-text hover:text-red hover:underline md:min-h-0"
                >
                  <span className="truncate">{row.student.name}</span>
                </Link>
                <p className="tabular text-[12px] text-text-muted">{row.student.code}</p>
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'kind',
      header: 'Type',
      cardRole: 'badge',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          {row.kind === 'refund' ? (
            <Badge tone={PAYMENT_KIND_BADGE.refund.tone}>{PAYMENT_KIND_BADGE.refund.label}</Badge>
          ) : (
            <Badge tone="neutral">Payment</Badge>
          )}
          {row.opening && (
            <Badge tone={OTHER_LABEL_BADGE.opening.tone}>{OTHER_LABEL_BADGE.opening.label}</Badge>
          )}
        </div>
      ),
    },
    {
      id: 'amount',
      header: 'Amount',
      align: 'right',
      cardRole: 'value',
      cell: (row) => {
        const isCancelled = row.voided_at !== null;
        const formatted = formatINR(row.amount_paise);
        return (
          <span
            className={`tabular whitespace-nowrap text-[14px] font-bold ${
              isCancelled
                ? 'text-text-muted line-through'
                : row.kind === 'refund'
                  ? 'text-warning-text'
                  : 'text-text'
            }`}
          >
            {row.kind === 'refund' ? `−${formatted}` : formatted}
          </span>
        );
      },
    },
    {
      id: 'method',
      header: 'Method',
      cardRole: 'meta',
      cell: (row) => (
        <div className="text-[13px] text-text-secondary">
          <span className="font-medium text-text">{PAYMENT_METHOD_LABELS[row.method]}</span>
          {row.reference && (
            <span className="block truncate text-[12px] text-text-muted">{row.reference}</span>
          )}
        </div>
      ),
    },
    {
      id: 'recorded_by',
      header: 'Recorded by',
      cardRole: 'meta',
      cell: (row) => (
        <div className="text-[12px] text-text-secondary">
          <span className="font-medium text-text">{row.created_by_name}</span>
          <span className="tabular block text-text-muted">
            {formatDate(row.created_at.slice(0, 10))}
          </span>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cardRole: 'badge',
      cell: (row) =>
        row.voided_at ? (
          <div className="flex flex-col items-start gap-1">
            <Badge tone={PAYMENT_KIND_BADGE.cancelled.tone}>
              {PAYMENT_KIND_BADGE.cancelled.label}
            </Badge>
            {row.void_reason && (
              <span className="max-w-[160px] break-words text-[11px] text-text-muted">
                {row.void_reason}
              </span>
            )}
          </div>
        ) : (
          <Badge tone="success">Active</Badge>
        ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowId={(r) => String(r.id)}
      getRowClassName={(r) => (r.voided_at ? 'opacity-70' : undefined)}
      rowActions={(r) => [
        {
          id: 'receipt',
          label: 'Receipt',
          variant: 'ghost',
          onClick: () => onOpenReceipt(r),
        },
        ...(r.voided_at === null
          ? [
              {
                id: 'cancel',
                label: 'Cancel',
                variant: 'danger-outline' as const,
                onClick: () => onCancel(r),
              },
            ]
          : []),
      ]}
      aria-label="Payments list"
    />
  );
}
