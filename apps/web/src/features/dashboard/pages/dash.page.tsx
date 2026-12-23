import {
  ApiError,
  formatDate,
  formatINR,
  monthOf,
  percentChange,
  todayIST,
  studentMarkVariant,
} from '@pulikkal/shared';
import {
  Banknote,
  CalendarCheck,
  IndianRupee,
  MessageSquare,
  Plus,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { lazy, Suspense, useRef } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useDashboardAnimationKey } from '../../../components/motion/DashboardMotion';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Gauge } from '../../../components/ui/Gauge';
import { LPlate } from '../../../components/ui/LPlate';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { Timeline, type TimelineItem } from '../../../components/ui/Timeline';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useMe } from '../../auth/api';
import { useRemindStudent } from '../../payments/api';
import { formatReminderToast } from '../../whatsapp/labels';
import { useDashboard } from '../api';

const LazyDashboardCharts = lazy(() =>
  import('../components/DashboardCharts').then((m) => ({ default: m.DashboardCharts })),
);

function formatDelta(current: number, previous: number) {
  const delta = percentChange(current, previous);
  if (!delta) return { text: undefined, tone: 'neutral' as const, dir: undefined };
  return {
    text:
      delta.direction === 'flat'
        ? 'Same as last month'
        : delta.direction === 'up'
          ? `${delta.percent}% more than last month`
          : `${delta.percent}% less than last month`,
    tone:
      delta.direction === 'up'
        ? ('positive' as const)
        : delta.direction === 'down'
          ? ('negative' as const)
          : ('neutral' as const),
    dir: delta.direction === 'up' || delta.direction === 'down' ? delta.direction : undefined,
  };
}

/**
 * SCR-DASH in full (docs/09 §5, P6-T11):
 * Four month figures, Collection gauge, lazy Recharts trend + expense breakdown,
 * tests soon with fees due, recent activity, active students, classes this month, salary pending.
 */
