import { addDays, todayIST, type EpAud01Query } from '@pulikkal/shared';
import { useParams, useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { DateField } from '../../../components/ui/DateField';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { BRANCH_AUDIT_ACTION_OPTIONS, useBranchAudit } from '../api';
import { AuditTable } from '../components/AuditTable';

/**
 * SCR-AUDIT (/b/:slug/audit, docs/09 §5, P6-T12).
 * Super Admin only; reads EP-AUD-01 with default range = last 7 days.
 */
export function AuditPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const defaultTo = todayIST();
  const defaultFrom = addDays(defaultTo, -6);

  const from = searchParams.get('from') ?? defaultFrom;
  const to = searchParams.get('to') ?? defaultTo;
  const action = searchParams.get('action') ?? '';
  const q = searchParams.get('q') ?? '';

  const isDateRangeInvalid = Boolean(from) && Boolean(to) && to < from;

  const filters: Omit<EpAud01Query, 'cursor'> = {
    from,
    to,
    ...(action ? { action } : {}),
    ...(q.trim() ? { q: q.trim() } : {}),
  };

  const auditQuery = useBranchAudit(slug, filters, !isDateRangeInvalid);
  const items = auditQuery.data?.pages.flatMap((p) => p.items) ?? [];
  const hasFilters = Boolean(action || q.trim() || from !== defaultFrom || to !== defaultTo);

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

  function clearFilters() {
    setSearchParams({}, { replace: true });
  }

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Activity log
        </h1>
        <p className="mt-0.5 text-[14px] text-text-secondary">
          Full record of who changed what in this branch.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
          <DateField
            label="From"
            value={from}
            onChange={(val) => updateParam('from', val)}
            wrapperClassName="w-full md:w-[170px]"
          />
          <DateField
            label="To"
            value={to}
            onChange={(val) => updateParam('to', val)}
            error={
              isDateRangeInvalid ? 'The end date must be on or after the start date.' : undefined
            }
            wrapperClassName="w-full md:w-[170px]"
          />
          <Select
            label="Action"
            value={action}
            options={BRANCH_AUDIT_ACTION_OPTIONS}
            onChange={(val) => updateParam('action', val)}
            wrapperClassName="w-full md:w-[220px]"
          />
          <Input
            label="Search"
            value={q}
            onChange={(e) => updateParam('q', e.target.value)}
            placeholder="Summary, person, or student…"
            wrapperClassName="w-full md:w-[220px]"
          />
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      </Card>

      {!isDateRangeInvalid && (
        <AuditTable
          items={items}
          branchSlug={slug}
          isLoading={auditQuery.isLoading}
          isError={auditQuery.isError}
          onRetry={() => void auditQuery.refetch()}
          hasNextPage={Boolean(auditQuery.hasNextPage)}
          isFetchingNextPage={auditQuery.isFetchingNextPage}
          onLoadMore={() => void auditQuery.fetchNextPage()}
        />
      )}
    </div>
  );
}
