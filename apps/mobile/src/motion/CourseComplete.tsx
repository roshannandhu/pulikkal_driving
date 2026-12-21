import { colors, duration, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { fontFamily } from '../ui/fonts';
import { hapticSuccess } from './haptics';
import { useReduceMotion } from './reduce';

export interface CourseCompleteProps {
  visible: boolean;
  onComplete?: () => void;
}

/** M-course-complete (docs/08 §8): green COMPLETED stamp + success haptic. */
export function CourseComplete({ visible, onComplete }: CourseCompleteProps) {
  const reduced = useReduceMotion();
  const opacity = useSharedValue(visible ? 1 : 0);
  const scale = useSharedValue(visible ? 1 : 0.9);

  useEffect(() => {
    if (!visible) {
      opacity.value = 0;
      scale.value = 0.9;
      return;
    }
    hapticSuccess();
    if (reduced) {
      opacity.value = 1;
      scale.value = 1;
    } else {
      opacity.value = withTiming(1, { duration: duration.base });
      scale.value = withSequence(
        withTiming(1.06, { duration: duration.fast }),
        withTiming(1, { duration: duration.base }),
      );
    }
    onComplete?.();
  }, [visible, reduced, opacity, scale, onComplete]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.stamp, animStyle]}>
      <View style={styles.inner}>
        <Text style={styles.text} maxFontSizeMultiplier={1.3}>
          Course completed
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stamp: {
    alignSelf: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.success,
    backgroundColor: colors.successSoft,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  inner: {
    alignItems: 'center',
  },
  text: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.successText,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});
