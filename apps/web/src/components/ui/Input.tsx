import { X } from 'lucide-react';
import { type InputHTMLAttributes, type ReactNode, forwardRef } from 'react';
import { cn } from './cn';
import { FieldWrapper } from './FieldWrapper';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: ReactNode;
  help?: ReactNode;
  error?: string;
  onPageBg?: boolean;
  leadingIcon?: ReactNode;
  prefix?: ReactNode;
  clearable?: boolean;
  onClear?: () => void;
  wrapperClassName?: string;
  controlClassName?: string;
}

/**
 * CMP-Input (docs/07 §5.2 & §6).
 * Height 40 px desktop / 48 px phone, 16 px text on phones to prevent zoom,
 * optional leading icon/prefix and clear button, black focus ring, red error ring.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    required,
    help,
    error,
    onPageBg,
    leadingIcon,
    prefix,
    clearable = false,
    onClear,
    disabled,
    readOnly,
    value,
    className,
    wrapperClassName,
    controlClassName,
    type = 'text',
    ...props
  },
  ref,
) {
  const showClear =
    clearable && !disabled && !readOnly && value !== undefined && String(value).length > 0;

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      help={help}
      error={error}
      onPageBg={onPageBg}
      className={wrapperClassName}
    >
      {({ inputId, describedBy, hasError }) => (
        <div
          className={cn(
            'ui-transition-colors flex h-12 items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 md:h-10',
            hasError ? 'ui-field-error' : !disabled && !readOnly && 'ui-field-focus',
            disabled && 'cursor-not-allowed bg-muted text-text-subtle',
            readOnly && !disabled && 'bg-subtle',
            controlClassName,
          )}
        >
          {leadingIcon && (
            <span
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-text-muted"
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          )}
          {prefix !== undefined && prefix !== null && (
            <span
              className={cn(
                'shrink-0 select-none text-[16px] font-medium md:text-[14px]',
                disabled ? 'text-text-subtle' : 'text-text-secondary',
              )}
            >
              {prefix}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            type={type}
            value={value}
            disabled={disabled}
            readOnly={readOnly}
            aria-invalid={hasError || undefined}
            aria-required={required || undefined}
            aria-describedby={describedBy}
            className={cn(
              'ui-input-inner h-full min-w-0 flex-1 bg-transparent text-[16px] leading-[1.4] text-text outline-none placeholder:text-text-subtle disabled:cursor-not-allowed disabled:text-text-subtle md:text-[14px]',
              className,
            )}
            {...props}
          />
          {showClear && (
            <button
              type="button"
              aria-label="Clear"
              title="Clear"
              onClick={onClear}
              className="relative -mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-text-muted hover:bg-muted hover:text-text before:absolute before:-inset-2 before:content-[''] md:before:hidden"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </FieldWrapper>
  );
});
