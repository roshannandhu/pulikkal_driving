import { ApiError, formatDate, formatINR, monthOf, percentChange, todayIST } from '@pulikkal/shared';
import { CalendarCheck, IndianRupee, MessageSquare, Plus, Users } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useDashboardAnimationKey } from '../../../components/motion/DashboardMotion';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LPlate } from '../../../components/ui/LPlate';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { Timeline, type TimelineItem } from '../../../components/ui/Timeline';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { createIdempotencyKey } from '../../../lib/idempotency';
import { useMe } from '../../auth/api';
import { useRemindStudent } from '../../payments/api';
import { formatReminderToast } from '../../whatsapp/labels';
import { useDashboard } from '../api';

/**
 * SCR-DASH v1 (docs/09 §5, P3-T15):
 * Fee income with delta vs last month, tests in next 7 days with fees due,
 * recent activity, active students, and classes this month.
 * Other income, Expenses, Net, Gauge, 6-month chart, Expenses by category, Salary pending,
 * Add expense, and Alerts bell arrive in Stage F12. Remind buttons arrive in Stage F11.
 */
export function DashPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const meQuery = useMe();
  const isOffline = useIsOffline();
  const remindMutation = useRemindStudent(slug);

  async function handleRemind(studentId: number, studentName: string) {
    try {
      const res = await remindMutation.mutateAsync({
        studentId,
        idempotencyKey: createIdempotencyKey(),
      });
      const msg = formatReminderToast(studentName, res.message);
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

  const currentMonth = monthOf(todayIST());
  const selectedMonth = searchParams.get('month') ?? currentMonth;
  const dashQuery = useDashboard(slug, selectedMonth);

  const { shouldAnimate } = useDashboardAnimationKey(selectedMonth, Boolean(dashQuery.data));

  const branchName =
    meQuery.data?.branches.find((b) => b.slug === slug)?.name ?? slug;

  const data = dashQuery.data;
  const delta = data
    ? percentChange(data.month.fee_income_paise, data.month.previous.fee_income_paise)
    : null;
  const deltaText =
    delta === null
      ? undefined
      : delta.direction === 'flat'
        ? 'Same as last month'
        : delta.direction === 'up'
          ? `${delta.percent}% more than last month`
          : `${delta.percent}% less than last month`;

  const activityItems: TimelineItem[] = (data?.activity ?? []).map((entry) => ({
    id: String(entry.id),
    title: entry.summary,
    meta: `${entry.actor_name} · ${formatDate(entry.at.slice(0, 10))}`,
    tone: entry.action.includes('void') || entry.action.includes('refund') ? 'warning' : 'neutral',
  }));

  function handleMonthChange(next: string) {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next && next !== currentMonth) params.set('month', next);
        else params.delete('month');
        return params;
      },
      { replace: true },
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            Dashboard
          </h1>
          <p className="mt-0.5 text-[13px] font-medium text-text-secondary">{branchName}</p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <DateField
            label="Month"
            variant="month"
            value={selectedMonth}
            onChange={handleMonthChange}
            wrapperClassName="w-[240px]"
          />
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => navigate(`/b/${slug}/students?new=1`)}
          >
            Add student
          </Button>
          <Button
            variant="secondary"
            icon={<IndianRupee className="h-4 w-4" />}
            onClick={() =>
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                next.set('pay', '1');
                return next;
              })
            }
          >
            Record payment
          </Button>
        </div>
      </div>

      {dashQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton shape="stat" />
          <Skeleton shape="table" />
        </div>
      ) : dashQuery.isError ? (
        <EmptyState
          icon={<IndianRupee className="h-6 w-6" />}
          message="Could not load the dashboard."
          primaryAction={{ label: 'Try again', onClick: () => void dashQuery.refetch() }}
        />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <StatCard
              label="Fee income"
              value={data.month.fee_income_paise}
              from={shouldAnimate ? 0 : data.month.fee_income_paise}
              roundTo={100}
              formatter={(v) => formatINR(v)}
              deltaText={deltaText}
              deltaTone={
                delta?.direction === 'up'
                  ? 'positive'
                  : delta?.direction === 'down'
                    ? 'negative'
                    : 'neutral'
              }
              deltaDirection={
                delta?.direction === 'up' || delta?.direction === 'down'
                  ? delta.direction
                  : undefined
              }
              icon={<IndianRupee className="h-4 w-4" />}
            />

            <Card variant="interactive" to={`/b/${slug}/students`} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-text-muted">Active students</p>
                  <p className="tabular mt-2 font-display text-[32px] font-bold leading-none text-text">
                    {data.now.students_active}
                  </p>
                  <p className="tabular mt-2 text-[12px] text-text-secondary">
                    {data.now.students_licence_only} Licence Only · {data.now.students_learning}{' '}
                    Learning
                  </p>
                </div>
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-text">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </Card>

            <Card variant="interactive" to={`/b/${slug}/reports/classes`} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-text-muted">Classes this month</p>
                  <p className="tabular mt-2 font-display text-[32px] font-bold leading-none text-text">
                    {data.now.classes_this_month}
                  </p>
                </div>
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-text">
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader
                action={
                  <Link
                    to={`/b/${slug}/dues?test_within_days=7`}
                    className="text-[13px] font-semibold text-red hover:underline"
                  >
                    View all
                  </Link>
                }
              >
                <CardTitle as="h2">Tests in the next 7 days with fees due</CardTitle>
              </CardHeader>
              <CardBody>
                {data.tests_soon.length === 0 ? (
                  <p className="text-[14px] text-text-muted">
                    No tests in the next 7 days with fees due.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {data.tests_soon.map((s) => (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <LPlate
                            size={16}
                            variant={s.category === 'licence_only' ? 'licence' : 'learning'}
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/b/${slug}/students/${s.id}`}
                              className="flex min-h-[44px] min-w-0 items-center font-semibold text-text hover:text-red hover:underline md:min-h-0"
                            >
                              <span className="truncate">{s.name}</span>
                            </Link>
                            <p className="tabular text-[12px] text-text-muted">
                              {s.test_date ? formatDate(s.test_date) : '—'}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="tabular text-[14px] font-bold text-danger-text">
                            {formatINR(s.money.balance_paise)}
                          </span>
                          <Button
                            variant="whatsapp"
                            size="sm"
                            icon={<MessageSquare className="h-3.5 w-3.5" />}
                            disabled={isOffline || remindMutation.isPending}
                            onClick={() => void handleRemind(s.id, s.name)}
                          >
                            Remind
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle as="h2">Recent activity</CardTitle>
              </CardHeader>
              <CardBody>
                {activityItems.length === 0 ? (
                  <p className="text-[14px] text-text-muted">Nothing recorded yet.</p>
                ) : (
                  <Timeline items={activityItems} />
                )}
              </CardBody>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
