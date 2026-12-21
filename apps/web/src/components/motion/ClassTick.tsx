import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useState } from 'react';
import { Counter } from './Counter';
import { CourseComplete } from './CourseComplete';
import { useReduceMotion } from './MotionProvider';
import { exitEase, listItemIn, ms, ringChange, standardEase } from './transitions';

const SIZE_MAP = {
  md: { px: 72, stroke: 6, numClass: 'text-[24px]', subClass: 'text-[11px]' },
  lg: { px: 160, stroke: 10, numClass: 'text-[48px]', subClass: 'text-[14px]' },
} as const;

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

export interface ClassTickProps {
  completed: number;
  total: number;
  size?: 'md' | 'lg';
  /** Direction of the latest confirmed server change (`up` on +1, `down` on -1). */
  lastDirection?: 'up' | 'down' | null;
  hoursLabel?: string;
  remainingLabel?: string;
  /** Pass true when EP-CLS-02 responds with `completed_course: true`. */
  completedCourse?: boolean;
  /** Pass true for students who were already complete on initial load. */
  alreadyComplete?: boolean;
  onCourseCompleteToast?: () => void;
  label?: string;
  className?: string;
}

/**
 * M-class-tick (docs/08 §4.2):
 * Signature +1 / -1 class feedback moment. Never moves until `completed` prop changes from the
 * server answer. Keeps the drawing ring red so CourseComplete can cleanly fade green over it at
 * 450 ms (green immediately only when `alreadyComplete` is true).
 */
export function ClassTick({
  completed,
  total,
  size = 'lg',
  lastDirection = null,
  hoursLabel,
  remainingLabel,
  completedCourse = false,
  alreadyComplete = false,
  onCourseCompleteToast,
  label = 'Class progress',
  className,
}: ClassTickProps) {
  const { reduceMotion } = useReduceMotion();
  const [courseDoneActive, setCourseDoneActive] = useState(alreadyComplete);

  useEffect(() => {
    if (alreadyComplete) {
      setCourseDoneActive(true);
      return;
    }
    if (!completedCourse) {
      setCourseDoneActive(false);
      return;
    }
    if (reduceMotion) {
      setCourseDoneActive(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setCourseDoneActive(true);
    }, Math.round(ms.emphasis * 1000));
    return () => window.clearTimeout(timer);
  }, [completedCourse, alreadyComplete, reduceMotion]);

  const spec = SIZE_MAP[size];
  const r = (spec.px - spec.stroke) / 2;
  const cx = spec.px / 2;
  const cy = spec.px / 2;
  const circumference = 2 * Math.PI * r;
  const safeTotal = total > 0 ? total : 1;
  const clamped = Math.min(Math.max(completed, 0), safeTotal);
  const fraction = clamped / safeTotal;
  const useSegments = size === 'lg' && total > 0 && total <= 40;
  // Keep arc red during M-class-tick so M-course-complete cleanly fades green over red (docs/08 §4.4).
  const arcColor = alreadyComplete ? 'var(--color-success)' : 'var(--color-red)';

  const ringNode = (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={safeTotal}
      aria-valuetext={`${clamped} of ${safeTotal} classes`}
      data-motion="M-class-tick"
      data-reduced={reduceMotion ? 'true' : 'false'}
      className="relative inline-flex items-center justify-center"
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
                  stroke="var(--color-border)"
                  strokeWidth={spec.stroke}
                  strokeLinecap="round"
                />
                <AnimatePresence initial={false}>
                  {filled &&
                    (reduceMotion ? (
                      <path
                        key="seg-reduced"
                        d={d}
                        stroke={arcColor}
                        strokeWidth={spec.stroke}
                        strokeLinecap="round"
                      />
                    ) : (
                      <m.path
                        key="seg-animated"
                        d={d}
                        stroke={arcColor}
                        strokeWidth={spec.stroke}
                        strokeLinecap="round"
                        initial={{
                          pathLength: lastDirection === 'up' && i === clamped - 1 ? 0 : 1,
                          opacity: 1,
                        }}
                        animate={{ pathLength: 1, opacity: 1, transition: ringChange }}
                        exit={{ pathLength: 0, opacity: 0, transition: listItemIn }}
                      />
                    ))}
                </AnimatePresence>
              </g>
            );
          })
        ) : (
          <>
            <circle cx={cx} cy={cy} r={r} stroke="var(--color-border)" strokeWidth={spec.stroke} />
            {reduceMotion ? (
              <circle
                cx={cx}
                cy={cy}
                r={r}
                stroke={arcColor}
                strokeWidth={spec.stroke}
                strokeLinecap="round"
                strokeOpacity={clamped > 0 ? 1 : 0}
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - fraction)}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            ) : (
              <m.circle
                cx={cx}
                cy={cy}
                r={r}
                stroke={arcColor}
                strokeWidth={spec.stroke}
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{
                  strokeDashoffset: circumference * (1 - fraction),
                  strokeOpacity: clamped > 0 ? 1 : 0,
                }}
                animate={{
                  strokeDashoffset: circumference * (1 - fraction),
                  strokeOpacity: clamped > 0 ? 1 : 0,
                }}
                transition={ringChange}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            )}
          </>
        )}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
        <Counter
          value={clamped}
          direction={lastDirection ?? 'up'}
          className={`${spec.numClass} text-text`}
        />
        <span className={`tabular mt-0.5 font-medium leading-none text-text-muted ${spec.subClass}`}>
          / {total}
        </span>
      </div>
    </div>
  );

  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className ?? ''}`}>
      <CourseComplete
        active={courseDoneActive}
        alreadyComplete={alreadyComplete}
        onCompleteToast={onCourseCompleteToast}
        sizePx={spec.px}
        strokeWidth={spec.stroke}
      >
        {ringNode}
      </CourseComplete>

      {(hoursLabel || remainingLabel) && (
        <div className="relative min-h-[38px] min-w-[140px] text-center">
          <AnimatePresence initial={false}>
            <m.div
              key={`${hoursLabel ?? ''}|${remainingLabel ?? ''}`}
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{
                opacity: 1,
                transition: reduceMotion
                  ? { duration: 0 }
                  : { delay: ms.fast, duration: ms.fast, ease: standardEase },
              }}
              exit={
                reduceMotion
                  ? undefined
                  : { opacity: 0, transition: { duration: ms.fast, ease: exitEase } }
              }
              className="tabular absolute inset-x-0 top-0 space-y-0.5 text-[13px] leading-[1.35] text-text-secondary"
            >
              {hoursLabel && <p className="font-semibold text-text">{hoursLabel}</p>}
              {remainingLabel && <p className="text-text-muted">{remainingLabel}</p>}
            </m.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
