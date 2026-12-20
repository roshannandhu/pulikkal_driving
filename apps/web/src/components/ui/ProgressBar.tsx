import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { ringChange, ringMount } from '../motion/transitions';
import { cn } from './cn';

export interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
  valueText?: string;
  size?: 'md' | 'lg';
  variant?: 'default' | 'usage';
  className?: string;
}

/**
 * CMP-ProgressBar (docs/07 §5.3, docs/08 M-ring-draw).
 * Track 8 px (`lg`: 12 px), radius full, fill red (or success at 100%).
 * `usage` variant: black < 80%, warning 80–99%, red 100%.
 */
export function ProgressBar({
  value,
  max,
  label,
  valueText,
  size = 'md',
  variant = 'default',
  className,
}: ProgressBarProps) {
  const { reduceMotion } = useReduceMotion();
  const mountedRef = useRef(false);

  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const ratio = clamped / safeMax;
  const pct = Math.round(ratio * 100);

  const fillClass =
    variant === 'usage'
      ? ratio >= 1
        ? 'bg-red'
        : ratio >= 0.8
          ? 'bg-warning'
          : 'bg-black'
      : ratio >= 1
        ? 'bg-success'
        : 'bg-red';

  const transition = mountedRef.current ? ringChange : ringMount;

  useEffect(() => {
    mountedRef.current = true;
  }, []);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuetext={valueText ?? `${pct}%`}
      className={cn(
        'w-full overflow-hidden rounded-full bg-muted',
        size === 'lg' ? 'h-3' : 'h-2',
        className,
      )}
    >
      {reduceMotion ? (
        <div
          data-motion="M-ring-draw"
          data-reduced="true"
          className={cn('h-full w-full origin-left rounded-full', fillClass)}
          style={{ transform: `scaleX(${ratio})` }}
        />
      ) : (
        <motion.div
          data-motion="M-ring-draw"
          className={cn('h-full w-full origin-left rounded-full', fillClass)}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: ratio }}
          transition={transition}
        />
      )}
    </div>
  );
}
