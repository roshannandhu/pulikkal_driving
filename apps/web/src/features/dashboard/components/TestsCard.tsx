import { TEST_DAY_BUCKETS, testDayBucket, testDayBucketLabel, todayIST } from '@pulikkal/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { formatDayMonth } from '../../students/labels';

export interface TestsCardProps<T> {
  title: string;
  /** The students of one list, already in order (by date, then by name). */
  students: readonly T[];
  dateOf: (student: T) => string | null;
  /** The text of an empty list. Without it an empty card is not drawn (SCR-DASH-INSTRUCTOR). */
  emptyText?: string;
  /** Where a row leads; without it the name is plain text. */
  hrefOf?: (student: T) => string;
  /** What stands at the right of a row: the balance and "Remind" of a Driving row with a balance. */
  aside?: (student: T) => ReactNode;
  className?: string;
}

/**
 * One of the two test lists, "Learner's tests" or "Driving tests" (docs/09 SCR-DASH and
 * SCR-DASH-INSTRUCTOR, BR-DSH-08, D-107): the students under "Today", "Tomorrow" and "Next 7 days",
 * each heading with its count. The day comes from `testDayBucket` of `packages/shared`.
 */
export function TestsCard<T extends { id: number; name: string; code: string }>({
  title,
  students,
  dateOf,
  emptyText,
  hrefOf,
  aside,
  className,
}: TestsCardProps<T>) {
  const today = todayIST();
  const groups = TEST_DAY_BUCKETS.map((bucket) => ({
    bucket,
    rows: students.filter((s) => testDayBucket(dateOf(s), today) === bucket),
  })).filter((g) => g.rows.length > 0);

  if (groups.length === 0 && emptyText === undefined) return null;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle as="h2">{title}</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        {groups.length === 0 && <p className="text-[14px] text-text-muted">{emptyText}</p>}
        {groups.map(({ bucket, rows }) => (
          <section key={bucket} aria-label={`${title}: ${testDayBucketLabel(bucket)}`}>
            <h3 className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
              {testDayBucketLabel(bucket)}
              <span className="tabular">{rows.length}</span>
            </h3>
            <ul className="mt-1 divide-y divide-border">
              {rows.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    {hrefOf ? (
                      <Link
                        to={hrefOf(s)}
                        className="flex min-h-[44px] min-w-0 items-center text-[14px] font-semibold text-text hover:text-red hover:underline md:min-h-0"
                      >
                        <span className="truncate">{s.name}</span>
                      </Link>
                    ) : (
                      <p className="truncate text-[14px] font-semibold text-text">{s.name}</p>
                    )}
                    <p className="tabular text-[12px] text-text-muted">
                      {s.code}
                      {bucket === 'next_7_days' && ` · ${formatDayMonth(dateOf(s) ?? '')}`}
                    </p>
                  </div>
                  {aside?.(s)}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </CardBody>
    </Card>
  );
}
