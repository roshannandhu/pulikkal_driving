import * as Popover from '@radix-ui/react-popover';
import { Command } from 'cmdk';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import {
  forwardRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { FieldWrapper } from './FieldWrapper';
import { useIsPhone } from './use-is-phone';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface NativeSelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children' | 'onChange'> {
  variant?: 'native';
  label?: ReactNode;
  help?: ReactNode;
  error?: string;
  onPageBg?: boolean;
  options: SelectOption[];
  placeholder?: string;
  value?: string;
  onChange?: (value: string) => void;
  wrapperClassName?: string;
}

export interface SearchSelectProps {
  variant: 'search';
  id?: string;
  name?: string;
  label?: ReactNode;
  required?: boolean;
  help?: ReactNode;
  error?: string;
  onPageBg?: boolean;
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  minChars?: number;
  loading?: boolean;
  options: SelectOption[];
  value?: string;
  onChange?: (value: string) => void;
  /** Controlled search query (for server-side search such as EP-DASH-04). */
  searchValue?: string;
  onSearchChange?: (query: string) => void;
  wrapperClassName?: string;
}

export type SelectProps = NativeSelectProps | SearchSelectProps;

function SearchPanelContent({
  listId,
  options,
  value,
  query,
  onQueryChange,
  onSelect,
  searchPlaceholder,
  emptyText,
  minChars,
  loading,
  isPhone,
  onClose,
}: {
  listId: string;
  options: SelectOption[];
  value?: string;
  query: string;
  onQueryChange: (q: string) => void;
  onSelect: (val: string) => void;
  searchPlaceholder: string;
  emptyText: string;
  minChars: number;
  loading: boolean;
  isPhone: boolean;
  onClose: () => void;
}) {
  const belowMin = minChars > 0 && query.trim().length < minChars;

  return (
    <Command
      className="flex h-full flex-col bg-surface text-text"
      shouldFilter={minChars === 0}
      label={searchPlaceholder}
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
        <Command.Input
          autoFocus
          value={query}
          onValueChange={onQueryChange}
          placeholder={searchPlaceholder}
          className="ui-input-inner min-w-0 flex-1 bg-transparent py-1 text-[16px] text-text outline-none placeholder:text-text-subtle md:text-[14px]"
        />
        {isPhone && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            title="Close search"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-text-secondary hover:bg-muted"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
      <Command.List
        id={listId}
        className={cn('overflow-y-auto p-1.5', isPhone ? 'flex-1' : 'max-h-60')}
      >
        {loading ? (
          <p className="px-3 py-4 text-center text-[13px] text-text-muted">Searching…</p>
        ) : belowMin ? (
          <p className="px-3 py-4 text-center text-[13px] text-text-muted">
            Type at least {minChars} characters to search.
          </p>
        ) : (
          <>
            <Command.Empty className="px-3 py-4 text-center text-[13px] text-text-muted">
              {emptyText}
            </Command.Empty>
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <Command.Item
                  key={opt.value}
                  value={`${opt.label} ${opt.description ?? ''} ${opt.value}`}
                  disabled={opt.disabled}
                  onSelect={() => onSelect(opt.value)}
                  className={cn(
                    'flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-sm px-3 py-2 text-[14px] text-text outline-none data-[selected=true]:bg-muted data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-50 md:min-h-[36px]',
                    selected && 'font-semibold',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{opt.label}</span>
                    {opt.description && (
                      <span className="block truncate text-[12px] font-normal text-text-secondary">
                        {opt.description}
                      </span>
                    )}
                  </span>
                  {selected && <Check className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />}
                </Command.Item>
              );
            })}
          </>
        )}
      </Command.List>
    </Command>
  );
}

