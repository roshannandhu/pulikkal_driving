import { formatINR } from '@pulikkal/shared/money';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode } from 'react';
import { CountUp } from './CountUp';
import { useReduceMotion } from './MotionProvider';
import { countUpAction, exitEase, MOTION_CONSTANTS, ms, standardEase } from './transitions';

export interface PaymentSavedProps {
  /** Flip to true after EP-PAY-02 succeeds. */
  saved: boolean;
  /** Form shown while `saved` is false. */
  form: ReactNode;
  receiptNo: string;
  amountPaise: number;
  oldPaidPaise: number;
  newPaidPaise: number;
  oldBalancePaise: number;
  newBalancePaise: number;
  totalFeePaise: number;
  /** Status line (e.g. WhatsApp queued message from docs/09 SCR-PAYMENT-FORM). */
  messageLine?: ReactNode;
  /** Buttons under the receipt card ("Print receipt", "Record another", "Done"). */
  actions?: ReactNode;
  className?: string;
}

/**
 * M-payment-saved (docs/08 §4.3):
 * Overlapping transitions anchored at t = 0 (no mode="wait" drift):
 * - 0 to 150 ms: form fades out.
 * - 100 to 400 ms: receipt card rises (y 16 → 0, opacity 0 → 1).
 * - 300 to 500 ms: receipt number stamps in (scale 1.15 → 1, opacity 0 → 1).
 * - 300 to 750 ms: Paid and Balance count from old to new; fee bar scales oldRatio → newRatio.
 * - 450 ms: messageLine fades in.
 * No confetti, sparks, or sound. Reduced motion shows final state immediately.
 */
export function PaymentSaved({
  saved,
  form,
  receiptNo,
  amountPaise,
  oldPaidPaise,
  newPaidPaise,
  oldBalancePaise,
  newBalancePaise,
  totalFeePaise,
  messageLine,
  actions,
  className,
}: PaymentSavedProps) {
  const { reduceMotion } = useReduceMotion();
  const safeTotal = totalFeePaise > 0 ? totalFeePaise : 1;
  const oldRatio = Math.min(Math.max(oldPaidPaise / safeTotal, 0), 1);
  const newRatio = Math.min(Math.max(newPaidPaise / safeTotal, 0), 1);
  const isPaidFull = newRatio >= 1;

  return (
    <div
      data-motion="M-payment-saved"
      data-saved={saved ? 'true' : 'false'}
      data-reduced={reduceMotion ? 'true' : 'false'}
      className={`relative ${className ?? ''}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {!saved ? (
          <motion.div
            key="payment-form"
            initial={reduceMotion ? false : { opacity: 1 }}
            exit={
              reduceMotion
                ? undefined
                : { opacity: 0, transition: { duration: ms.fast, ease: exitEase } }
            }
          >
            {form}
          </motion.div>
        ) : (
          <motion.div
            key="payment-receipt"
            initial={reduceMotion ? false : { opacity: 0, y: MOTION_CONSTANTS.cardRisePx }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : {
                    delay: MOTION_CONSTANTS.receiptEnterDelayS,
                    duration: ms.slow,
                    ease: standardEase,
                  }
            }
            className="space-y-4 rounded-md border border-border bg-surface p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-success-text">
                  Payment saved
                </p>
                <p className="tabular mt-1 font-display text-[28px] font-bold leading-none text-text">
                  {formatINR(amountPaise)}
                </p>
              </div>
              <motion.span
                initial={reduceMotion ? false : { scale: 1.15, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { delay: ms.slow, duration: ms.base, ease: standardEase }
                }
                className="tabular inline-flex items-center rounded-sm border border-border-strong bg-subtle px-2.5 py-1 text-[13px] font-bold text-text"
              >
                {receiptNo}
              </motion.span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[12px] font-semibold text-text-muted">Paid</p>
                <p className="tabular mt-0.5 text-[16px] font-bold text-text">
                  <CountUp
                    from={oldPaidPaise}
                    to={newPaidPaise}
                    roundTo={100}
                    delayMs={reduceMotion ? 0 : Math.round(ms.slow * 1000)}
                    duration={countUpAction.duration}
                    formatter={(v) => formatINR(v)}
                  />
                </p>
              </div>
              <div className="text-right">
                <p className="text-[12px] font-semibold text-text-muted">Balance</p>
                <p
                  className={`tabular mt-0.5 text-[16px] font-bold ${
                    newBalancePaise > 0 ? 'text-danger-text' : 'text-success-text'
                  }`}
                >
                  <CountUp
                    from={oldBalancePaise}
                    to={newBalancePaise}
                    roundTo={100}
                    delayMs={reduceMotion ? 0 : Math.round(ms.slow * 1000)}
                    duration={countUpAction.duration}
                    formatter={(v) => formatINR(v)}
                  />
                </p>
              </div>
            </div>

            <div
              role="progressbar"
              aria-label="Fee paid progress"
              aria-valuenow={newPaidPaise}
              aria-valuemin={0}
              aria-valuemax={safeTotal}
              aria-valuetext={`${formatINR(newPaidPaise)} of ${formatINR(safeTotal)} paid`}
              className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
            >
              <motion.div
                className={`h-full w-full origin-left rounded-full ${
                  isPaidFull ? 'bg-success' : 'bg-red'
                }`}
                initial={reduceMotion ? false : { scaleX: oldRatio }}
                animate={{ scaleX: newRatio }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { delay: ms.slow, duration: ms.emphasis, ease: standardEase }
                }
              />
            </div>

            {messageLine && (
              <motion.div
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { delay: ms.emphasis, duration: ms.fast, ease: standardEase }
                }
                className="text-[13px] leading-[1.45] text-text-secondary"
              >
                {messageLine}
              </motion.div>
            )}

            {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
