import { cn } from './cn';

export interface LaneDividerProps {
  orientation?: 'horizontal' | 'vertical';
  onDark?: boolean;
  className?: string;
}

/**
 * CMP-LaneDivider (docs/07 §4 & §5.3).
 * Signature dashed road centre line: 16 px dashes, 12 px gaps, 2 px thick.
 */
export function LaneDivider({
  orientation = 'horizontal',
  onDark = false,
  className,
}: LaneDividerProps) {
  const isVertical = orientation === 'vertical';

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={cn(
        isVertical
          ? onDark
            ? 'ui-lane-divider-v-dark self-stretch'
            : 'ui-lane-divider-v self-stretch'
          : onDark
            ? 'ui-lane-divider-h-dark w-full'
            : 'ui-lane-divider-h w-full',
        className,
      )}
    />
  );
}
