import { colors, ease, space, typeScale } from '@pulikkal/shared/tokens';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { useReduceMotion } from '../motion/reduce';
import { fontFamily } from './fonts';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

export interface GaugeProps {
  /** Ratio from 0 to 1. */
  ratio: number;
  label?: string;
  size?: number;
  /** Change this key only on mount or month switch, never on refetch. */
  animateKey?: string | number;
}

/** Semicircular speedometer gauge on a dark surface (docs/08 §8 M-gauge-sweep). */
export function Gauge({ ratio, label = 'Collection', size = 200, animateKey = 'mount' }: GaugeProps) {
  const reduced = useReduceMotion();
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  const strokeWidth = 14;
  const cx = size / 2;
  const cy = size * 0.58;
  const r = size * 0.42;
  const arcLength = Math.PI * r;
  const targetOffset = arcLength * (1 - clamped);
  const targetDeg = -90 + clamped * 180;

  const dashOffset = useSharedValue(reduced ? targetOffset : arcLength);
  const needleDeg = useSharedValue(reduced ? targetDeg : -90);
  const lastKeyRef = useRef<string | number | null>(null);

  useEffect(() => {
    const shouldSweep = lastKeyRef.current !== animateKey;
    lastKeyRef.current = animateKey;
    if (reduced || !shouldSweep) {
      dashOffset.value = targetOffset;
      needleDeg.value = targetDeg;
      return;
    }
    dashOffset.value = arcLength;
    needleDeg.value = -90;
    dashOffset.value = withTiming(targetOffset, {
      duration: 600,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
    needleDeg.value = withSpring(targetDeg, {
      stiffness: ease.spring.stiffness,
      damping: ease.spring.damping,
      mass: ease.spring.mass,
    });
  }, [targetOffset, targetDeg, arcLength, animateKey, reduced, dashOffset, needleDeg]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffset.value,
  }));

  const needleProps = useAnimatedProps(() => ({
    rotation: needleDeg.value,
    originX: cx,
    originY: cy,
  }));

  const startX = cx - r;
  const endX = cx + r;
  const d = `M ${startX} ${cy} A ${r} ${r} 0 0 1 ${endX} ${cy}`;
  const pct = Math.round(clamped * 100);

  return (
    <View
      style={styles.wrap}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      accessibilityLabel={`${label} ${pct} percent`}
    >
      <Svg width={size} height={size * 0.66}>
        <Path
          d={d}
          stroke={colors.charcoal}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
        />
        <AnimatedPath
          d={d}
          stroke={pct >= 80 ? colors.success : colors.red}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={arcLength}
          animatedProps={arcProps}
        />
        <AnimatedG animatedProps={needleProps}>
          <Line
            x1={cx}
            y1={cy}
            x2={cx}
            y2={cy - r + 14}
            stroke={colors.white}
            strokeWidth={3}
            strokeLinecap="round"
          />
        </AnimatedG>
        <Circle cx={cx} cy={cy} r={6} fill={colors.white} />
      </Svg>
      <View style={styles.caption}>
        <Text style={styles.pct} maxFontSizeMultiplier={1.3}>
          {pct}%
        </Text>
        <Text style={styles.label} maxFontSizeMultiplier={1.3}>
          {label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
  },
  caption: {
    alignItems: 'center',
  },
  pct: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.kpi.sizePhone,
    fontWeight: '700',
    color: colors.white,
  },
  label: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textOnBlack,
  },
});
