import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { AlertCircle, Check } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { cn } from './cn';

export interface CheckboxProps {
  id?: string;
  label: ReactNode;
  description?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  name?: string;
  className?: string;
}

/**
 * CMP-Checkbox (docs/07 §5.2).
 * Radix Checkbox, 18 px box, black when checked, whole row clickable, 44 px row height on phones.
 */
export function Checkbox({
  id,
  label,
  description,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  required,
  error,
  name,
  className,
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hasError = Boolean(error);

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label
        htmlFor={inputId}
        className={cn(
          'flex min-h-[44px] min-w-[44px] cursor-pointer items-center gap-2.5 select-none md:min-h-0 md:min-w-0',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <CheckboxPrimitive.Root
          id={inputId}
          name={name}
          checked={checked}
          defaultChecked={defaultChecked}
          onCheckedChange={(val) => onCheckedChange?.(val === true)}
          disabled={disabled}
          required={required}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
          className={cn(
            'ui-transition-colors flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border border-border-strong bg-surface text-white data-[state=checked]:border-black data-[state=checked]:bg-black',
            hasError && 'border-red',
          )}
        >
          <CheckboxPrimitive.Indicator className="flex items-center justify-center">
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
          </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
        <span className="text-[14px] leading-[1.4] text-text">
          {label}
          {required && (
            <span className="ml-0.5 text-red" aria-hidden="true">
              *
            </span>
          )}
          {description && (
            <span className="block text-[12px] text-text-muted">{description}</span>
          )}
        </span>
      </label>
      {hasError && (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1 text-[12px] leading-[1.4] text-danger-text"
        >
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
