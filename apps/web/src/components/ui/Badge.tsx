import { cva } from 'class-variance-authority';
import { X } from 'lucide-react';
import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import { type BadgeTone } from './badge-tones';
import { cn } from './cn';

const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold leading-none',
  {
    variants: {
      tone: {
        neutral: 'border-transparent bg-muted text-text-secondary',
        success: 'border-success-border bg-success-soft text-success-text',
        warning: 'border-warning-border bg-warning-soft text-warning-text',
        info: 'border-info-border bg-info-soft text-info',
        danger: 'border-red-border bg-red-soft text-danger-text',
        dark: 'border-black bg-black text-white',
        whatsapp: 'border-success-border bg-whatsapp-soft text-whatsapp-text',
      },
      variant: {
        badge: 'h-[22px] px-[9px] text-[12px]',
        chip: 'h-9 px-3 text-[12px] md:h-7',
      },
    },
    defaultVariants: {
      tone: 'neutral',
      variant: 'badge',
    },
  },
);

const dotColorMap: Record<BadgeTone, string> = {
  neutral: 'bg-text-muted',
  success: 'bg-success',
  warning: 'bg-warning',
  info: 'bg-info',
  danger: 'bg-red',
  dark: 'bg-white',
  whatsapp: 'bg-whatsapp',
};

export interface BadgeProps {
  tone?: BadgeTone;
  variant?: 'badge' | 'chip';
  dot?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>['onClick'];
  onRemove?: () => void;
  removeLabel?: string;
  active?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * CMP-Badge (docs/07 §5.3 & §8).
 * Always carries a word alongside colour. Supports `dot`, `icon`, and interactive `chip` variant.
 */
export function Badge({
  tone = 'neutral',
  variant = 'badge',
  dot = false,
  icon,
  children,
  onClick,
  onRemove,
  removeLabel,
  active,
  disabled,
  className,
}: BadgeProps) {
  const effectiveTone: BadgeTone = variant === 'chip' && active ? 'dark' : tone;
  const classes = cn(badgeVariants({ tone: effectiveTone, variant }), className);

  const inner = (
    <>
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotColorMap[effectiveTone])}
          aria-hidden="true"
        />
      )}
      {icon && (
        <span
          className="inline-flex h-3 w-3 shrink-0 items-center justify-center"
          aria-hidden="true"
        >
          {icon}
        </span>
      )}
      <span>{children}</span>
    </>
  );

  if (variant === 'chip' && onClick && !onRemove) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={active}
        className={cn(
          classes,
          'ui-transition-colors relative min-w-[44px] justify-center cursor-pointer hover:border-black disabled:cursor-not-allowed disabled:opacity-50 before:absolute before:-inset-y-[5px] before:inset-x-0 before:content-[""] md:min-w-0 md:before:hidden',
        )}
      >
        {inner}
      </button>
    );
  }

  if (variant === 'chip' && onRemove) {
    return (
      <span className={cn(classes, 'pr-1.5')}>
        {inner}
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={removeLabel ?? `Remove ${typeof children === 'string' ? children : ''}`.trim()}
          className="relative inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-border before:absolute before:-inset-[14px] before:content-[''] md:before:hidden"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </span>
    );
  }

  return <span className={classes}>{inner}</span>;
}
