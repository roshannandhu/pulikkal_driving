import { cleanIndianPhone } from '@pulikkal/shared/phone';
import { type FocusEvent, forwardRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { Input } from './Input';

export interface PhoneFieldProps {
  id?: string;
  name?: string;
  label?: ReactNode;
  required?: boolean;
  help?: ReactNode;
  error?: string;
  onPageBg?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  wrapperClassName?: string;
  onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
}

function formatTenDigits(raw: string): string {
  const clean = cleanIndianPhone(raw);
  if (clean.length === 10) {
    return `${clean.slice(0, 5)} ${clean.slice(5)}`;
  }
  return raw;
}

/**
 * CMP-PhoneField (docs/07 §5.2, rule BR-STU-03).
 * Prefix `+91`, numeric keypad on phones, cleans and formats as `98470 55000` on blur.
 */
export const PhoneField = forwardRef<HTMLInputElement, PhoneFieldProps>(function PhoneField(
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
    placeholder = '98470 55000',
    value,
    onChange,
    wrapperClassName,
    onBlur,
  },
  ref,
) {
  const [display, setDisplay] = useState<string>(() => formatTenDigits(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDisplay(formatTenDigits(value));
    }
  }, [value]);

  function handleBlur(e: FocusEvent<HTMLInputElement>) {
    focusedRef.current = false;
    const cleaned = cleanIndianPhone(display);
    if (cleaned !== value) {
      onChange(cleaned);
    }
    setDisplay(cleaned.length === 10 ? `${cleaned.slice(0, 5)} ${cleaned.slice(5)}` : cleaned);
    onBlur?.(e);
  }

  return (
    <Input
      ref={ref}
      id={id}
      name={name}
      label={label}
      required={required}
      help={help}
      error={error}
      onPageBg={onPageBg}
      disabled={disabled}
      readOnly={readOnly}
      type="tel"
      inputMode="numeric"
      prefix="+91"
      placeholder={placeholder}
      value={display}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        setDisplay(e.target.value);
        onChange(e.target.value);
      }}
      onBlur={handleBlur}
      wrapperClassName={wrapperClassName}
      className="tabular"
    />
  );
});
