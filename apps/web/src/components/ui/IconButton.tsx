import { cva, type VariantProps } from 'class-variance-authority';
import { type HTMLMotionProps } from 'motion/react';
import * as m from 'motion/react-m';
import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { pressDown } from '../motion/transitions';
import { useButtonGroup } from './Button';
import { cn } from './cn';

const iconButtonVariants = cva(
  'ui-transition-colors inline-flex shrink-0 select-none items-center justify-center rounded-sm disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
  {
    variants: {
      variant: {
        ghost: 'bg-transparent text-text-secondary hover:bg-muted hover:text-text active:bg-border',
        secondary:
          'border border-border-strong bg-surface text-text hover:border-black hover:bg-subtle active:bg-muted',
        dark: 'bg-black text-white hover:bg-black-hover active:bg-charcoal',
      },
      size: {
        sm: 'h-12 w-12 md:h-8 md:w-8',
        md: 'h-12 w-12 md:h-10 md:w-10',
        lg: 'h-12 w-12',
      },
    },
    defaultVariants: {
      variant: 'ghost',
      size: 'md',
    },
  },
);

export type IconButtonVariant = NonNullable<VariantProps<typeof iconButtonVariants>['variant']>;
export type IconButtonSize = NonNullable<VariantProps<typeof iconButtonVariants>['size']>;

export interface IconButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'aria-label' | 'children' | 'onAnimationStart' | 'onDrag' | 'onDragEnd' | 'onDragStart'
  > {
  'aria-label': string;
  icon: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
}

/**
 * CMP-IconButton (docs/07 §5.6).
 * Always carries both `aria-label` and `title`; 48 px on phones; M-press scales to 0.96.
 * Respects enclosing ButtonGroup busy state.
 */
export function IconButton({
  'aria-label': ariaLabel,
  title,
  icon,
  variant = 'ghost',
  size = 'md',
  disabled = false,
  type = 'button',
  className,
  ...props
}: IconButtonProps) {
  const { reduceMotion } = useReduceMotion();
  const group = useButtonGroup();
  const isDisabled = disabled || Boolean(group?.isBusy);
  const canPress = !isDisabled && !reduceMotion;

  return (
    <m.button
      type={type}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      className={cn(iconButtonVariants({ variant, size }), className)}
      whileTap={canPress ? { scale: 0.96 } : undefined}
      transition={pressDown}
      {...(props as HTMLMotionProps<'button'>)}
    >
      <span
        className={cn(
          'inline-flex items-center justify-center',
          size === 'lg' ? 'h-[18px] w-[18px]' : 'h-4 w-4',
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
    </m.button>
  );
}
