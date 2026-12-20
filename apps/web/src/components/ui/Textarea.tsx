import {
  forwardRef,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { cn } from './cn';
import { FieldWrapper } from './FieldWrapper';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  help?: ReactNode;
  error?: string;
  onPageBg?: boolean;
  variant?: 'default' | 'ml';
  /** Called on Ctrl+Enter or Cmd+Enter (defaults to submitting the enclosing form). */
  onCtrlEnter?: () => void;
  wrapperClassName?: string;
}

/**
 * CMP-Textarea (docs/07 §5.2).
 * Auto-grows 3→8 lines (8→16 for `ml`), character counter when maxLength is set,
 * lazy-loads Noto Sans Malayalam for `variant="ml"`, and supports Ctrl+Enter submit.
 */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    id,
    label,
    required,
    help,
    error,
    onPageBg,
    variant = 'default',
    maxLength,
    value,
    defaultValue,
    onChange,
    onKeyDown,
    onCtrlEnter,
    disabled,
    readOnly,
    className,
    wrapperClassName,
    rows,
    ...props
  },
  forwardedRef,
) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const [uncontrolledLen, setUncontrolledLen] = useState<number>(() =>
    defaultValue !== undefined ? String(defaultValue).length : 0,
  );
  const isMl = variant === 'ml';
  const minLines = rows ?? (isMl ? 8 : 3);
  const maxLines = isMl ? 16 : 8;

  const setRefs = useCallback(
    (node: HTMLTextAreaElement | null) => {
      internalRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef],
  );

  // Keep Noto Sans Malayalam out of the main CSS bundle (docs/08 §5).
  useEffect(() => {
    if (!isMl) return;
    void import('../../styles/malayalam-font.css');
  }, [isMl]);

  const resize = useCallback(() => {
    const el = internalRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const computed = window.getComputedStyle(el);
    const lineHeight = Number.parseFloat(computed.lineHeight) || (isMl ? 23.8 : 21);
    const paddingY =
      (Number.parseFloat(computed.paddingTop) || 0) +
      (Number.parseFloat(computed.paddingBottom) || 0);
    const minH = Math.ceil(minLines * lineHeight + paddingY);
    const maxH = Math.ceil(maxLines * lineHeight + paddingY);
    const next = Math.min(Math.max(el.scrollHeight, minH), maxH);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > maxH ? 'auto' : 'hidden';
  }, [isMl, minLines, maxLines]);

  useEffect(() => {
    resize();
  }, [value, resize]);

  const currentLength = value !== undefined ? String(value).length : uncontrolledLen;

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (onCtrlEnter) {
        onCtrlEnter();
      } else {
        e.currentTarget.form?.requestSubmit();
      }
    }
    onKeyDown?.(e);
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
        <div>
          <textarea
            ref={setRefs}
            id={inputId}
            rows={minLines}
            maxLength={maxLength}
            value={value}
            defaultValue={defaultValue}
            disabled={disabled}
            readOnly={readOnly}
            lang={isMl ? 'ml' : undefined}
            aria-invalid={hasError || undefined}
            aria-required={required || undefined}
            aria-describedby={describedBy}
            onChange={(e) => {
              if (value === undefined) {
                setUncontrolledLen(e.target.value.length);
              }
              onChange?.(e);
              resize();
            }}
            onKeyDown={handleKeyDown}
            className={cn(
              'ui-transition-colors block w-full resize-none rounded-sm border border-border-strong bg-surface px-3 py-2.5 text-[16px] text-text outline-none placeholder:text-text-subtle disabled:cursor-not-allowed disabled:bg-muted disabled:text-text-subtle md:text-[14px]',
              isMl ? 'font-ml leading-[1.7]' : 'leading-[1.5]',
              hasError ? 'ui-field-error' : !disabled && !readOnly && 'ui-field-focus',
              readOnly && !disabled && 'bg-subtle',
              className,
            )}
            {...props}
          />
          {maxLength !== undefined && (
            <p
              className={cn(
                'tabular mt-1 text-right text-[12px] leading-[1.4]',
                onPageBg ? 'text-text-secondary' : 'text-text-muted',
              )}
            >
              {currentLength.toLocaleString('en-IN')} / {maxLength.toLocaleString('en-IN')}
            </p>
          )}
        </div>
      )}
    </FieldWrapper>
  );
});
