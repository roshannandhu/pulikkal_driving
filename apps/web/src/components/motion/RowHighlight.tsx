import { motion } from 'motion/react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useReduceMotion } from './MotionProvider';
import { MOTION_CONSTANTS, standardEase } from './transitions';

interface RowHighlightProps {
  active: boolean;
  children: ReactNode;
  className?: string;
  onComplete?: () => void;
}

/**
 * M-row-highlight (docs/08 §4.1): scrolls into view without animation, covers with redSoft
 * for 300 ms, then fades opacity 1→0 over 1,200 ms.
 * Reduced motion: shown 2 s then removed with no fade.
 */
export function RowHighlight({ active, children, className, onComplete }: RowHighlightProps) {
  const { reduceMotion } = useReduceMotion();
  const ref = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const [visible, setVisible] = useState(active);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    setVisible(true);
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });

    const totalMs = reduceMotion
      ? MOTION_CONSTANTS.rowHighlightReducedMs
      : MOTION_CONSTANTS.rowHighlightHoldMs + MOTION_CONSTANTS.rowHighlightFadeMs;
    const timer = window.setTimeout(() => {
      setVisible(false);
      onCompleteRef.current?.();
    }, totalMs);
    return () => window.clearTimeout(timer);
  }, [active, reduceMotion]);

  return (
    <div
      ref={ref}
      data-motion="M-row-highlight"
      data-highlighted={visible ? 'true' : 'false'}
      className={`relative ${className ?? ''}`}
    >
      {visible &&
        (reduceMotion ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] bg-red-soft"
          />
        ) : (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] bg-red-soft"
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{
              delay: MOTION_CONSTANTS.rowHighlightHoldMs / 1000,
              duration: MOTION_CONSTANTS.rowHighlightFadeMs / 1000,
              ease: standardEase,
            }}
          />
        ))}
      <div className="relative">{children}</div>
    </div>
  );
}
