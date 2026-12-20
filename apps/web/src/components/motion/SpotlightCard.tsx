/**
 * Source: React Bits free component `SpotlightCard` (TS + Tailwind variant).
 * Date copied/adapted: 2026-12-20.
 * Changes: replaced hard-coded purple/rgba colours with brand tokens (`--color-spotlight` and
 * `--color-spotlight-on-dark`); restricted spotlight to mouse pointers on hover-capable devices;
 * added useReduceMotion() path disabling the gradient when reduced motion is active (docs/08 §6.2).
 */
import { type PointerEvent, type ReactNode, useRef, useState } from 'react';
import { useReduceMotion } from './MotionProvider';

export interface SpotlightCardProps {
  children: ReactNode;
  variant?: 'light' | 'dark';
  className?: string;
}

export function SpotlightCard({ children, variant = 'light', className }: SpotlightCardProps) {
  const { reduceMotion } = useReduceMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  function canHoverMouse(): boolean {
    if (reduceMotion || typeof window === 'undefined') return false;
    if (typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(hover: hover)').matches;
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || !canHoverMouse() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  }

  function handlePointerLeave() {
    setPos((prev) => (prev.active ? { ...prev, active: false } : prev));
  }

  const spotColor =
    variant === 'dark' ? 'var(--color-spotlight-on-dark)' : 'var(--color-spotlight)';

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative overflow-hidden ${className ?? ''}`}
    >
      {!reduceMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-150"
          style={{
            opacity: pos.active ? 1 : 0,
            background: `radial-gradient(240px circle at ${pos.x}px ${pos.y}px, ${spotColor}, transparent 75%)`,
          }}
        />
      )}
      <div className="relative">{children}</div>
    </div>
  );
}
