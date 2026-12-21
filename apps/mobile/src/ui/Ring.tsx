import { colors, duration, typeScale } from '@pulikkal/shared/tokens';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useReduceMotion } from '../motion/reduce';
import { fontFamily } from './fonts';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type RingSize = 'sm' | 'row' | 'md' | 'lg';

const SIZE_PX: Record<RingSize, number> = {
  sm: 28,
  row: 44,
  md: 64,
  lg: 200,
};

const STROKE_PX: Record<RingSize, number> = {
  sm: 3,
  row: 4,
  md: 6,
  lg: 14,
};

export interface RingProps {
  completed: number;
  total: number;
  size?: RingSize;
  showLabel?: boolean;
}

/** Progress ring with react-native-svg + M-ring-draw (docs/08 §8). Turns green at 100%. */
export function Ring({ completed, total, size = 'md', showLabel }: RingProps) {
  const reduced = useReduceMotion();
  const px = SIZE_PX[size];
  const strokeWidth = STROKE_PX[size];
  const r = (px - strokeWidth) / 2;
  const innerDiameter = px - 2 * strokeWidth; // the clear circle inside the stroke
  const circumference = 2 * Math.PI * r;
  const ratio = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0;
  const targetOffset = circumference * (1 - ratio);
  const isComplete = total > 0 && completed >= total;

  const dashOffset = useSharedValue(reduced ? targetOffset : circumference);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (reduced) {
      dashOffset.value = targetOffset;
      mountedRef.current = true;
      return;
    }
    const ms = mountedRef.current ? duration.slow : duration.emphasis;
    mountedRef.current = true;
    dashOffset.value = withTiming(targetOffset, {
      duration: ms,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [targetOffset, reduced, dashOffset]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffset.value,
  }));

  const shouldShowLabel = showLabel ?? size !== 'sm';
  const labelText = size === 'row' ? `${completed}/${total}` : `${completed} / ${total}`;
  const labelFontSize =
    size === 'lg'
      ? typeScale.ringCentreLg.sizePhone
      : size === 'md'
        ? 14
        : 10;

  return (
    <View
      style={[styles.wrap, { width: px, height: px }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: completed }}
      accessibilityLabel={`${completed} of ${total} classes`}
    >
      <Svg width={px} height={px}>
        <Circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          stroke={colors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={px / 2}
          cy={px / 2}
          r={r}
          stroke={isComplete ? colors.success : colors.red}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          rotation={-90}
          origin={`${px / 2}, ${px / 2}`}
        />
      </Svg>
      {shouldShowLabel ? (
        <View style={styles.center}>
          <Text
            style={[
              styles.label,
              {
                fontSize: labelFontSize,
                color: isComplete ? colors.successText : colors.text,
                width: innerDiameter,
              },
            ]}
            maxFontSizeMultiplier={1.3}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.55}
          >
            {labelText}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fontFamily.display,
    fontWeight: '700',
    textAlign: 'center',
  },
});
