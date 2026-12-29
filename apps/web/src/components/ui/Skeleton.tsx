import { useEffect, useState } from 'react';
import { MOTION_CONSTANTS } from '../motion/transitions';
import { cn } from './cn';

export type SkeletonShape = 'text' | 'stat' | 'table' | 'ring' | 'custom';

export interface SkeletonProps {
  shape?: SkeletonShape;
  /** Delay before rendering skeleton blocks (defaults to 400 ms per docs/07 §5.3 & docs/08 §4.1, D-135). */
  delayMs?: number;
  className?: string;
}

/**
 * CMP-Skeleton (docs/07 §5.3, docs/08 M-skeleton).
 * Shown ONLY after loading lasts over 400 ms. Stops pulsing under reduced motion.
 */
export function Skeleton({
  shape = 'text',
  delayMs = MOTION_CONSTANTS.skeletonDelayMs,
  className,
}: SkeletonProps) {
  const [visible, setVisible] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!visible) return null;

  const blockClass = 'ui-skeleton-pulse rounded-sm bg-muted';

  if (shape === 'text') {
    return (
      <div role="status" aria-label="Loading" className={cn('space-y-2', className)}>
        <div className={cn(blockClass, 'h-3 w-full')} />
        <div className={cn(blockClass, 'h-3 w-4/5')} />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  if (shape === 'stat') {
    return (
      <div
        role="status"
        aria-label="Loading statistic"
        className={cn('rounded-md border border-border bg-surface p-5 shadow-xs', className)}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 space-y-3">
            <div className={cn(blockClass, 'h-3 w-24')} />
            <div className={cn(blockClass, 'h-8 w-32')} />
          </div>
          <div className={cn(blockClass, 'h-9 w-9 rounded-[10px]')} />
        </div>
        <div className={cn(blockClass, 'mt-3 h-3 w-36')} />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  if (shape === 'table') {
    return (
      <div
        role="status"
        aria-label="Loading list"
        className={cn('overflow-hidden rounded-md border border-border bg-surface', className)}
      >
        <div className="border-b border-border bg-subtle px-4 py-3">
          <div className={cn(blockClass, 'h-3 w-1/3')} />
        </div>
        <div className="divide-y divide-border">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center gap-4 px-4 py-3.5">
              <div className={cn(blockClass, 'h-8 w-8 shrink-0 rounded-full')} />
              <div className="flex-1 space-y-2">
                <div className={cn(blockClass, 'h-3 w-2/5')} />
                <div className={cn(blockClass, 'h-2.5 w-1/4')} />
              </div>
              <div className={cn(blockClass, 'hidden h-3 w-20 md:block')} />
              <div className={cn(blockClass, 'h-5 w-16 rounded-full')} />
            </div>
          ))}
        </div>
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  if (shape === 'ring') {
    return (
      <div
        role="status"
        aria-label="Loading progress"
        className={cn('inline-flex items-center justify-center', className)}
      >
        <div
          className={cn(
            'ui-skeleton-pulse h-20 w-20 rounded-full border-[6px] border-muted bg-transparent',
          )}
        />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  return (
    <div role="status" aria-label="Loading" className={cn(blockClass, className)}>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
