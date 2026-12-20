import { IdCard } from 'lucide-react';
import { cn } from './cn';

export type LPlateSize = 16 | 20 | 28;

export interface LPlateProps {
  size?: LPlateSize;
  variant?: 'learning' | 'licence';
  className?: string;
}

const sizeMap: Record<LPlateSize, { box: string; letter: string; icon: number }> = {
  16: { box: 'h-4 w-4', letter: 'text-[11px]', icon: 10 },
  20: { box: 'h-5 w-5', letter: 'text-[14px]', icon: 13 },
  28: { box: 'h-7 w-7', letter: 'text-[20px]', icon: 18 },
};

/**
 * CMP-LPlate (docs/07 §4 & §5.3).
 * Signature learner mark (red L on white) and `licence` variant (white IdCard on black).
 */
export function LPlate({ size = 20, variant = 'learning', className }: LPlateProps) {
  const cfg = sizeMap[size];

  if (variant === 'licence') {
    return (
      <span
        role="img"
        aria-label="Licence Only student"
        title="Licence Only student"
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-[4px] bg-black text-white',
          cfg.box,
          className,
        )}
      >
        <IdCard size={cfg.icon} strokeWidth={2} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label="Learning student"
      title="Learning student"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-[4px] border-[1.5px] border-red bg-surface font-display font-bold leading-none text-red',
        cfg.box,
        cfg.letter,
        className,
      )}
    >
      L
    </span>
  );
}
