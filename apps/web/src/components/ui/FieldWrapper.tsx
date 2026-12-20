import { AlertCircle } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { cn } from './cn';

export interface FieldWrapperMeta {
  inputId: string;
  describedBy: string | undefined;
  hasError: boolean;
}

export interface FieldWrapperProps {
  id?: string;
  label?: ReactNode;
  required?: boolean;
  help?: ReactNode;
  error?: string;
  className?: string;
  /** Use on light grey `bg` surfaces so muted help text keeps >= 4.5:1 contrast. */
  onPageBg?: boolean;
  children: (meta: FieldWrapperMeta) => ReactNode;
}

/**
 * Shared label, required asterisk, help text, and error line wrapper (docs/07 §6).
 */
export function FieldWrapper({
  id,
  label,
  required,
  help,
  error,
  className,
  onPageBg = false,
  children,
}: FieldWrapperProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const helpId = `${inputId}-help`;
  const hasError = Boolean(error);
  const describedBy = hasError ? errorId : help ? helpId : undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label !== undefined && label !== null && (
        <label htmlFor={inputId} className="text-[13px] font-semibold leading-[1.3] text-text">
          {label}
          {required && (
            <span className="ml-0.5 text-red" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children({ inputId, describedBy, hasError })}
      {hasError ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1 text-[12px] leading-[1.4] text-danger-text"
        >
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : help ? (
        <p
          id={helpId}
          className={cn(
            'text-[12px] leading-[1.4]',
            onPageBg ? 'text-text-secondary' : 'text-text-muted',
          )}
        >
          {help}
        </p>
      ) : null}
    </div>
  );
}
