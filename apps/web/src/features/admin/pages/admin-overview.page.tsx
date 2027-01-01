import {
  addDays,
  formatINR,
  formatPhoneDisplay,
  monthOf,
  percentChange,
  todayIST,
} from '@pulikkal/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  ExternalLink,
  IndianRupee,
  Info,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useDashboardAnimationKey } from '../../../components/motion/DashboardMotion';
import { Stagger } from '../../../components/motion/Stagger';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Gauge } from '../../../components/ui/Gauge';
import { LaneDivider } from '../../../components/ui/LaneDivider';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { getBranchShortName } from '../../../lib/branch-url';
import { useAdminOverview, useAdminSenders, usePauseAllSenders } from '../api';
import { formatPausedReason, senderStatusBadge } from '../components/SenderCard';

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

function lastDayOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const nextMonthFirst = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return addDays(nextMonthFirst, -1);
}

/**
 * SCR-ADMIN-OVERVIEW (/admin, docs/09 §5, BR-DSH-05, P6-T12).
 * Super Admin only. Combined figures come straight from EP-ADM-07; never summed in the browser.
 * No X-Branch header is sent.
 */
export function AdminOverviewPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isOffline = useIsOffline();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentMonth = monthOf(todayIST());
  const selectedMonth = searchParams.get('month') ?? currentMonth;
  const overviewQuery = useAdminOverview(selectedMonth);
  // D-146: read only for the gateway state, so no number shows "Connected" while the server is off.
  const gatewayOnline = useAdminSenders(60_000).data?.gateway.online ?? true;
  const pauseAllMutation = usePauseAllSenders();

  const [pauseAllPending, setPauseAllPending] = useState<boolean | null>(null);

  const data = overviewQuery.data;
  const { runKey, shouldAnimate } = useDashboardAnimationKey(selectedMonth, Boolean(data));

  const senders = data?.senders ?? [];
  const allPaused = senders.length > 0 && senders.every((s) => s.paused);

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

  function handleOpenBranch(targetSlug: string, subPath = '') {
    queryClient.clear();
    navigate(`/b/${targetSlug}${subPath}`);
  }

  async function confirmPauseAll() {
    if (pauseAllPending === null) return;
    try {
      await pauseAllMutation.mutateAsync(pauseAllPending);
      toast.success(pauseAllPending ? 'All sending paused.' : 'Sending resumed.');
    } catch {
      toast.error('Could not update pause state. Try again.');
    } finally {
      setPauseAllPending(null);
    }
  }

  const feeDelta = data
    ? formatDelta(data.combined.month.fee_income_paise, data.combined.month.previous.fee_income_paise)
    : null;
  const otherDelta = data
    ? formatDelta(
        data.combined.month.other_income_paise,
        data.combined.month.previous.other_income_paise,
      )
    : null;
  const expDelta = data
    ? formatDelta(data.combined.month.expenses_paise, data.combined.month.previous.expenses_paise)
    : null;
  const netDelta = data
    ? formatDelta(data.combined.month.net_paise, data.combined.month.previous.net_paise)
    : null;

  const monthEnd = lastDayOfMonth(selectedMonth);

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            Overview
          </h1>
          <p className="mt-0.5 text-[14px] text-text-secondary">
            Both branches side by side and their combined totals.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <DateField
            label="Month"
            variant="month"
            value={selectedMonth}
            onChange={handleMonthChange}
            wrapperClassName="w-[220px]"
          />
          <div className="pb-1">
            <Switch
              label="Pause all WhatsApp sending"
              checked={allPaused}
              disabled={isOffline || pauseAllMutation.isPending || senders.length === 0}
              onCheckedChange={(checked) => setPauseAllPending(checked)}
            />
          </div>
        </div>
      </div>

      {overviewQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
          <Skeleton shape="table" />
        </div>
      ) : overviewQuery.isError ? (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          message="Could not load the overview."
          primaryAction={{ label: 'Try again', onClick: () => void overviewQuery.refetch() }}
        />
      ) : data ? (
        <>
          {/* Row 1: Combined figures straight from EP-ADM-07 */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Fee income"
              value={data.combined.month.fee_income_paise}
              from={shouldAnimate ? 0 : data.combined.month.fee_income_paise}
              roundTo={100}
              formatter={(v) => formatINR(v)}
              deltaText={feeDelta?.text}
              deltaTone={feeDelta?.tone}
              deltaDirection={feeDelta?.dir}
              icon={<IndianRupee className="h-4 w-4" />}
            />
            <StatCard
              label="Other income"
              value={data.combined.month.other_income_paise}
              from={shouldAnimate ? 0 : data.combined.month.other_income_paise}
              roundTo={100}
              formatter={(v) => formatINR(v)}
              deltaText={otherDelta?.text}
              deltaTone={otherDelta?.tone}
              deltaDirection={otherDelta?.dir}
              icon={<TrendingUp className="h-4 w-4" />}
            />
            <StatCard
              label="Expenses"
              value={data.combined.month.expenses_paise}
              from={shouldAnimate ? 0 : data.combined.month.expenses_paise}
              roundTo={100}
              formatter={(v) => formatINR(v)}
              deltaText={expDelta?.text}
              deltaTone={expDelta?.tone}
              deltaDirection={expDelta?.dir}
              icon={<Wallet className="h-4 w-4" />}
            />
            <div
              className={
                data.combined.month.net_paise < 0
                  ? 'rounded-md ring-1 ring-red-border [&_p.font-display]:text-danger-text'
                  : ''
              }
            >
              <StatCard
                label="Net"
                value={data.combined.month.net_paise}
                from={shouldAnimate ? 0 : data.combined.month.net_paise}
                roundTo={100}
                formatter={(v) => formatINR(v)}
                deltaText={netDelta?.text}
                deltaTone={netDelta?.tone}
                deltaDirection={netDelta?.dir}
                icon={<Banknote className="h-4 w-4" />}
              />
            </div>
          </div>

          <LaneDivider />

          {/* Row 2: Side-by-side branch cards */}
          <Stagger className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.branches.map((entry) => {
              const hasMismatch = entry.alerts.some((a) => a.code === 'RECONCILE_MISMATCH');
              const shownAlerts = entry.alerts.slice(0, 5);
              return (
                <Card key={entry.branch.id} className="overflow-hidden">
                  {hasMismatch && (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-red-border bg-red-soft px-5 py-3 text-[13px] font-medium text-danger-text"
                    >
                      <span className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          The nightly check found a difference in this branch&apos;s totals. Open the
                          activity log.
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenBranch(entry.branch.slug, '/audit')}
                        className="inline-flex min-h-[44px] items-center font-semibold underline md:min-h-0"
                      >
                        Open log
                      </button>
                    </div>
                  )}

                  <CardHeader
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<ExternalLink className="h-3.5 w-3.5" />}
                        onClick={() => handleOpenBranch(entry.branch.slug)}
                      >
                        Open branch
                      </Button>
                    }
                  >
                    <CardTitle as="h2">{entry.branch.name}</CardTitle>
                  </CardHeader>

                  <CardBody className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                          Fee income
                        </p>
                        <p className="tabular mt-0.5 whitespace-nowrap text-[15px] font-bold text-text">
                          {formatINR(entry.month.fee_income_paise)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                          Other income
                        </p>
                        <p className="tabular mt-0.5 whitespace-nowrap text-[15px] font-bold text-text">
                          {formatINR(entry.month.other_income_paise)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                          Expenses
                        </p>
                        <p className="tabular mt-0.5 whitespace-nowrap text-[15px] font-bold text-text">
                          {formatINR(entry.month.expenses_paise)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                          Net
                        </p>
                        <p
                          className={`tabular mt-0.5 whitespace-nowrap text-[15px] font-bold ${
                            entry.month.net_paise < 0 ? 'text-danger-text' : 'text-text'
                          }`}
                        >
                          {formatINR(entry.month.net_paise)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 lg:grid-cols-1 xl:grid-cols-12">
                      <div className="flex flex-col items-center justify-center rounded-md bg-black p-4 text-center text-white sm:col-span-5 lg:col-span-1 xl:col-span-5">
                        <Gauge
                          key={`${entry.branch.id}-${runKey}`}
                          value={Math.round(entry.now.collection_ratio * 100)}
                          label="Collection"
                          size="sm"
                        />
                        <p className="tabular mt-2 text-[13px] font-semibold text-white">
                          Outstanding {formatINR(entry.now.outstanding_paise)}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:col-span-7 lg:col-span-1 xl:col-span-7">
                        <div className="rounded-sm border border-border bg-subtle px-3 py-2">
                          <p className="text-[12px] text-text-muted">Current students</p>
                          <p className="tabular text-[18px] font-bold text-text">
                            {entry.now.students_active}
                          </p>
                          <ul className="tabular space-y-0.5 text-[12px] text-text-secondary">
                            <li>Learning + Licence {entry.now.students_learning_licence}</li>
                            <li>Learning {entry.now.students_learning}</li>
                            <li>Licence Only {entry.now.students_licence_only}</li>
                          </ul>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="rounded-sm border border-border bg-subtle px-3 py-2">
                            <p className="text-[12px] text-text-muted">Classes this month</p>
                            <p className="tabular text-[18px] font-bold text-text">
                              {entry.now.classes_this_month}
                            </p>
                          </div>
                          <div className="rounded-sm border border-border bg-subtle px-3 py-2">
                            <p className="text-[12px] text-text-muted">Salary pending</p>
                            <p className="tabular whitespace-nowrap text-[16px] font-bold text-text">
                              {formatINR(entry.now.salary_pending_paise)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-border pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                          Alerts
                        </p>
                        <button
                          type="button"
                          onClick={() => handleOpenBranch(entry.branch.slug)}
                          className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-red hover:underline md:min-h-0"
                        >
                          View all
                        </button>
                      </div>
                      {shownAlerts.length === 0 ? (
                        <p className="text-[13px] text-text-muted">Nothing needs attention.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {shownAlerts.map((alert) => (
                            <li
                              key={alert.code}
                              className="flex items-start justify-between gap-2 text-[13px]"
                            >
                              <span className="flex min-w-0 items-start gap-2 text-text">
                                {alert.level === 'danger' ? (
                                  <AlertCircle
                                    className="mt-0.5 h-4 w-4 shrink-0 text-danger-text"
                                    aria-hidden="true"
                                  />
                                ) : alert.level === 'warning' ? (
                                  <AlertTriangle
                                    className="mt-0.5 h-4 w-4 shrink-0 text-warning-text"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Info
                                    className="mt-0.5 h-4 w-4 shrink-0 text-info"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="min-w-0 break-words">{alert.message}</span>
                              </span>
                              {alert.count !== null && (
                                <Badge
                                  tone={
                                    alert.level === 'danger'
                                      ? 'danger'
                                      : alert.level === 'warning'
                                        ? 'warning'
                                        : 'info'
                                  }
                                  className="shrink-0 tabular"
                                >
                                  {alert.count}
                                </Badge>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </Stagger>

          {/* Row 3: WhatsApp numbers */}
          <Card>
            <CardHeader
              action={
                <Link
                  to="/admin/whatsapp"
                  className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-red hover:underline md:min-h-0"
                >
                  Manage numbers
                </Link>
              }
            >
              <CardTitle as="h2">WhatsApp numbers</CardTitle>
            </CardHeader>
            <CardBody>
              {senders.length === 0 ? (
                <p className="text-[14px] text-text-muted">No WhatsApp number yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {senders.map((sender) => {
                    const statusBadge = senderStatusBadge(sender, gatewayOnline);
                    return (
                      <li
                        key={sender.id}
                        className="grid grid-cols-1 gap-3 py-3 first:pt-0 last:pb-0 lg:grid-cols-12 lg:items-center"
                      >
                        <div className="min-w-0 lg:col-span-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-text">{sender.label}</span>
                            <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                            {sender.paused && (
                              <Badge tone="warning">
                                {formatPausedReason(sender.paused_reason)}
                              </Badge>
                            )}
                          </div>
                          <p className="tabular mt-0.5 text-[13px] text-text-secondary">
                            {sender.phone ? formatPhoneDisplay(sender.phone) : 'Not linked'}
                          </p>
                          {sender.branches.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {sender.branches.map((bRef) => (
                                <Badge key={bRef.id} tone="neutral">
                                  {bRef.name}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
                          <div>
                            <p className="tabular mb-1 text-[12px] text-text-secondary">
                              {`This hour ${sender.sent_this_hour} of ${sender.per_hour}`}
                            </p>
                            <ProgressBar
                              variant="usage"
                              label={`This hour ${sender.sent_this_hour} of ${sender.per_hour}`}
                              value={sender.sent_this_hour}
                              max={sender.per_hour}
                            />
                          </div>
                          <div>
                            <p className="tabular mb-1 text-[12px] text-text-secondary">
                              {`Today ${sender.sent_today} of ${sender.per_day}`}
                            </p>
                            <ProgressBar
                              variant="usage"
                              label={`Today ${sender.sent_today} of ${sender.per_day}`}
                              value={sender.sent_today}
                              max={sender.per_day}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          {/* Row 4: Cancelled payments this month */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Cancelled payments this month</CardTitle>
            </CardHeader>
            <CardBody className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="tabular font-display text-[28px] font-bold text-text">
                  {data.voids.count}
                </span>
                <span className="tabular whitespace-nowrap text-[16px] font-semibold text-text-secondary">
                  {formatINR(data.voids.amount_paise)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.branches.map((entry) => (
                  <Button
                    key={entry.branch.id}
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      handleOpenBranch(
                        entry.branch.slug,
                        `/reports/voids?range=custom&from=${selectedMonth}-01&to=${monthEnd}`,
                      )
                    }
                  >
                    {getBranchShortName(entry.branch)}
                  </Button>
                ))}
              </div>
            </CardBody>
          </Card>
        </>
      ) : null}

      <ConfirmDialog
        open={pauseAllPending !== null}
        onOpenChange={(open) => {
          if (!open) setPauseAllPending(null);
        }}
        title={pauseAllPending ? 'Pause all WhatsApp sending?' : 'Resume WhatsApp sending?'}
        consequence={
          pauseAllPending
            ? 'Stop all WhatsApp sending for every number? Messages will wait.'
            : 'Resume sending on numbers that were paused by you.'
        }
        confirmLabel={pauseAllPending ? 'Pause all' : 'Resume'}
        loading={pauseAllMutation.isPending}
        onConfirm={() => void confirmPauseAll()}
      />
    </div>
  );
}