function PhoneSearchSheet({
  label,
  listId,
  options,
  value,
  query,
  onQueryChange,
  onSelect,
  searchPlaceholder,
  emptyText,
  minChars,
  loading,
  onClose,
}: {
  label: string;
  listId: string;
  options: SelectOption[];
  value?: string;
  query: string;
  onQueryChange: (q: string) => void;
  onSelect: (val: string) => void;
  searchPlaceholder: string;
  emptyText: string;
  minChars: number;
  loading: boolean;
  onClose: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);

  // Lock body scroll while sheet is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  function handleKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Tab' && sheetRef.current) {
      const focusable = Array.from(
        sheetRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  return createPortal(
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-(--z-dialog) flex flex-col bg-surface"
      onKeyDown={handleKeyDown}
    >
      <SearchPanelContent
        listId={listId}
        options={options}
        value={value}
        query={query}
        onQueryChange={onQueryChange}
        onSelect={onSelect}
        searchPlaceholder={searchPlaceholder}
        emptyText={emptyText}
        minChars={minChars}
        loading={loading}
        isPhone
        onClose={onClose}
      />
    </div>,
    document.body,
  );
}

/**
 * CMP-Select (docs/07 §5.2).
 * Default is a styled native <select>. Variant `search` uses Radix Popover + cmdk
 * and portals to a full-height focus-trapped sheet on phones.
 */
export const Select = forwardRef<HTMLSelectElement | HTMLButtonElement, SelectProps>(
  function Select(props, forwardedRef) {
    const isPhone = useIsPhone();
    const listId = useId();
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const [open, setOpen] = useState(false);
    const [internalQuery, setInternalQuery] = useState('');

    function setButtonRef(node: HTMLButtonElement | null) {
      triggerRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        (forwardedRef as React.MutableRefObject<HTMLButtonElement | null>).current = node;
      }
    }

    if (props.variant === 'search') {
      const {
        id,
        name,
        label,
        required,
        help,
        error,
        onPageBg,
        disabled,
        placeholder = 'Select…',
        searchPlaceholder = 'Search…',
        emptyText = 'No matches found.',
        minChars = 0,
        loading = false,
        options,
        value,
        onChange,
        searchValue,
        onSearchChange,
        wrapperClassName,
      } = props;

      const query = searchValue ?? internalQuery;
      const setQuery = (q: string) => {
        if (onSearchChange) {
          onSearchChange(q);
        } else {
          setInternalQuery(q);
        }
      };

      const selectedOption = options.find((opt) => opt.value === value);

      const closePanel = (restoreFocus: boolean) => {
        setOpen(false);
        if (!onSearchChange) {
          setInternalQuery('');
        }
        if (restoreFocus) {
          triggerRef.current?.focus();
        }
      };

      const handleSelect = (val: string) => {
        onChange?.(val);
        closePanel(true);
      };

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
            <>
              {name && <input type="hidden" name={name} value={value ?? ''} />}
              {isPhone ? (
                <>
                  <button
                    ref={setButtonRef}
                    id={inputId}
                    type="button"
                    role="combobox"
                    aria-expanded={open}
                    aria-controls={open ? listId : undefined}
                    aria-haspopup="listbox"
                    aria-invalid={hasError || undefined}
                    aria-required={required || undefined}
                    aria-describedby={describedBy}
                    disabled={disabled}
                    onClick={() => setOpen(true)}
                    className={cn(
                      'ui-transition-colors flex h-12 w-full items-center justify-between gap-2 rounded-sm border border-border-strong bg-surface px-3 text-left text-[16px] text-text md:h-10 md:text-[14px]',
                      hasError ? 'ui-field-error' : !disabled && 'ui-field-focus',
                      disabled && 'cursor-not-allowed bg-muted text-text-subtle',
                    )}
                  >
                    <span
                      className={cn('min-w-0 truncate', !selectedOption && 'text-text-subtle')}
                    >
                      {selectedOption ? selectedOption.label : placeholder}
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                  </button>
                  {open && (
                    <PhoneSearchSheet
                      label={typeof label === 'string' ? label : searchPlaceholder}
                      listId={listId}
                      options={options}
                      value={value}
                      query={query}
                      onQueryChange={setQuery}
                      onSelect={handleSelect}
                      searchPlaceholder={searchPlaceholder}
                      emptyText={emptyText}
                      minChars={minChars}
                      loading={loading}
                      onClose={() => closePanel(true)}
                    />
                  )}
                </>
              ) : (
                <Popover.Root
                  open={open}
                  onOpenChange={(next) => {
                    if (next) {
                      setOpen(true);
                    } else {
                      closePanel(false);
                    }
                  }}
                >
                  <Popover.Trigger asChild>
                    <button
                      ref={setButtonRef}
                      id={inputId}
                      type="button"
                      role="combobox"
                      aria-expanded={open}
                      aria-controls={open ? listId : undefined}
                      aria-haspopup="listbox"
                      aria-invalid={hasError || undefined}
                      aria-required={required || undefined}
                      aria-describedby={describedBy}
                      disabled={disabled}
                      className={cn(
                        'ui-transition-colors flex h-12 w-full items-center justify-between gap-2 rounded-sm border border-border-strong bg-surface px-3 text-left text-[16px] text-text md:h-10 md:text-[14px]',
                        hasError ? 'ui-field-error' : !disabled && 'ui-field-focus',
                        disabled && 'cursor-not-allowed bg-muted text-text-subtle',
                      )}
                    >
                      <span
                        className={cn('min-w-0 truncate', !selectedOption && 'text-text-subtle')}
                      >
                        {selectedOption ? selectedOption.label : placeholder}
                      </span>
                      <ChevronDown
                        className="h-4 w-4 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      align="start"
                      sideOffset={4}
                      className="z-(--z-dropdown) w-(--radix-popover-trigger-width) overflow-hidden rounded-sm border border-border bg-surface shadow-md"
                    >
                      <SearchPanelContent
                        listId={listId}
                        options={options}
                        value={value}
                        query={query}
                        onQueryChange={setQuery}
                        onSelect={handleSelect}
                        searchPlaceholder={searchPlaceholder}
                        emptyText={emptyText}
                        minChars={minChars}
                        loading={loading}
                        isPhone={false}
                        onClose={() => closePanel(true)}
                      />
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              )}
            </>
          )}
        </FieldWrapper>
      );
    }

    const {
      id,
      label,
      required,
      help,
      error,
      onPageBg,
      options,
      placeholder,
      value,
      onChange,
      disabled,
      className,
      wrapperClassName,
      ...rest
    } = props;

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
          <div className="relative">
            <select
              ref={forwardedRef as React.Ref<HTMLSelectElement>}
              id={inputId}
              value={value}
              disabled={disabled}
              aria-invalid={hasError || undefined}
              aria-required={required || undefined}
              aria-describedby={describedBy}
              onChange={(e) => onChange?.(e.target.value)}
              className={cn(
                'ui-transition-colors ui-select-native h-12 w-full rounded-sm border border-border-strong bg-surface py-0 pl-3 pr-9 text-[16px] leading-normal text-text outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-text-subtle md:h-10 md:text-[14px]',
                hasError ? 'ui-field-error' : !disabled && 'ui-field-focus',
                placeholder && !value && 'text-text-subtle',
                className,
              )}
              {...rest}
            >
              {placeholder && (
                <option value="" disabled={required}>
                  {placeholder}
                </option>
              )}
              {options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
          </div>
        )}
      </FieldWrapper>
    );
  },
);
