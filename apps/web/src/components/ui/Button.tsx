import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { type HTMLMotionProps } from 'motion/react';
import * as m from 'motion/react-m';
import {
  type ButtonHTMLAttributes,
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { SuccessCheck } from '../motion/SuccessCheck';
import { MOTION_CONSTANTS, pressDown } from '../motion/transitions';
import { cn } from './cn';

const buttonVariants = cva(
  'ui-transition-colors inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm font-semibold leading-none disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-red text-white hover:bg-red-hover active:bg-red-pressed',
        dark: 'bg-black text-white hover:bg-black-hover active:bg-charcoal',
        secondary:
          'border border-border-strong bg-surface text-text hover:border-black hover:bg-subtle active:bg-muted',
        ghost: 'bg-transparent text-text-secondary hover:bg-muted hover:text-text active:bg-border',
        'danger-outline':
          'border border-red-border bg-surface text-danger-text hover:border-red hover:bg-red-soft active:bg-red-border',
        whatsapp:
          'bg-whatsapp-text text-white hover:bg-whatsapp-hover active:bg-whatsapp-pressed',
      },
      size: {
        sm: 'h-12 px-5 text-[15px] md:h-8 md:px-3 md:text-[13px]',
        md: 'h-12 px-5 text-[15px] md:h-10 md:px-4 md:text-[14px]',
        lg: 'h-12 px-5 text-[15px]',
      },
      compactOnPhone: {
        true: '',
        false: '',
      },
      fullWidth: {
        true: 'w-full',
        false: '',
      },
    },
    compoundVariants: [
      {
        size: 'sm',
        compactOnPhone: true,
        className:
          'relative h-8 px-3 text-[13px] before:absolute before:-inset-y-[7px] before:inset-x-0 before:content-[""] md:before:hidden',
      },
    ],
    defaultVariants: {
      variant: 'secondary',
      size: 'md',
      compactOnPhone: false,
      fullWidth: false,
    },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;
export type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>['size']>;

interface ButtonGroupContextValue {
  isBusy: boolean;
  setLoadingId: (id: string, isLoading: boolean) => void;
}

const ButtonGroupContext = createContext<ButtonGroupContextValue | null>(null);

export function useButtonGroup(): ButtonGroupContextValue | null {
  return useContext(ButtonGroupContext);
}

export interface ButtonGroupProps {
  children: ReactNode;
  /** Explicitly mark every button in the group busy/disabled. */
  busy?: boolean;
  className?: string;
}

/**
 * Groups buttons in a form or dialog footer so when one enters `loading`,
 * all sibling buttons are automatically disabled (docs/07 §5.1).
 */
