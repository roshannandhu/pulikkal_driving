import { motion } from 'motion/react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useReduceMotion } from './MotionProvider';
import { ms, standardEase } from './transitions';

export interface CourseCompleteProps {
  /** Trigger when the server returns `completed_course: true`. Latch true after completion. */
  active: boolean;
  /** When true, renders the finished green ring and COMPLETED stamp immediately with no animation. */
  alreadyComplete?: boolean;
  /** Called at 450 ms (docs/08 §4.4) so the calling screen can show the completion toast. */
  onCompleteToast?: () => void;
  sizePx?: number;
  strokeWidth?: number;
  children?: ReactNode;
  className?: string;
}

/**
 * M-course-complete (docs/08 §4.4):
 * - 0 to 450 ms: green ring fades in over the red ring; whole ring pulses once (1 → 1.06 → 1).
 * - 150 to 450 ms: "COMPLETED" stamp lands across lower third (scale 1.4 → 1, opacity 0 → 1, -8°).
 * - 450 ms: fires onCompleteToast once (set firedRef inside timer so StrictMode cannot drop it).
 * No confetti, sparks, or sound.
 */
export function CourseComplete({
  active,
  alreadyComplete = false,
  onCompleteToast,
  sizePx = 160,
  strokeWidth = 10,
  children,
  className,
}: CourseCompleteProps) {
  const { reduceMotion } = useReduceMotion();
  const firedRef = useRef(false);
  const toastCbRef = useRef(onCompleteToast);

  useEffect(() => {
    toastCbRef.current = onCompleteToast;
  }, [onCompleteToast]);

  const showFinished = alreadyComplete || active;
  const skipAnim = alreadyComplete || reduceMotion;

  useEffect(() => {
    if (!active || alreadyComplete) {
      if (!active) firedRef.current = false;
      return;
    }
    if (firedRef.current) return;

    const timer = window.setTimeout(() => {
      if (firedRef.current) return;
      firedRef.current = true;
      toastCbRef.current?.();
    }, reduceMotion ? 0 : Math.round(ms.emphasis * 1000));

    return () => window.clearTimeout(timer);
  }, [active, alreadyComplete, reduceMotion]);

  const r = (sizePx - strokeWidth) / 2;
  const c = sizePx / 2;
  const isCompact = sizePx <= 80;

  return (
    <motion.div
      data-motion="M-course-complete"
      data-active={showFinished ? 'true' : 'false'}
      data-reduced={reduceMotion ? 'true' : 'false'}
      className={`relative inline-flex items-center justify-center ${className ?? ''}`}
      style={{ width: sizePx, height: sizePx }}
      animate={showFinished && !skipAnim ? { scale: [1, 1.06, 1] } : { scale: 1 }}
      transition={
        showFinished && !skipAnim
          ? { type: 'tween', duration: ms.emphasis, ease: standardEase, times: [0, 0.4, 1] }
          : { duration: 0 }
      }
    >
      {children}

      {showFinished && (
        <>
          <motion.svg
            width={sizePx}
            height={sizePx}
            viewBox={`0 0 ${sizePx} ${sizePx}`}
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            initial={skipAnim ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={skipAnim ? { duration: 0 } : { duration: ms.emphasis, ease: standardEase }}
          >
            <circle cx={c} cy={c} r={r} stroke="var(--color-success)" strokeWidth={strokeWidth} />
          </motion.svg>

          <motion.span
            className={
              isCompact
                ? 'pointer-events-none absolute bottom-1 select-none rounded-[3px] border border-success-text bg-surface/95 px-1.5 py-0.5 font-display text-[9px] font-bold uppercase leading-none tracking-[0.04em] text-success-text shadow-xs'
                : 'pointer-events-none absolute bottom-5 select-none rounded-[4px] border-2 border-success-text bg-surface/95 px-2.5 py-0.5 font-display text-[15px] font-bold uppercase leading-none tracking-[0.06em] text-success-text shadow-xs'
            }
            initial={
              skipAnim
                ? { opacity: 1, scale: 1, rotate: -8 }
                : { opacity: 0, scale: 1.4, rotate: -8 }
            }
            animate={{ opacity: 1, scale: 1, rotate: -8 }}
            transition={
              skipAnim
                ? { duration: 0 }
                : { delay: ms.fast, duration: ms.slow, ease: standardEase }
            }
          >
            COMPLETED
          </motion.span>
        </>
      )}
    </motion.div>
  );
}
