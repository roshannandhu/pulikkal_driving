import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { CountUp } from '../motion/CountUp';
import { useReduceMotion } from '../motion/MotionProvider';
import { countUpFirst, ringChange, spring } from '../motion/transitions';
import { cn } from './cn';

export type GaugeSize = 'sm' | 'md';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

export interface GaugeProps {
  value: number;
  min?: number;
  max?: number;
  label: string;
  size?: GaugeSize;
  variant?: 'collection' | 'usage';
  valueFormatter?: (value: number) => string;
  className?: string;
}

/**
 * CMP-Gauge (docs/07 §4 & §5.3, docs/08 M-gauge-sweep).
 * 240° speedometer dial open at the bottom, ticks every 10%, designed for dark cards.
 * White needle with red hub; `usage` variant switches arc white → warning (80%) → red (100%).
 */
export function Gauge({
  value,
  min = 0,
  max = 100,
  label,
  size = 'md',
  variant = 'collection',
  valueFormatter,
  className,
}: GaugeProps) {
  const { reduceMotion } = useReduceMotion();
  const mountedRef = useRef(false);

  const safeMax = max > min ? max : min + 100;
  const clamped = Math.min(Math.max(value, min), safeMax);
  const ratio = (clamped - min) / (safeMax - min);
  const prevValueRef = useRef<number>(0);
  const fromValue = mountedRef.current ? prevValueRef.current : 0;

  useEffect(() => {
    mountedRef.current = true;
    prevValueRef.current = clamped;
  }, [clamped]);

  const width = size === 'sm' ? 120 : 180;
  const height = size === 'sm' ? 104 : 150;
  const cx = width / 2;
  const cy = width / 2;
  const stroke = size === 'sm' ? 8 : 11;
  const r = width / 2 - stroke - 8;

  const startDeg = -120;
  const endDeg = 120;
  const sweepDeg = endDeg - startDeg;
  const needleDeg = startDeg + ratio * sweepDeg;

  const trackPath = describeArc(cx, cy, r, startDeg, endDeg);
  const arcColor =
    variant === 'usage'
      ? ratio >= 1
        ? 'var(--color-red)'
        : ratio >= 0.8
          ? 'var(--color-warning)'
          : 'var(--color-white)'
      : 'var(--color-red)';

  const arcTransition = mountedRef.current ? ringChange : countUpFirst;

  const format = valueFormatter ?? ((n: number) => `${Math.round(n)}%`);
  const needleLen = r - (size === 'sm' ? 10 : 14);

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={min}
      aria-valuemax={safeMax}
      aria-valuetext={`${label}: ${format(clamped)}`}
      className={cn('inline-flex flex-col items-center text-white', className)}
      style={{ width }}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        aria-hidden="true"
      >
        {/* Tick marks every 10% */}
        {Array.from({ length: 11 }).map((_, i) => {
          const deg = startDeg + (i / 10) * sweepDeg;
          const inner = polarToCartesian(cx, cy, r - stroke / 2 - 4, deg);
          const outer = polarToCartesian(cx, cy, r - stroke / 2 - 1, deg);
          return (
            <line
              key={i}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--color-text-on-black)"
              strokeOpacity="0.45"
              strokeWidth={i % 5 === 0 ? 1.75 : 1}
              strokeLinecap="round"
            />
          );
        })}

        {/* Track */}
        <path
          d={trackPath}
          stroke="var(--color-charcoal)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />

        {/* Value arc */}
        {ratio > 0 &&
          (reduceMotion ? (
            <path
              data-motion="M-gauge-sweep"
              data-reduced="true"
              d={trackPath}
              stroke={arcColor}
              strokeWidth={stroke}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={`${ratio} 1`}
            />
          ) : (
            <motion.path
              data-motion="M-gauge-sweep"
              d={trackPath}
              stroke={arcColor}
              strokeWidth={stroke}
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: ratio }}
              transition={arcTransition}
            />
          ))}

        {/* Needle */}
        {reduceMotion ? (
          <g transform={`rotate(${needleDeg} ${cx} ${cy})`}>
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy - needleLen}
              stroke="var(--color-white)"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>
        ) : (
          <motion.g
            data-motion="M-gauge-sweep"
            style={{ transformOrigin: `${cx}px ${cy}px` }}
            initial={{ rotate: startDeg }}
            animate={{ rotate: needleDeg }}
            transition={spring}
          >
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy - needleLen}
              stroke="var(--color-white)"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </motion.g>
        )}

        {/* Red hub */}
        <circle cx={cx} cy={cy} r={size === 'sm' ? 4 : 5} fill="var(--color-red)" />
        <circle cx={cx} cy={cy} r={size === 'sm' ? 1.75 : 2} fill="var(--color-white)" />
      </svg>

      <div className="-mt-3 text-center">
        <p
          className={cn(
            'tabular font-display font-bold leading-none text-white',
            size === 'sm' ? 'text-[22px]' : 'text-[28px]',
          )}
        >
          <CountUp to={clamped} from={fromValue} formatter={format} />
        </p>
        <p className="mt-1 text-[12px] leading-[1.3] text-text-on-black">{label}</p>
      </div>
    </div>
  );
}
