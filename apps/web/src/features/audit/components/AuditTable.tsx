import { formatDate, type AuditEntry } from '@pulikkal/shared';
import { ChevronDown, ChevronRight, History } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LoadMore } from '../../../components/ui/LoadMore';
import { Skeleton } from '../../../components/ui/Skeleton';

function formatWhen(iso: string): string {
  const datePart = formatDate(iso);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return datePart;
  const timePart = d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

function formatValue(val: unknown): string {
  if (val === undefined) return '—';
  if (val === null) return 'null';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return JSON.stringify(val);
}

function DiffPanel({ entry }: { entry: AuditEntry }) {
  const keys = Array.from(
    new Set([
      ...Object.keys(entry.before ?? {}),
      ...Object.keys(entry.after ?? {}),
    ]),
  );

  if (keys.length === 0) {
    return (
      <p className="mt-2 rounded-sm border border-border bg-subtle px-3 py-2 text-[12px] text-text-muted">
        No field changes recorded.
      </p>
    );
  }

  return (
    <div className="mt-2 overflow-x-auto rounded-sm border border-border bg-subtle p-2.5">
      <table className="w-full min-w-[280px] border-collapse text-left text-[12px]">
        <thead>
          <tr className="border-b border-border text-text-muted">
            <th className="py-1 pr-3 font-semibold">Field</th>
            <th className="py-1 pr-3 font-semibold">Old value</th>
            <th className="py-1 font-semibold">New value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {keys.map((key) => (
            <tr key={key}>
              <td className="py-1.5 pr-3 font-mono font-semibold text-text">{key}</td>
              <td className="py-1.5 pr-3 break-words font-mono text-text-secondary">
                {formatValue(entry.before?.[key])}
              </td>
              <td className="py-1.5 break-words font-mono text-text">
                {formatValue(entry.after?.[key])}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface AuditTableProps {
  items: AuditEntry[];
  branchSlug?: string;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

/**
 * Shared activity log table for SCR-ADMIN-AUDIT and SCR-AUDIT (docs/09 §5, docs/12 §6).
 * Rows expand to show old and new values inside an overflow-x-auto diff box.
 */
export function AuditTable({
  items,
  branchSlug,
  isLoading,
  isError,
  onRetry,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: AuditTableProps) {
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  function toggleRow(id: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (isLoading) {
    return <Skeleton shape="table" />;
  }

  if (isError) {
    return (
      <EmptyState
        icon={<History className="h-6 w-6" />}
        message="Could not load the activity log."
        primaryAction={{ label: 'Try again', onClick: onRetry }}
      />
    );
  }

  const columns: DataTableColumn<AuditEntry>[] = [
    {
      id: 'at',
      header: 'When',
      cardRole: 'subtitle',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] text-text-secondary">
          {formatWhen(row.at)}
        </span>
      ),
    },
    {
      id: 'actor',
      header: 'Who',
      cardRole: 'meta',
      cell: (row) => (
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-text">{row.actor_name}</p>
          <p className="text-[11px] capitalize text-text-muted">{row.actor_role.replaceAll('_', ' ')}</p>
        </div>
      ),
    },
    {
      id: 'action',
      header: 'Action',
      cardRole: 'badge',
      cell: (row) => <Badge tone="neutral">{row.action}</Badge>,
    },
    ...(branchSlug
      ? [
          {
            id: 'student',
            header: 'Student',
            cardRole: 'meta' as const,
            cell: (row: AuditEntry) =>
              row.student ? (
                <Link
                  to={`/b/${branchSlug}/students/${row.student.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex min-h-[44px] items-center font-medium text-red hover:underline md:min-h-0"
                >
                  {row.student.name}
                </Link>
              ) : (
                <span className="text-text-muted">—</span>
              ),
          },
        ]
      : []),
    {
      id: 'summary',
      header: 'Summary',
      cardRole: 'title',
      cell: (row) => {
        const isOpen = expandedIds.has(row.id);
        return (
          <div className="min-w-0">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggleRow(row.id)}
              className="flex min-h-[44px] w-full items-start gap-1.5 text-left text-[13px] text-text hover:text-red md:min-h-0"
            >
              {isOpen ? (
                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
              ) : (
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
              )}
              <span className="min-w-0 break-words">{row.summary}</span>
            </button>
            {isOpen && <DiffPanel entry={row} />}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <DataTable
        aria-label="Activity log"
        columns={columns}
        rows={items}
        getRowId={(r) => String(r.id)}
        emptyState={
          <EmptyState
            icon={<History className="h-6 w-6" />}
            message="Nothing recorded in this period."
          />
        }
      />
      {items.length > 0 && (
        <LoadMore
          count={items.length}
          hasMore={hasNextPage}
          loading={isFetchingNextPage}
          onLoadMore={onLoadMore}
        />
      )}
    </div>
  );
}
