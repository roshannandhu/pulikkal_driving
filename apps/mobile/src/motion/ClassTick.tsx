import { duration } from '@pulikkal/shared/tokens';
import { useEffect, useRef } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Ring, type RingSize } from '../ui/Ring';
import { hapticClassMinus, hapticClassPlus } from './haptics';
import { useReduceMotion } from './reduce';

export interface ClassTickProps {
  completed: number;
  total: number;
  size?: RingSize;
  direction?: 'up' | 'down' | null;
  tickKey?: number;
}

/** M-class-tick (docs/08 §8): ring updates with medium (+1) or light (-1) haptic. */
export function ClassTick({
  completed,
  total,
  size = 'lg',
  direction = null,
  tickKey = 0,
}: ClassTickProps) {
  const reduced = useReduceMotion();
  const scale = useSharedValue(1);
  const lastKeyRef = useRef(tickKey);

  useEffect(() => {
    if (tickKey === lastKeyRef.current) return;
    lastKeyRef.current = tickKey;

    if (direction === 'up') {
      hapticClassPlus();
      if (!reduced) {
        scale.value = withSequence(
          withTiming(1.03, { duration: duration.instant }),
          withTiming(1, { duration: duration.base }),
        );
      }
    } else if (direction === 'down') {
      hapticClassMinus();
    }
  }, [tickKey, direction, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Ring completed={completed} total={total} size={size} />
    </Animated.View>
  );
}
