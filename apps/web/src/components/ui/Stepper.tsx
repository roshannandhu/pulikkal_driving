import { Check, X } from 'lucide-react';
import { cn } from './cn';
import { LaneDivider } from './LaneDivider';
import { ProgressBar } from './ProgressBar';
import { useIsPhone } from './use-is-phone';

export interface StepItem {
  id: string;
  label: string;
  failed?: boolean;
}

export interface StepperProps {
  steps: StepItem[];
  /** Zero-based index of the current step. */
  currentIndex: number;
  /** `steps`: wizard steps (collapses to 1 line + bar on phones). `status`: read-only progress list. */
  variant?: 'steps' | 'status';
  className?: string;
}

/**
 * CMP-Stepper (docs/07 §5.4).
 * 28 px numbered circles joined by lane-stripe connectors inside `<li>` items (valid `<ol>`).
 * Collapses to "Step X of N · Label" over CMP-ProgressBar on phones for `variant="steps"`.
 * `variant="status"` is a vertical list until its own container is 640 px wide (seven labels need that
 * room), then a row; so a narrow card on a wide screen keeps the list.
 */
export function Stepper({ steps, currentIndex, variant = 'steps', className }: StepperProps) {
  const isPhone = useIsPhone();
  const safeIndex = Math.min(Math.max(currentIndex, 0), Math.max(steps.length - 1, 0));
  const currentStep = steps[safeIndex];

  if (variant === 'steps' && isPhone && currentStep) {
    return (
      <div className={cn('space-y-2', className)} aria-label="Progress">
        <p className="tabular text-[13px] font-semibold text-text">
          Step {safeIndex + 1} of {steps.length} · {currentStep.label}
        </p>
        <ProgressBar
          value={safeIndex + 1}
          max={steps.length}
          label={`Step ${safeIndex + 1} of ${steps.length}`}
        />
      </div>
    );
  }

  const status = variant === 'status';
  const list = (
    <ol
      aria-label={status ? 'Status progress' : 'Steps'}
      className={cn(
        status
          ? 'flex flex-col gap-3 @[640px]:flex-row @[640px]:items-start @[640px]:gap-0'
          : 'flex items-start',
        className,
      )}
    >
      {steps.map((step, index) => {
        const isDone = index < safeIndex;
        const isCurrent = index === safeIndex;
        const isFailed = Boolean(step.failed && isCurrent);
        const isLast = index === steps.length - 1;

        return (
          <li
            key={step.id}
            aria-current={isCurrent ? 'step' : undefined}
            className="flex flex-1 items-start"
          >
            <div
              className={cn(
                'flex flex-1 shrink-0 items-center gap-2.5',
                status
                  ? '@[640px]:flex-col @[640px]:items-center @[640px]:gap-1.5'
                  : 'md:flex-col md:items-center md:gap-1.5',
              )}
            >
              <span
                className={cn(
                  'tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold leading-none',
                  isDone && 'bg-black text-white',
                  isCurrent && !isFailed && 'bg-red text-white',
                  isFailed && 'border border-red bg-red-soft text-danger-text',
                  !isDone && !isCurrent && 'border border-border-strong bg-surface text-text-secondary',
                )}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                ) : isFailed ? (
                  <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={cn(
                  'text-[12px] leading-[1.3]',
                  status ? '@[640px]:text-center' : 'md:text-center',
                  isCurrent
                    ? 'font-semibold text-text'
                    : isDone
                      ? 'font-medium text-text-secondary'
                      : 'text-text-secondary',
                )}
              >
                {step.label}
              </span>
            </div>
            {!isLast && (
              <div
                className={cn(
                  'hidden flex-1 pt-[13px]',
                  status ? '@[640px]:block' : 'md:block',
                )}
                aria-hidden="true"
              >
                <LaneDivider />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );

  return status ? <div className="@container">{list}</div> : list;
}
