import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { motion } from 'motion/react';
import { type ReactNode, useId } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { spring } from '../motion/transitions';
import { cn } from './cn';

export interface SegmentedOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps {
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  'aria-label': string;
  disabled?: boolean;
  /** Allow clearing back to no option chosen (default false). */
  allowDeselect?: boolean;
  fullWidth?: boolean;
  className?: string;
}

/**
 * CMP-SegmentedControl (docs/07 §5.2, docs/08 M-tab-underline).
 * Radix ToggleGroup, 2 to 4 options, black active pill slides with `layoutId` spring.
 * Height 36 px desktop / 48 px phone. May start with no option chosen (`value=""`).
 */
export function SegmentedControl({
  options,
  value,
  onChange,
  'aria-label': ariaLabel,
  disabled = false,
  allowDeselect = false,
  fullWidth = false,
  className,
}: SegmentedControlProps) {
  const { reduceMotion } = useReduceMotion();
  const groupId = useId();

  return (
    <ToggleGroup.Root
      type="single"
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next === '' && !allowDeselect) return;
        onChange(next);
      }}
      className={cn(
        'inline-flex h-12 items-center gap-0.5 rounded-sm bg-muted p-1 md:h-9',
        fullWidth && 'flex w-full',
        disabled && 'opacity-50',
        className,
      )}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <ToggleGroup.Item
            key={opt.value}
            value={opt.value}
            disabled={opt.disabled}
            className={cn(
              'ui-transition-colors relative inline-flex h-full cursor-pointer items-center justify-center min-w-[44px] whitespace-nowrap rounded-[6px] px-3 text-[14px] font-semibold leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:cursor-not-allowed disabled:opacity-50 before:absolute before:-inset-y-1 before:inset-x-0 before:content-[""] md:min-w-0 md:text-[13px] md:before:hidden',
              fullWidth && 'flex-1',
              active ? 'text-white' : 'text-text-secondary hover:text-text',
            )}
          >
            {active &&
              (reduceMotion ? (
                <span
                  data-motion="M-tab-underline"
                  data-reduced="true"
                  className="absolute inset-0 rounded-[6px] bg-black"
                  aria-hidden="true"
                />
              ) : (
                <motion.span
                  data-motion="M-tab-underline"
                  layoutId={`seg-${groupId}`}
                  transition={spring}
                  className="absolute inset-0 rounded-[6px] bg-black"
                  aria-hidden="true"
                />
              ))}
            <span className="relative z-10">{opt.label}</span>
          </ToggleGroup.Item>
        );
      })}
    </ToggleGroup.Root>
  );
}
