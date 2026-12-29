import { duration, ease } from '@pulikkal/shared/tokens';

/**
 * Shared motion transition objects built solely from docs/08 §2 tokens.
 * No screen or UI component may define literal durations or curves.
 */
export const ms = {
  instant: duration.instant / 1000,
  fast: duration.fast / 1000,
  base: duration.base / 1000,
  slow: duration.slow / 1000,
  emphasis: duration.emphasis / 1000,
} as const;

export const spring = ease.spring;
export const standardEase = ease.standard;
export const exitEase = ease.exit;

export const fadeRise = {
  duration: ms.fast,
  ease: standardEase,
} as const;

export const listItemIn = {
  duration: ms.base,
  ease: standardEase,
} as const;

export const dialogIn = {
  duration: ms.base,
  ease: standardEase,
} as const;

export const dialogOut = {
  duration: ms.fast,
  ease: exitEase,
} as const;

export const sheetIn = {
  duration: ms.base,
  ease: standardEase,
} as const;

export const sheetOut = {
  duration: ms.fast,
  ease: exitEase,
} as const;

export const drawerIn = {
  duration: ms.base,
  ease: standardEase,
} as const;

export const drawerOut = {
  duration: ms.fast,
  ease: exitEase,
} as const;

export const pressDown = {
  duration: ms.instant,
  ease: standardEase,
} as const;

export const pressRelease = spring;

export const ringMount = {
  duration: ms.emphasis,
  ease: standardEase,
} as const;

export const ringChange = {
  duration: ms.slow,
  ease: standardEase,
} as const;

export const countUpFirst = {
  duration: 0.35,
  ease: standardEase,
} as const;

export const countUpAction = {
  duration: ms.emphasis,
  ease: standardEase,
} as const;

export const toastIn = {
  duration: ms.base,
  ease: standardEase,
} as const;

export const toastOut = {
  duration: ms.fast,
  ease: exitEase,
} as const;

export const MOTION_CONSTANTS = {
  staggerStepS: 0.03,
  staggerLimit: 8,
  staggerBulkThreshold: 50,
  successCheckHoldMs: 800,
  skeletonDelayMs: 150,
  rowHighlightHoldMs: 300,
  rowHighlightFadeMs: 1200,
  rowHighlightReducedMs: 2000,
  receiptEnterDelayS: 0.1,
  pageRisePx: 4,
  listRisePx: 8,
  dialogRisePx: 12,
  cardRisePx: 16,
} as const;
