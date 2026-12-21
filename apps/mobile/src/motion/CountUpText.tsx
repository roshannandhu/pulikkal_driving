import { useEffect, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import {
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from './reduce';

export interface CountUpTextProps {
  value: number;
  /** Change this key only on mount or explicit filter/month change, never on refetch. */
  animateKey?: string | number;
  durationMs?: number;
  formatter?: (val: number) => string;
  style?: StyleProp<TextStyle>;
}

/** M-count-up (docs/08 §8): animates once per animateKey; instant when reduced. */
export function CountUpText({
  value,
  animateKey = 'mount',
  durationMs = 600,
  formatter = (v) => String(Math.round(v)),
  style,
}: CountUpTextProps) {
  const reduced = useReduceMotion();
  const progress = useSharedValue(value);
  const [display, setDisplay] = useState(value);
  const lastKeyRef = useRef<string | number | null>(null);

  useAnimatedReaction(
    () => Math.round(progress.value),
    (next, prev) => {
      if (next !== prev) {
        runOnJS(setDisplay)(next);
      }
    },
    [progress],
  );

  useEffect(() => {
    if (reduced) {
      cancelAnimation(progress);
      progress.value = value;
      setDisplay(value);
      lastKeyRef.current = animateKey;
      return;
    }

    const shouldAnimate = lastKeyRef.current !== animateKey;
    lastKeyRef.current = animateKey;
    if (shouldAnimate) {
      progress.value = 0;
      setDisplay(0);
      progress.value = withTiming(value, { duration: durationMs });
    } else {
      cancelAnimation(progress);
      progress.value = value;
      setDisplay(value);
    }
  }, [value, animateKey, durationMs, reduced, progress]);

  return (
    <Text style={style} maxFontSizeMultiplier={1.3}>
      {formatter(display)}
    </Text>
  );
}