export function ButtonGroup({ children, busy = false, className }: ButtonGroupProps) {
  const [loadingIds, setLoadingIds] = useState<Set<string>>(() => new Set());

  const setLoadingId = useCallback((id: string, isLoading: boolean) => {
    setLoadingIds((prev) => {
      const has = prev.has(id);
      if (isLoading === has) return prev;
      const next = new Set(prev);
      if (isLoading) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const isBusy = busy || loadingIds.size > 0;
  const contextValue = useMemo(() => ({ isBusy, setLoadingId }), [isBusy, setLoadingId]);

  return (
    <ButtonGroupContext.Provider value={contextValue}>
      <div className={cn('flex flex-wrap items-center gap-2', className)}>{children}</div>
    </ButtonGroupContext.Provider>
  );
}

function ButtonSpinner({ size }: { size: number }) {
  return (
    <svg
      data-spinner="true"
      className="ui-spinner shrink-0"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.28" strokeWidth="3" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export interface ButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onAnimationStart' | 'onDrag' | 'onDragEnd' | 'onDragStart'
  > {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  success?: boolean;
  onSuccessComplete?: () => void;
  fullWidth?: boolean;
  /** Keep visual 32 px height on phones with an invisible 44 px vertical hit area (rule 5). */
  compactOnPhone?: boolean;
  asChild?: boolean;
}

/**
 * CMP-Button (docs/07 §5.1).
 * Six variants, three sizes (all lg on phones unless compactOnPhone), M-press,
 * width-locked loading state, sibling disabling inside ButtonGroup, and 800 ms SuccessCheck.
 */
export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  success = false,
  onSuccessComplete,
  fullWidth = false,
  compactOnPhone = false,
  asChild = false,
  disabled = false,
  type = 'button',
  className,
  style,
  onClick,
  children,
  ...props
}: ButtonProps) {
  const { reduceMotion } = useReduceMotion();
  const group = useContext(ButtonGroupContext);
  const buttonId = useId();
  const ref = useRef<HTMLButtonElement | null>(null);
  const [lockedWidth, setLockedWidth] = useState<number | undefined>(undefined);
  const [successExpired, setSuccessExpired] = useState(false);
  const onSuccessCompleteRef = useRef(onSuccessComplete);
  onSuccessCompleteRef.current = onSuccessComplete;

  // Report loading state to enclosing ButtonGroup so siblings are disabled.
  const setLoadingId = group?.setLoadingId;
  useEffect(() => {
    if (!setLoadingId) return;
    setLoadingId(buttonId, loading);
  }, [setLoadingId, buttonId, loading]);

  useEffect(() => {
    if (!setLoadingId) return;
    return () => setLoadingId(buttonId, false);
  }, [setLoadingId, buttonId]);

  // Measure idle width before loading so width stays locked during spinner.
  useLayoutEffect(() => {
    if (asChild) return;
    if (!loading && ref.current) {
      const measured = ref.current.offsetWidth;
      if (measured > 0) {
        setLockedWidth(measured);
      }
    }
  }, [loading, asChild, children, icon, iconRight, size]);

  // Show SuccessCheck for 800 ms (docs/07 §5.1, docs/08 §2 & §4.1).
  useEffect(() => {
    if (!success || loading) {
      setSuccessExpired(false);
      return;
    }
    setSuccessExpired(false);
    const timer = window.setTimeout(() => {
      setSuccessExpired(true);
      onSuccessCompleteRef.current?.();
    }, MOTION_CONSTANTS.successCheckHoldMs);
    return () => window.clearTimeout(timer);
  }, [success, loading]);

  const siblingBusy = Boolean(group?.isBusy && !loading);
  const isDisabled = disabled || siblingBusy;
  const iconSize = size === 'lg' ? 18 : 16;

  const classes = cn(
    buttonVariants({ variant, size, compactOnPhone, fullWidth }),
    loading && 'cursor-wait',
    className,
  );

  if (asChild) {
    return (
      <Slot
        className={classes}
        aria-disabled={isDisabled || undefined}
        tabIndex={isDisabled ? -1 : props.tabIndex}
        onClick={(event: MouseEvent<HTMLElement>) => {
          if (isDisabled) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          onClick?.(event as MouseEvent<HTMLButtonElement>);
        }}
        {...props}
      >
        {children}
      </Slot>
    );
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (loading || isDisabled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  }

  const showSuccessIcon = success && !loading && !successExpired;

  const leadingIcon = loading ? (
    <ButtonSpinner size={iconSize} />
  ) : showSuccessIcon ? (
    <SuccessCheck size={iconSize} />
  ) : (
    icon && (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center',
          size === 'lg' ? 'h-[18px] w-[18px]' : 'h-4 w-4',
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
    )
  );

  const canPress = !isDisabled && !loading && !reduceMotion;
  const lockedStyle =
    loading && lockedWidth
      ? { ...style, width: `${lockedWidth}px`, minWidth: `${lockedWidth}px` }
      : style;

  return (
    <m.button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      aria-busy={loading || undefined}
      className={cn(classes, loading && 'overflow-hidden')}
      style={lockedStyle}
      whileTap={canPress ? { scale: 0.98 } : undefined}
      transition={pressDown}
      onClick={handleClick}
      {...(props as HTMLMotionProps<'button'>)}
    >
      {leadingIcon}
      <span className={cn(loading && 'truncate')}>{children}</span>
      {iconRight && !loading && (
        <span
          className={cn(
            'inline-flex shrink-0 items-center justify-center',
            size === 'lg' ? 'h-[18px] w-[18px]' : 'h-4 w-4',
          )}
          aria-hidden="true"
        >
          {iconRight}
        </span>
      )}
    </m.button>
  );
}
