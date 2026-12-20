import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { ringChange, ringMount } from '../motion/transitions';
import { cn } from './cn';

export type ProgressRingSize = 'sm' | 'md' | 'lg';

const RING_SPEC: Record<
  ProgressRingSize,
  { px: number; stroke: number; numClass: string; subClass: string }
> = {
  sm: { px: 40, stroke: 4, numClass: 'text-[14px]', subClass: 'hidden' },
  md: { px: 72, stroke: 6, numClass: 'text-[24px]', subClass: 'text-[11px]' },
  lg: { px: 160, stroke: 10, numClass: 'text-[48px]', subClass: 'text-[14px]' },
};

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

export interface ProgressRingProps {
  completed?: number;
  total?: number;
  size?: ProgressRingSize;
  label?: string;
  onDark?: boolean;
  variant?: 'progress' | 'spinner';
  className?: string;
}

/**
 * CMP-ProgressRing (docs/07 §4 & §5.3, docs/08 M-ring-draw).
 * Signature class-progress roundel: sm 40 px, md 72 px, lg 160 px (segmented up to 40 classes).
 * Green at 100%; `spinner` variant turns once per 0.9 s and continues under reduced motion.
 */
export function ProgressRing({
  completed = 0,
  total = 25,
  size = 'md',
  label = 'Class progress',
  onDark = false,
  variant = 'progress',
  className,
}: ProgressRingProps) {
  const { reduceMotion } = useReduceMotion();
  const mountedRef = useRef(false);
  const spec = RING_SPEC[size];
  const r = (spec.px - spec.stroke) / 2;
  const cx = spec.px / 2;
  const cy = spec.px / 2;
  const circumference = 2 * Math.PI * r;

  useEffect(() => {
    mountedRef.current = true;
  }, []);

  if (variant === 'spinner') {
    return (
      <div
        role="status"
        aria-label={label}
        className={cn('inline-flex items-center justify-center', className)}
        style={{ width: spec.px, height: spec.px }}
      >
        <svg
          data-spinner="true"
          className="ui-spinner"
          width={spec.px}
          height={spec.px}
          viewBox={`0 0 ${spec.px} ${spec.px}`}
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx={cx}
            cy={cy}
            r={r}
            stroke={onDark ? 'var(--color-charcoal)' : 'var(--color-border)'}
            strokeWidth={spec.stroke}
          />
          <circle
            cx={cx}
            cy={cy}
            r={r}
            stroke="var(--color-red)"
            strokeWidth={spec.stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.25} ${circumference}`}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        </svg>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  const safeTotal = total > 0 ? total : 1;
  const clamped = Math.min(Math.max(completed, 0), safeTotal);
  const fraction = clamped / safeTotal;
  const isComplete = clamped >= safeTotal && total > 0;
  const trackColor = onDark ? 'var(--color-charcoal)' : 'var(--color-border)';
  const arcColor = isComplete ? 'var(--color-success)' : 'var(--color-red)';
  const useSegments = size === 'lg' && total > 0 && total <= 40;
  const transition = mountedRef.current ? ringChange : ringMount;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={safeTotal}
      aria-valuetext={`${clamped} of ${safeTotal} classes`}
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: spec.px, height: spec.px }}
    >
      <svg
        width={spec.px}
        height={spec.px}
        viewBox={`0 0 ${spec.px} ${spec.px}`}
        fill="none"
        aria-hidden="true"
      >
        {useSegments ? (
          Array.from({ length: total }).map((_, i) => {
            const gapDeg = 2;
            const slotDeg = 360 / total;
            const startDeg = i * slotDeg + gapDeg / 2;
            const endDeg = (i + 1) * slotDeg - gapDeg / 2;
            const d = describeArc(cx, cy, r, startDeg, endDeg);
            const filled = i < clamped;

            return (
              <g key={i}>
                <path
                  d={d}
                  stroke={trackColor}
                  strokeWidth={spec.stroke}
                  strokeLinecap="round"
                />
                {filled &&
                  (reduceMotion ? (
                    <path
                      data-motion="M-ring-draw"
                      data-reduced="true"
                      d={d}
                      stroke={arcColor}
                      strokeWidth={spec.stroke}
                      strokeLinecap="round"
                    />
                  ) : (
                    <motion.path
                      data-motion="M-ring-draw"
                      d={d}
                      stroke={arcColor}
                      strokeWidth={spec.stroke}
                      strokeLinecap="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={transition}
                    />
                  ))}
              </g>
            );
          })
        ) : (
          <>
            <circle cx={cx} cy={cy} r={r} stroke={trackColor} strokeWidth={spec.stroke} />
            {clamped > 0 &&
              (reduceMotion ? (
                <circle
                  data-motion="M-ring-draw"
                  data-reduced="true"
                  cx={cx}
                  cy={cy}
                  r={r}
                  stroke={arcColor}
                  strokeWidth={spec.stroke}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - fraction)}
                  transform={`rotate(-90 ${cx} ${cy})`}
                />
              ) : (
                <motion.circle
                  data-motion="M-ring-draw"
                  cx={cx}
                  cy={cy}
                  r={r}
                  stroke={arcColor}
                  strokeWidth={spec.stroke}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: circumference * (1 - fraction) }}
                  transition={transition}
                  transform={`rotate(-90 ${cx} ${cy})`}
                />
              ))}
          </>
        )}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span
          className={cn(
            'tabular font-display font-bold leading-none',
            spec.numClass,
            onDark ? 'text-white' : 'text-text',
          )}
        >
          {clamped}
        </span>
        {size !== 'sm' && (
          <span
            className={cn(
              'tabular mt-0.5 font-medium leading-none',
              spec.subClass,
              onDark ? 'text-text-on-black' : 'text-text-muted',
            )}
          >
            / {total}
          </span>
        )}
      </div>
    </div>
  );
}
