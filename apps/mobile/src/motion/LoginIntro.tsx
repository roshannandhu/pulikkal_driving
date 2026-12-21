import { duration } from '@pulikkal/shared/tokens';
import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from './reduce';

export interface LoginIntroProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  playKey?: number;
}

/** M-login-intro (docs/08 §8): logo fades in once over duration.slow (300 ms). */
export function LoginIntro({ children, style, playKey = 0 }: LoginIntroProps) {
  const reduced = useReduceMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      return;
    }
    opacity.value = 0;
    opacity.value = withTiming(1, {
      duration: duration.slow,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [playKey, reduced, opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (reduced) {
    return <View style={style}>{children}</View>;
  }
  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}
