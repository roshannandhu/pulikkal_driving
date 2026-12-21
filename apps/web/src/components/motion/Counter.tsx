/**
 * Source: React Bits free component `Counter` (TS + Tailwind variant).
 * Date copied/adapted: 2026-12-20.
 * Changes: wired to motion/react + MotionProvider useReduceMotion(); styled with brand
 * Barlow Condensed tabular numerals; replaced digit-wheel gradients with direction-aware
 * vertical rolling (±60% height + opacity via spring) using `custom` variants so reversing
 * from +1 to -1 never collides (docs/08 §4.2 M-class-tick); reduced motion swaps instantly.
 */
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useReduceMotion } from './MotionProvider';
import { spring } from './transitions';

export interface CounterProps {
  value: number;
  direction?: 'up' | 'down';
  className?: string;
}

const rollVariants = {
  enter: (dir: 'up' | 'down') => ({
    y: dir === 'down' ? '-60%' : '60%',
    opacity: 0,
  }),
  center: {
    y: 0,
    opacity: 1,
  },
  exit: (dir: 'up' | 'down') => ({
    y: dir === 'down' ? '60%' : '-60%',
    opacity: 0,
  }),
};

export function Counter({ value, direction = 'up', className }: CounterProps) {
  const { reduceMotion } = useReduceMotion();

  if (reduceMotion) {
    return (
      <span
        data-motion="Counter"
        data-reduced="true"
        className={`tabular inline-block font-display font-bold leading-none ${className ?? ''}`}
      >
        {value}
      </span>
    );
  }

  return (
    <span
      data-motion="Counter"
      className={`tabular relative inline-flex overflow-hidden font-display font-bold leading-none ${className ?? ''}`}
    >
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <m.span
          key={value}
          custom={direction}
          variants={rollVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={spring}
          className="inline-block"
        >
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
