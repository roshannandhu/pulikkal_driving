/**
 * Source: React Bits free component `CountUp` (TS + Tailwind variant).
 * Date copied/adapted: 2026-12-20.
 * Changes: wired to motion/react + MotionProvider useReduceMotion(); removed unused spring/locale
 * props; added `formatter` + `roundTo` so money shows whole rupees while counting and the exact
 * amount at the end (docs/08 §4.1, §6.2); reduced motion jumps straight to final value.
 */
import { animate } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useReduceMotion } from './MotionProvider';
import { countUpFirst, standardEase } from './transitions';

export interface CountUpProps {
  to: number;
  from?: number;
  /** Duration in seconds (default 0.6 s for first load per docs/08 §4.1). */
  duration?: number;
  /** Rounding increment for intermediate frames (use 100 for paise so whole rupees show while counting). */
  roundTo?: number;
  /** Format numeric value (for example `(n) => formatINR(n)` with `roundTo={100}`). */
  formatter?: (value: number) => string;
  className?: string;
}

const defaultFormat = (value: number) => Math.round(value).toLocaleString('en-IN');

export function CountUp({
  to,
  from = 0,
  duration = countUpFirst.duration,
  roundTo = 1,
  formatter = defaultFormat,
  className,
}: CountUpProps) {
  const { reduceMotion } = useReduceMotion();
  const formatterRef = useRef(formatter);
  formatterRef.current = formatter;

  const [display, setDisplay] = useState<string>(() => formatter(reduceMotion ? to : from));

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(formatterRef.current(to));
      return;
    }

    const controls = animate(from, to, {
      duration,
      ease: standardEase,
      onUpdate(latest) {
        const rounded = roundTo > 1 ? Math.round(latest / roundTo) * roundTo : Math.round(latest);
        setDisplay(formatterRef.current(rounded));
      },
      onComplete() {
        setDisplay(formatterRef.current(to));
      },
    });

    return () => {
      controls.stop();
    };
  }, [from, to, duration, roundTo, reduceMotion]);

  return (
    <span data-motion="M-count-up" className={`tabular ${className ?? ''}`}>
      {display}
    </span>
  );
}
