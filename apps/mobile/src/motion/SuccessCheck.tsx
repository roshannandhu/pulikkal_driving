import { colors, duration } from '@pulikkal/shared/tokens';
import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useReduceMotion } from './reduce';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_PATH_LEN = 26;

export interface SuccessCheckProps {
  size?: number;
  color?: string;
  playKey?: number | string;
}

/** M-success-check (docs/08 §8): SVG check drawn via strokeDashoffset in 200 ms. */
export function SuccessCheck({
  size = 24,
  color = colors.success,
  playKey = 0,
}: SuccessCheckProps) {
  const reduced = useReduceMotion();
  const offset = useSharedValue(reduced ? 0 : CHECK_PATH_LEN);

  useEffect(() => {
    if (reduced) {
      offset.value = 0;
      return;
    }
    offset.value = CHECK_PATH_LEN;
    offset.value = withTiming(0, {
      duration: duration.base,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [playKey, reduced, offset]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: offset.value,
  }));

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <AnimatedPath
        d="M5 13l4 4L19 7"
        stroke={color}
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={CHECK_PATH_LEN}
        animatedProps={animatedProps}
      />
    </Svg>
  );
}
