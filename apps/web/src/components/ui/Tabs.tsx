import * as TabsPrimitive from '@radix-ui/react-tabs';
import { motion } from 'motion/react';
import { type ReactNode, useId } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { spring } from '../motion/transitions';
import { cn } from './cn';

export interface TabItem {
  value: string;
  label: string;
  count?: number;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
  'aria-label'?: string;
  className?: string;
  panelClassName?: string;
}

/**
 * CMP-Tabs (docs/07 §5.4, docs/08 M-tab-underline).
 * Radix Tabs, 44 px height, active red text + sliding 2 px red underline.
 * Scrolls horizontally inside its own bar on phones with faded edge.
 */
export function Tabs({
  items,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  className,
  panelClassName,
}: TabsProps) {
  const { reduceMotion } = useReduceMotion();
  const groupId = useId();

  return (
    <TabsPrimitive.Root
      value={value}
      onValueChange={onValueChange}
      className={cn('w-full', className)}
    >
      <div className="relative border-b border-border">
        <TabsPrimitive.List
          aria-label={ariaLabel}
          className="ui-no-scrollbar flex items-center gap-1 overflow-x-auto pr-6"
        >
          {items.map((item) => {
            const active = item.value === value;
            return (
              <TabsPrimitive.Trigger
                key={item.value}
                value={item.value}
                disabled={item.disabled}
                className={cn(
                  'ui-transition-colors relative inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap px-3.5 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black disabled:cursor-not-allowed disabled:opacity-50',
                  active ? 'text-red' : 'text-text-muted hover:text-text',
                )}
              >
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span
                    className={cn(
                      'tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold',
                      active ? 'bg-red-soft text-danger-text' : 'bg-muted text-text-secondary',
                    )}
                  >
                    {item.count}
                  </span>
                )}
                {active &&
                  (reduceMotion ? (
                    <span
                      data-motion="M-tab-underline"
                      data-reduced="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-red"
                      aria-hidden="true"
                    />
                  ) : (
                    <motion.span
                      data-motion="M-tab-underline"
                      layoutId={`tab-${groupId}`}
                      transition={spring}
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-red"
                      aria-hidden="true"
                    />
                  ))}
              </TabsPrimitive.Trigger>
            );
          })}
        </TabsPrimitive.List>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent md:hidden"
        />
      </div>

      {items.map((item) => (
        <TabsPrimitive.Content
          key={item.value}
          value={item.value}
          className={cn('pt-4 outline-none focus-visible:outline-2 focus-visible:outline-black', panelClassName)}
        >
          {item.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}
