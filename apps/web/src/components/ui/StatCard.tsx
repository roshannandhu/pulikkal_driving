import { TrendingDown, TrendingUp } from 'lucide-react';
import { type ReactNode } from 'react';
import { CountUp } from '../motion/CountUp';
import { SpotlightCard } from '../motion/SpotlightCard';
import { Card } from './Card';
import { cn } from './cn';

export interface StatCardProps {
  label: string;
  value: number;
  from?: number;
  formatter?: (value: number) => string;
  /** Use 100 for paise so whole rupees show while counting (docs/08 §4.1). */
  roundTo?: number;
  icon: ReactNode;
  deltaText?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  deltaDirection?: 'up' | 'down';
  dark?: boolean;
  to?: string;
  href?: string;
  className?: string;
}

/**
 * The number takes the design size (26 px, 32 px from 768) unless that is too wide for its column: then it
 * shrinks so its last digit never runs under the icon chip. A digit of the display font is about 0.47 em wide;
 * 0.52 leaves a margin. `cqw` is 1% of the column, which is a size container (docs/07 §5.3).
 */
function valueFontSize(text: string): string {
  return `max(16px, min(var(--stat-size), calc(100cqw / ${(text.length * 0.52).toFixed(2)})))`;
}

/**
 * CMP-StatCard (docs/07 §5.3).
 * Uses CountUp for first-load count and SpotlightCard (desktop hover only).
 */
export function StatCard({
  label,
  value,
  from = 0,
  formatter,
  roundTo = 1,
  icon,
  deltaText,
  deltaTone = 'neutral',
  deltaDirection,
  dark = false,
  to,
  href,
  className,
}: StatCardProps) {
  const isInteractive = Boolean(to || href);
  const valueText = formatter ? formatter(value) : String(value);

  const deltaClass = dark
    ? 'text-text-on-black'
    : deltaTone === 'positive'
      ? 'text-success-text'
      : deltaTone === 'negative'
        ? 'text-danger-text'
        : 'text-text-muted';

  return (
    <Card
      variant={dark ? 'dark' : isInteractive ? 'interactive' : 'default'}
      to={to}
      href={href}
      className={cn('overflow-hidden', className)}
    >
      <SpotlightCard variant={dark ? 'dark' : 'light'} className="h-full p-4 md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 [container-type:inline-size]">
            <p
              className={cn(
                'truncate text-[12px] font-semibold leading-[1.3]',
                dark ? 'text-text-on-black' : 'text-text-muted',
              )}
            >
              {label}
            </p>
            <p
              className={cn(
                'mt-2 font-display font-bold leading-none [--stat-size:26px] md:[--stat-size:32px]',
                dark ? 'text-white' : 'text-text',
              )}
              style={{ fontSize: valueFontSize(valueText) }}
            >
              <CountUp to={value} from={from} roundTo={roundTo} formatter={formatter} />
            </p>
          </div>
          <span
            className={cn(
              'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
              dark ? 'bg-charcoal text-red' : 'bg-muted text-text',
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        </div>
        {deltaText && (
          <p className={cn('mt-3 flex items-center gap-1 text-[12px] font-medium leading-[1.4]', deltaClass)}>
            {deltaDirection === 'up' && <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            {deltaDirection === 'down' && (
              <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{deltaText}</span>
          </p>
        )}
      </SpotlightCard>
    </Card>
  );
}
