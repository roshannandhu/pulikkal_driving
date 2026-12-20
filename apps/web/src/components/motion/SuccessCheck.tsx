import { motion } from 'motion/react';
import { useReduceMotion } from './MotionProvider';
import { spring } from './transitions';

interface SuccessCheckProps {
  size?: number;
  className?: string;
}

/**
 * M-success-check (docs/08 §4.1): check scales 0.6→1 and stroke draws 0→1 (200 ms spring).
 * Reduced motion: check appears at once.
 */
export function SuccessCheck({ size = 16, className }: SuccessCheckProps) {
  const { reduceMotion } = useReduceMotion();

  if (reduceMotion) {
    return (
      <svg
        data-motion="M-success-check"
        data-reduced="true"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <path d="M5 13l4 4L19 7" />
      </svg>
    );
  }

  return (
    <motion.svg
      data-motion="M-success-check"
      data-reduced="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={spring}
    >
      <motion.path
        d="M5 13l4 4L19 7"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={spring}
      />
    </motion.svg>
  );
}
