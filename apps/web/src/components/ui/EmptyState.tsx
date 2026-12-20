import { type ReactNode } from 'react';
import { Button } from './Button';
import { cn } from './cn';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: ReactNode;
}

export interface EmptyStateProps {
  icon: ReactNode;
  message: string;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
}

/**
 * CMP-EmptyState (docs/07 §5.3 & §9).
 * Centred 40 px icon in textSubtle, one sentence in textSecondary, at most two buttons.
 */
export function EmptyState({
  icon,
  message,
  primaryAction,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-5 py-10 text-center',
        className,
      )}
    >
      <span
        className="mb-3 inline-flex h-10 w-10 items-center justify-center text-text-subtle [&>svg]:h-10 [&>svg]:w-10"
        aria-hidden="true"
      >
        {icon}
      </span>
      <p className="max-w-md text-[14px] leading-[1.5] text-text-secondary">{message}</p>
      {(primaryAction || secondaryAction) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {primaryAction && (
            <Button variant="primary" icon={primaryAction.icon} onClick={primaryAction.onClick}>
              {primaryAction.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant="secondary"
              icon={secondaryAction.icon}
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
