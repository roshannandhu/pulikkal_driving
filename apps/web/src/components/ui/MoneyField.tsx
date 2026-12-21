import { formatINR, toPaise } from '@pulikkal/shared/money';
import { type FocusEvent, forwardRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { Badge } from './Badge';
import { cn } from './cn';
import { Input } from './Input';

export interface MoneyChip {
  label: string;
  paise: number;
}

export interface MoneyFieldProps {
  id?: string;
  name?: string;
  label?: ReactNode;
  required?: boolean;
  /** Helper line under the field (e.g. "Balance ₹5,000"). */
  help?: ReactNode;
  error?: string;
  onPageBg?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  'aria-label'?: string;
  /** Integer paise value, or null when empty/invalid. */
  value: number | null;
  onChange: (paise: number | null) => void;
  /** Optional balance in integer paise to generate quick-fill chips. */
  balancePaise?: number;
  showFullBalanceChip?: boolean;
  showHalfBalanceChip?: boolean;
  chips?: MoneyChip[];
  className?: string;
  wrapperClassName?: string;
  onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
}

function formatDisplay(paise: number | null): string {
  if (paise === null || !Number.isSafeInteger(paise)) return '';
  return formatINR(paise, { showSymbol: false });
}

/**
 * CMP-MoneyField (docs/07 §5.2).
 * Shows `₹` prefix, formats with Indian grouping on blur, converts typed rupees to integer paise
 * ONCE via `toPaise` from `@pulikkal/shared/money`, and never uses floating-point arithmetic.
 */
export const MoneyField = forwardRef<HTMLInputElement, MoneyFieldProps>(function MoneyField(
  {
    id,
    name,
    label,
    required,
    help,
    error,
    onPageBg,
    disabled,
    readOnly,
    placeholder = '0',
    'aria-label': ariaLabel,
    value,
    onChange,
    balancePaise,
    showFullBalanceChip = false,
    showHalfBalanceChip = false,
    chips,
    className,
    wrapperClassName,
    onBlur,
  },
  ref,
) {
  const [text, setText] = useState<string>(() => formatDisplay(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(formatDisplay(value));
    }
  }, [value]);

  const resolvedChips: MoneyChip[] = [...(chips ?? [])];
  if (balancePaise !== undefined && balancePaise > 0) {
    if (showFullBalanceChip) {
      resolvedChips.push({ label: 'Full balance', paise: balancePaise });
    }
    if (showHalfBalanceChip && balancePaise >= 200) {
      resolvedChips.push({ label: 'Half of balance', paise: Math.trunc(balancePaise / 2) });
    }
  }

  function handleTextChange(raw: string) {
    setText(raw);
    if (raw.trim() === '') {
      onChange(null);
      return;
    }
    const parsed = toPaise(raw);
    onChange(parsed);
  }

  function handleFocus() {
    focusedRef.current = true;
  }

  function handleBlur(e: FocusEvent<HTMLInputElement>) {
    focusedRef.current = false;
    const parsed = text.trim() === '' ? null : toPaise(text);
    if (parsed !== value) {
      onChange(parsed);
    }
    if (parsed !== null) {
      setText(formatDisplay(parsed));
    }
    onBlur?.(e);
  }

  function handleChipClick(paise: number) {
    onChange(paise);
    setText(formatDisplay(paise));
  }

  return (
    <div className={wrapperClassName}>
      {name && <input type="hidden" name={name} value={value ?? ''} />}
      <Input
        ref={ref}
        id={id}
        label={label}
        required={required}
        help={help}
        error={error}
        onPageBg={onPageBg}
        disabled={disabled}
        readOnly={readOnly}
        type="text"
        inputMode="decimal"
        prefix="₹"
        placeholder={placeholder}
        aria-label={ariaLabel}
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn('tabular', className)}
      />
      {resolvedChips.length > 0 && !disabled && !readOnly && (
        <div className="mt-2 flex flex-wrap gap-2">
          {resolvedChips.map((chip) => (
            <Badge
              key={chip.label}
              variant="chip"
              tone="neutral"
              active={value === chip.paise}
              onClick={() => handleChipClick(chip.paise)}
            >
              {chip.label}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
});
