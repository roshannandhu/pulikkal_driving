import { ChevronDown } from 'lucide-react';
import { forwardRef, type ReactNode, type Ref } from 'react';
import { cn } from './cn';
import { FieldWrapper } from './FieldWrapper';

const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
] as const;

export interface DateFieldProps {
  id?: string;
  name?: string;
  variant?: 'date' | 'month' | 'time';
  label?: ReactNode;
  required?: boolean;
  help?: ReactNode;
  error?: string;
  onPageBg?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
  /** Year bounds for variant="month" (defaults to current year ± 5). */
  minYear?: number;
  maxYear?: number;
  className?: string;
  wrapperClassName?: string;
}

/**
 * CMP-DateField (docs/07 §5.2).
 * Native date (`YYYY-MM-DD`), native time (`HH:MM`), or `month` variant as two native selects (`YYYY-MM`).
 */
export const DateField = forwardRef<HTMLInputElement | HTMLSelectElement, DateFieldProps>(
  function DateField(
    {
      id,
      name,
      variant = 'date',
      label,
      required,
      help,
      error,
      onPageBg,
      disabled,
      readOnly,
      value = '',
      onChange,
      min,
      max,
      minYear,
      maxYear,
      className,
      wrapperClassName,
    },
    ref,
  ) {
    const baseLabel = typeof label === 'string' ? label : 'Period';

    if (variant === 'month') {
      const currentYear = new Date().getFullYear();
      const startYear = minYear ?? currentYear - 5;
      const endYear = maxYear ?? currentYear + 5;
      const years: number[] = [];
      for (let y = startYear; y <= endYear; y += 1) {
        years.push(y);
      }

      const [rawYear, rawMonth] = value ? value.split('-') : [];
      const selectedYear = rawYear || String(currentYear);
      const selectedMonth = rawMonth || '01';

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
            <div className={cn('grid grid-cols-2 gap-2', className)}>
              {name && <input type="hidden" name={name} value={value} />}
              <div className="relative">
                <select
                  ref={ref as Ref<HTMLSelectElement>}
                  id={inputId}
                  aria-label={`${baseLabel} month`}
                  aria-invalid={hasError || undefined}
                  aria-required={required || undefined}
                  aria-describedby={describedBy}
                  disabled={disabled || readOnly}
                  value={selectedMonth}
                  onChange={(e) => onChange?.(`${selectedYear}-${e.target.value}`)}
                  className={cn(
                    'ui-transition-colors ui-select-native h-12 w-full rounded-sm border border-border-strong bg-surface py-0 pl-3 pr-8 text-[16px] leading-normal text-text outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-text-subtle md:h-10 md:text-[14px]',
                    hasError ? 'ui-field-error' : !disabled && !readOnly && 'ui-field-focus',
                    readOnly && !disabled && 'bg-subtle',
                  )}
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
              </div>
              <div className="relative">
                <select
                  aria-label={`${baseLabel} year`}
                  aria-invalid={hasError || undefined}
                  aria-required={required || undefined}
                  aria-describedby={describedBy}
                  disabled={disabled || readOnly}
                  value={selectedYear}
                  onChange={(e) => onChange?.(`${e.target.value}-${selectedMonth}`)}
                  className={cn(
                    'ui-transition-colors ui-select-native tabular h-12 w-full rounded-sm border border-border-strong bg-surface py-0 pl-3 pr-8 text-[16px] leading-normal text-text outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-text-subtle md:h-10 md:text-[14px]',
                    hasError ? 'ui-field-error' : !disabled && !readOnly && 'ui-field-focus',
                    readOnly && !disabled && 'bg-subtle',
                  )}
                >
                  {years.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
              </div>
            </div>
          )}
        </FieldWrapper>
      );
    }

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
          <input
            ref={ref as Ref<HTMLInputElement>}
            id={inputId}
            name={name}
            type={variant}
            value={value}
            min={min}
            max={max}
            disabled={disabled}
            readOnly={readOnly}
            aria-invalid={hasError || undefined}
            aria-required={required || undefined}
            aria-describedby={describedBy}
            onChange={(e) => onChange?.(e.target.value)}
            className={cn(
              'ui-transition-colors tabular h-12 w-full rounded-sm border border-border-strong bg-surface px-3 text-[16px] leading-[1.4] text-text outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-text-subtle md:h-10 md:text-[14px]',
              hasError ? 'ui-field-error' : !disabled && !readOnly && 'ui-field-focus',
              readOnly && !disabled && 'bg-subtle',
              className,
            )}
          />
        )}
      </FieldWrapper>
    );
  },
);