export function DashPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const meQuery = useMe();
  const isOffline = useIsOffline();
  const remindMutation = useRemindStudent(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  async function handleRemind(studentId: number, studentName: string) {
    try {
      const res = await sendWithKey(idemKeys.current, 'remind:' + studentId, null, (key) =>
        remindMutation.mutateAsync({
          studentId,
          idempotencyKey: key,
        }),
      );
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

  const { runKey, shouldAnimate } = useDashboardAnimationKey(
    selectedMonth,
    Boolean(dashQuery.data),
  );

  const branchName = meQuery.data?.branches.find((b) => b.slug === slug)?.name ?? slug;
  const data = dashQuery.data;
  // F22-S02/S03 compile fix only (`tests` replaces `tests_soon`, D-107): the two cards of BR-DSH-08
  // are built in the web screens step.
  const testsWithDues = (data?.tests.driving ?? []).filter((s) => s.money.balance_paise > 0);

  const feeDelta = data
    ? formatDelta(data.month.fee_income_paise, data.month.previous.fee_income_paise)
    : null;
  const otherDelta = data
    ? formatDelta(data.month.other_income_paise, data.month.previous.other_income_paise)
    : null;
  const expDelta = data
    ? formatDelta(data.month.expenses_paise, data.month.previous.expenses_paise)
    : null;
  const netDelta = data ? formatDelta(data.month.net_paise, data.month.previous.net_paise) : null;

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
            wrapperClassName="w-[220px]"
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
          <Button
            variant="secondary"
            icon={<Wallet className="h-4 w-4" />}
            onClick={() => navigate(`/b/${slug}/money?tab=expenses&new=1`)}
          >
            Add expense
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
          {/* Row B: four monthly financial StatCards */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Fee income"
              value={data.month.fee_income_paise}
              from={shouldAnimate ? 0 : data.month.fee_income_paise}
              roundTo={100}
              formatter={(v) => formatINR(v)}
              deltaText={feeDelta?.text}
              deltaTone={feeDelta?.tone}
              deltaDirection={feeDelta?.dir}
              icon={<IndianRupee className="h-4 w-4" />}
            />
            <StatCard
              label="Other income"
              value={data.month.other_income_paise}
              from={shouldAnimate ? 0 : data.month.other_income_paise}
              roundTo={100}
              formatter={(v) => formatINR(v)}
              deltaText={otherDelta?.text}
              deltaTone={otherDelta?.tone}
              deltaDirection={otherDelta?.dir}
              icon={<TrendingUp className="h-4 w-4" />}
            />
            <StatCard
              label="Expenses"
              value={data.month.expenses_paise}
              from={shouldAnimate ? 0 : data.month.expenses_paise}
              roundTo={100}
              formatter={(v) => formatINR(v)}
              deltaText={expDelta?.text}
              deltaTone={expDelta?.tone}
              deltaDirection={expDelta?.dir}
              icon={<Wallet className="h-4 w-4" />}
            />
            <div
              className={
                data.month.net_paise < 0
                  ? 'rounded-md ring-1 ring-red-border [&_p.font-display]:text-danger-text'
                  : ''
              }
            >
              <StatCard
                label="Net"
                value={data.month.net_paise}
                from={shouldAnimate ? 0 : data.month.net_paise}
                roundTo={100}
                formatter={(v) => formatINR(v)}
                deltaText={netDelta?.text}
                deltaTone={netDelta?.tone}
                deltaDirection={netDelta?.dir}
                icon={<Banknote className="h-4 w-4" />}
              />
            </div>
          </div>

          {/* Row C: Collection dark card + operational KPIs */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <Card
              variant="dark"
              className="flex flex-col items-center justify-center p-5 text-center xl:col-span-4"
            >
              <Gauge
                key={runKey}
                value={Math.round(data.now.collection_ratio * 100)}
                label="Collection"
                size="sm"
              />
              <p className="tabular mt-2 text-[14px] font-semibold text-white">
                {`Outstanding ${formatINR(data.now.outstanding_paise)}`}
              </p>
              <Link
                to={`/b/${slug}/dues`}
                className="focus-ring-on-dark mt-2 inline-flex min-h-[44px] items-center justify-center text-[13px] font-semibold text-white/90 underline hover:text-white md:min-h-0"
              >
                View dues
              </Link>
            </Card>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:col-span-8">
              <Card variant="interactive" to={`/b/${slug}/students`} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-semibold text-text-muted">Current students</p>
                    <p className="tabular mt-2 font-display text-[32px] font-bold leading-none text-text">
                      {data.now.students_active}
                    </p>
                    <ul className="tabular mt-2 space-y-0.5 text-[12px] text-text-secondary">
                      <li>Learning + Licence {data.now.students_learning_licence}</li>
                      <li>Learning {data.now.students_learning}</li>
                      <li>Licence Only {data.now.students_licence_only}</li>
                    </ul>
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

              <Card variant="interactive" to={`/b/${slug}/staff`} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-semibold text-text-muted">Salary pending</p>
                    <p className="tabular mt-2 font-display text-[32px] font-bold leading-none text-text">
                      {formatINR(data.now.salary_pending_paise)}
                    </p>
                  </div>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-text">
                    <Banknote className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </Card>
            </div>
          </div>

          {/* Lazy Recharts row */}
          <Suspense fallback={<Skeleton shape="stat" />}>
            <LazyDashboardCharts trend={data.trend} expenseBreakdown={data.expense_breakdown} />
          </Suspense>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader
                action={
                  <Link
                    to={`/b/${slug}/dues?test_within_days=7`}
                    className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-red hover:underline md:min-h-0"
                  >
                    View all
                  </Link>
                }
              >
                <CardTitle as="h2">Tests in the next 7 days with fees due</CardTitle>
              </CardHeader>
              <CardBody>
                {testsWithDues.length === 0 ? (
                  <p className="text-[14px] text-text-muted">
                    No tests in the next 7 days with fees due.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {testsWithDues.map((s) => (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <LPlate size={16} variant={studentMarkVariant(s.category)} />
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
