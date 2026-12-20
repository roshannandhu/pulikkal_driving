/**
 * Source: React Bits free component `CountUp` (TS + Tailwind variant).
 * Date copied/adapted: 2026-12-20.
 * Changes: wired to motion/react + MotionProvider useReduceMotion(); removed unused spring/locale
 * props; added `formatter` + `roundTo` so money shows whole rupees while counting and the exact
 * amount at the end (docs/08 §4.1, §6.2); added `delayMs`, `animate` (skip refetch replay),
 * and previous-value default when `from` is omitted; reduced motion jumps straight to final value.
 */
import { animate as motionAnimate } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useReduceMotion } from './MotionProvider';
import { countUpFirst, standardEase } from './transitions';

export interface CountUpProps {
  to: number;
  /** Starting value. If omitted, starts at 0 on first mount and previous completed `to` on updates. */
  from?: number;
  /** Duration in seconds (default 0.6 s for first load per docs/08 §4.1). */
  duration?: number;
  /** Delay in milliseconds before starting the count-up (default 0). */
  delayMs?: number;
  /** When false (e.g. background refetch), snaps to `to` without animating (docs/08 P-7). */
  animate?: boolean;
  /** Rounding increment for intermediate frames (use 100 for paise so whole rupees show while counting). */
  roundTo?: number;
  /** Format numeric value (for example `(n) => formatINR(n)` with `roundTo={100}`). */
  formatter?: (value: number) => string;
  className?: string;
}

const defaultFormat = (value: number) => Math.round(value).toLocaleString('en-IN');

export function CountUp({
  to,
  from,
  duration = countUpFirst.duration,
  delayMs = 0,
  animate = true,
  roundTo = 1,
  formatter = defaultFormat,
  className,
}: CountUpProps) {
  const { reduceMotion } = useReduceMotion();
  const formatterRef = useRef(formatter);
  const lastSettledRef = useRef<number>(from ?? 0);

  useEffect(() => {
    formatterRef.current = formatter;
  }, [formatter]);

  const initialVal = reduceMotion || !animate ? to : (from ?? 0);
  const [display, setDisplay] = useState<string>(() => formatter(initialVal));

  useEffect(() => {
    const startVal = from !== undefined ? from : lastSettledRef.current;

    if (reduceMotion || !animate || startVal === to) {
      lastSettledRef.current = to;
      setDisplay(formatterRef.current(to));
      return;
    }

    let controls: ReturnType<typeof motionAnimate> | null = null;
    const start = () => {
      controls = motionAnimate(startVal, to, {
        duration,
        ease: standardEase,
        onUpdate(latest) {
          const rounded = roundTo > 1 ? Math.round(latest / roundTo) * roundTo : Math.round(latest);
          setDisplay(formatterRef.current(rounded));
        },
        onComplete() {
          lastSettledRef.current = to;
          setDisplay(formatterRef.current(to));
        },
      });
    };

    if (delayMs > 0) {
      setDisplay(formatterRef.current(startVal));
      const timer = window.setTimeout(start, delayMs);
      return () => {
        window.clearTimeout(timer);
        controls?.stop();
      };
    }

    start();
    return () => {
      controls?.stop();
    };
  }, [from, to, duration, delayMs, animate, roundTo, reduceMotion]);

  return (
    <span data-motion="M-count-up" className={`tabular ${className ?? ''}`}>
      {display}
    </span>
  );
}
