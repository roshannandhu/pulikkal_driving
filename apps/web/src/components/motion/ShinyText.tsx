/**
 * Source: React Bits free component `ShinyText` (TS + Tailwind variant).
 * Date copied/adapted: 2026-12-20.
 * Changes: replaced hard-coded colours with brand tokens (`--color-text-on-black` and
 * `--color-white`); added useReduceMotion() plus dual CSS reduced-motion rules so shine stops
 * immediately when reduced motion is enabled (docs/08 §4.5, §6.2).
 */
import './shiny-text.css';
import { useReduceMotion } from './MotionProvider';

export interface ShinyTextProps {
  text: string;
  active?: boolean;
  className?: string;
}

export function ShinyText({ text, active = true, className }: ShinyTextProps) {
  const { reduceMotion } = useReduceMotion();
  const animate = active && !reduceMotion;

  return (
    <span
      data-motion="ShinyText"
      data-reduced={reduceMotion ? 'true' : 'false'}
      className={`${animate ? 'shiny-text' : 'text-text-on-black'} ${className ?? ''}`}
    >
      {text}
    </span>
  );
}
