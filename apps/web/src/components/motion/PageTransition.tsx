import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { useReduceMotion } from './MotionProvider';
import { MOTION_CONSTANTS, fadeRise, ms } from './transitions';

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

/**
 * M-page (docs/08 §4.1): opacity 0→1, y 4 px → 0 (150 ms standard).
 * Reduced motion: opacity only (80 ms).
 */
export function PageTransition({ children, className }: PageTransitionProps) {
  const { reduceMotion } = useReduceMotion();

  return (
    <motion.div
      data-motion="M-page"
      data-reduced={reduceMotion ? 'true' : 'false'}
      className={className}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: MOTION_CONSTANTS.pageRisePx }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: ms.instant } : fadeRise}
    >
      {children}
    </motion.div>
  );
}
