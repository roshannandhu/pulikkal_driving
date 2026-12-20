import { useEffect, useState } from 'react';
import { useReduceMotion } from './MotionProvider';
import { countUpFirst } from './transitions';

const PHONE_QUERY = '(max-width: 767px)';

/**
 * P6-T14 (docs/08 §4.1 & §5):
 * Pure React 19 hook controlling dashboard gauge sweep and count-up entrance so they play on
 * first load (once `hasData` is true) and when the user changes `scopeKey` (e.g. selected month),
 * NEVER on a background refetch with the same key.
 */
export function useDashboardAnimationKey(
  scopeKey: string,
  hasData = true,
): {
  runKey: number;
  shouldAnimate: boolean;
} {
  const { reduceMotion } = useReduceMotion();
  const [state, setState] = useState<{
    scopeKey: string;
    runKey: number;
    animating: boolean;
    settled: boolean;
  }>({
    scopeKey,
    runKey: 0,
    animating: hasData,
    settled: false,
  });

  // React cleanly to scope changes or first data arrival via effect (no render-time ref mutation).
  useEffect(() => {
    setState((prev) => {
      if (prev.scopeKey !== scopeKey) {
        return {
          scopeKey,
          runKey: prev.runKey + 1,
          animating: hasData,
          settled: false,
        };
      }
      if (hasData && !prev.animating && !prev.settled) {
        return {
          ...prev,
          animating: true,
        };
      }
      return prev;
    });
  }, [scopeKey, hasData]);

  // Mark settled only after the first-load count-up/gauge sweep duration completes.
  useEffect(() => {
    if (!state.animating || state.settled) return;
    const timer = window.setTimeout(
      () => {
        setState((prev) =>
          prev.scopeKey === state.scopeKey && prev.runKey === state.runKey
            ? { ...prev, animating: false, settled: true }
            : prev,
        );
      },
      reduceMotion ? 0 : Math.round(countUpFirst.duration * 1000),
    );
    return () => window.clearTimeout(timer);
  }, [state.scopeKey, state.runKey, state.animating, state.settled, reduceMotion]);

  return {
    runKey: state.runKey,
    shouldAnimate: !reduceMotion && hasData && state.animating && !state.settled,
  };
}

/**
 * P6-T14 (docs/08 §5):
 * Returns `false` below 768 px or when reduced motion is enabled — pass straight into Recharts
 * `isAnimationActive={useChartAnimationActive()}`.
 */
export function useChartAnimationActive(): boolean {
  const { reduceMotion } = useReduceMotion();
  const [isPhone, setIsPhone] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(PHONE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(PHONE_QUERY);
    const onChange = (event: MediaQueryListEvent) => setIsPhone(event.matches);
    setIsPhone(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return !reduceMotion && !isPhone;
}
