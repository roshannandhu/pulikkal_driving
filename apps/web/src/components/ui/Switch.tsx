import * as SwitchPrimitive from '@radix-ui/react-switch';
import { type ReactNode, useId } from 'react';
import { cn } from './cn';

export interface SwitchProps {
  id?: string;
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Optional state words shown beside the switch (e.g. ['Off', 'On']). */
  stateLabels?: [string, string];
  className?: string;
}

/**
 * CMP-Switch (docs/07 §5.2).
 * Radix Switch, 36×20 px track, 16 px white thumb, black when on, always has a visible label.
 */
export function Switch({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  stateLabels,
  className,
}: SwitchProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div
      className={cn(
        'relative flex min-h-[44px] items-center justify-between gap-3 md:min-h-0',
        disabled && 'opacity-50',
        className,
      )}
    >
      <label
        htmlFor={inputId}
        className={cn(
          'min-w-0 flex-1 select-none text-[14px] font-medium leading-[1.4] text-text',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        {label}
        {description && (
          <span className="block text-[12px] font-normal text-text-muted">{description}</span>
        )}
      </label>
      <div className="flex shrink-0 items-center gap-2">
        {stateLabels && (
          <span className="text-[12px] font-semibold text-text-secondary">
            {checked ? stateLabels[1] : stateLabels[0]}
          </span>
        )}
        <SwitchPrimitive.Root
          id={inputId}
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
          className="ui-transition-colors relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-border-strong p-0.5 data-[state=checked]:bg-black disabled:cursor-not-allowed before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] md:before:hidden"
        >
          <SwitchPrimitive.Thumb className="ui-transition-colors block h-4 w-4 rounded-full bg-surface shadow-xs data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
        </SwitchPrimitive.Root>
      </div>
    </div>
  );
}
