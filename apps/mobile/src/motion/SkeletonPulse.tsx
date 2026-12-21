import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from './reduce';

export interface SkeletonPulseProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** M-skeleton (docs/08 §8): opacity loop 1 -> 0.6 in 600 ms. Static when reduced. */
export function SkeletonPulse({ style, children }: SkeletonPulseProps) {
  const reduced = useReduceMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      cancelAnimation(opacity);
      opacity.value = 1;
      return;
    }
    opacity.value = withRepeat(withTiming(0.6, { duration: 600 }), -1, true);
    return () => {
      cancelAnimation(opacity);
    };
  }, [reduced, opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (reduced) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={style}
      >
        {children}
      </View>
    );
  }

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[style, animStyle]}
    >
      {children}
    </Animated.View>
  );
}
