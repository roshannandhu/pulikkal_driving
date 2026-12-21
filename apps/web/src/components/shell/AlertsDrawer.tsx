import type { Alert } from '@pulikkal/shared';
import { AlertCircle, AlertTriangle, BellOff, Info } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAlerts } from '../../features/dashboard/api';
import { Badge } from '../ui/Badge';
import { Drawer } from '../ui/Drawer';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';

export interface AlertsDrawerProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function levelStyle(level: Alert['level']) {
  if (level === 'danger') {
    return {
      icon: <AlertCircle className="h-5 w-5 shrink-0 text-danger-text" aria-hidden="true" />,
      cardClass: 'border-red-border bg-red-soft/60 hover:bg-red-soft',
      tone: 'danger' as const,
    };
  }
  if (level === 'warning') {
    return {
      icon: <AlertTriangle className="h-5 w-5 shrink-0 text-warning-text" aria-hidden="true" />,
      cardClass: 'border-warning-border bg-warning-soft/60 hover:bg-warning-soft',
      tone: 'warning' as const,
    };
  }
  return {
    icon: <Info className="h-5 w-5 shrink-0 text-info" aria-hidden="true" />,
    cardClass: 'border-info-border bg-info-soft/60 hover:bg-info-soft',
    tone: 'info' as const,
  };
}

/**
 * CMP-AlertsDrawer (docs/07 §5.5, docs/09 §4.3, EP-DASH-03).
 * Full width on phone; lists alerts for owner and staff inside a branch.
 */
export function AlertsDrawer({ slug, open, onOpenChange }: AlertsDrawerProps) {
  const navigate = useNavigate();
  const alertsQuery = useAlerts(slug, Boolean(slug));
  const items = alertsQuery.data?.items ?? [];

  function handleClick(alert: Alert) {
    if (!alert.link) return;
    onOpenChange(false);
    navigate(alert.link);
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Alerts">
      {alertsQuery.isLoading ? (
        <Skeleton shape="text" />
      ) : alertsQuery.isError ? (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          message="Could not load alerts."
          primaryAction={{ label: 'Try again', onClick: () => void alertsQuery.refetch() }}
        />
      ) : items.length === 0 ? (
        <EmptyState icon={<BellOff className="h-6 w-6" />} message="Nothing needs attention" />
      ) : (
        <ul className="space-y-2.5">
          {items.map((alert) => {
            const style = levelStyle(alert.level);
            return (
              <li key={alert.code}>
                <button
                  type="button"
                  disabled={!alert.link}
                  onClick={() => handleClick(alert)}
                  className={`flex min-h-[48px] w-full items-start justify-between gap-3 rounded-sm border p-3 text-left transition-colors ${style.cardClass} disabled:cursor-default`}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    {style.icon}
                    <span className="text-[14px] font-medium text-text">{alert.message}</span>
                  </div>
                  {alert.count !== null && (
                    <Badge tone={style.tone} className="shrink-0 tabular">
                      {alert.count}
                    </Badge>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Drawer>
  );
}
