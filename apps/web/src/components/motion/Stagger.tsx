import { motion } from 'motion/react';
import { Children, type ReactNode } from 'react';
import { useReduceMotion } from './MotionProvider';
import { MOTION_CONSTANTS, listItemIn } from './transitions';

interface StaggerProps {
  children: ReactNode;
  className?: string;
  itemClassName?: string;
}

/**
 * M-list-stagger (docs/08 §4.1): first 8 children rise 8 px and fade in 30 ms apart.
 * Later children appear with the 8th. Lists over 50 rows fade once as a whole.
 * Reduced motion: appear immediately with no transform.
 */
export function Stagger({ children, className, itemClassName }: StaggerProps) {
  const { reduceMotion } = useReduceMotion();
  const items = Children.toArray(children);

  if (reduceMotion) {
    return (
      <div data-motion="M-list-stagger" data-reduced="true" className={className}>
        {items.map((child, idx) => (
          <div key={idx} className={itemClassName}>
            {child}
          </div>
        ))}
      </div>
    );
  }

  if (items.length > MOTION_CONSTANTS.staggerBulkThreshold) {
    return (
      <motion.div
        data-motion="M-list-stagger"
        data-bulk="true"
        className={className}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={listItemIn}
      >
        {items.map((child, idx) => (
          <div key={idx} className={itemClassName}>
            {child}
          </div>
        ))}
      </motion.div>
    );
  }

  return (
    <div data-motion="M-list-stagger" className={className}>
      {items.map((child, idx) => {
        const cappedIdx = Math.min(idx, MOTION_CONSTANTS.staggerLimit - 1);
        return (
          <motion.div
            key={idx}
            className={itemClassName}
            initial={{ opacity: 0, y: MOTION_CONSTANTS.listRisePx }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              ...listItemIn,
              delay: cappedIdx * MOTION_CONSTANTS.staggerStepS,
            }}
          >
            {child}
          </motion.div>
        );
      })}
    </div>
  );
}
