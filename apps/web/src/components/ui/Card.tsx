import { type HTMLMotionProps } from 'motion/react';
import * as m from 'motion/react-m';
import {
  createContext,
  type HTMLAttributes,
  type MouseEventHandler,
  type ReactNode,
  useContext,
} from 'react';
import { Link } from 'react-router';
import { useReduceMotion } from '../motion/MotionProvider';
import { pressDown } from '../motion/transitions';
import { cn } from './cn';

const MotionLink = m.create(Link);

const CardCompactContext = createContext(false);

export interface CardProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    'onAnimationStart' | 'onDrag' | 'onDragEnd' | 'onDragStart' | 'onClick'
  > {
  variant?: 'default' | 'compact' | 'dark' | 'interactive';
  /** Internal route for `interactive` card (renders as React Router Link). */
  to?: string;
  /** External link for `interactive` card (renders as <a>). */
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  children: ReactNode;
}

/**
 * CMP-Card (docs/07 §5.3).
 * Variants: default, compact, dark, interactive (hover lift 2 px on desktop only, M-press on tap).
 */
export function Card({
  variant = 'default',
  to,
  href,
  className,
  children,
  onClick,
  ...props
}: CardProps) {
  const { reduceMotion } = useReduceMotion();
  const isDark = variant === 'dark';
  const isCompact = variant === 'compact';
  const isInteractive = variant === 'interactive' || Boolean(to || href);
  const tapProps = !reduceMotion ? { whileTap: { scale: 0.98 }, transition: pressDown } : {};

  const baseClass = cn(
    'rounded-md shadow-xs',
    isDark ? 'bg-black text-white' : 'border border-border bg-surface text-text',
    isInteractive && 'ui-interactive-card block cursor-pointer',
    className,
  );

  if (to) {
    return (
      <CardCompactContext.Provider value={isCompact}>
        <MotionLink to={to} className={baseClass} onClick={onClick} {...tapProps}>
          {children}
        </MotionLink>
      </CardCompactContext.Provider>
    );
  }

  if (href) {
    return (
      <CardCompactContext.Provider value={isCompact}>
        <m.a href={href} className={baseClass} onClick={onClick} {...tapProps}>
          {children}
        </m.a>
      </CardCompactContext.Provider>
    );
  }

  if (isInteractive && onClick) {
    return (
      <CardCompactContext.Provider value={isCompact}>
        <m.div
          role="button"
          tabIndex={0}
          onClick={onClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.currentTarget.click();
            }
          }}
          className={baseClass}
          {...tapProps}
          {...(props as HTMLMotionProps<'div'>)}
        >
          {children}
        </m.div>
      </CardCompactContext.Provider>
    );
  }

  return (
    <CardCompactContext.Provider value={isCompact}>
      <div className={baseClass} onClick={onClick} {...props}>
        {children}
      </div>
    </CardCompactContext.Provider>
  );
}

export interface CardHeaderProps extends HTMLAttributes<HTMLDivElement> {
  dark?: boolean;
  action?: ReactNode;
  children: ReactNode;
}

export function CardHeader({
  dark = false,
  action,
  className,
  children,
  ...props
}: CardHeaderProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 border-b px-5 py-4',
        dark ? 'border-charcoal' : 'border-border',
        className,
      )}
      {...props}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: 'h2' | 'h3' | 'h4';
  children: ReactNode;
}

export function CardTitle({ as: Tag = 'h3', className, children, ...props }: CardTitleProps) {
  return (
    <Tag className={cn('text-[15px] font-bold leading-[1.35]', className)} {...props}>
      {children}
    </Tag>
  );
}

export interface CardBodyProps extends HTMLAttributes<HTMLDivElement> {
  compact?: boolean;
  children: ReactNode;
}

export function CardBody({ compact, className, children, ...props }: CardBodyProps) {
  const isCompactFromCard = useContext(CardCompactContext);
  const useCompact = compact ?? isCompactFromCard;

  return (
    <div className={cn(useCompact ? 'px-4 py-[14px]' : 'p-5', className)} {...props}>
      {children}
    </div>
  );
}
