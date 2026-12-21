import { duration } from '@pulikkal/shared/tokens';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useReduceMotion } from './reduce';

export interface ListStaggerProps {
  index: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** M-list-stagger (docs/08 §8): FadeInDown(200) delayed index*30ms on first 8 rows only. */
export function ListStagger({ index, children, style }: ListStaggerProps) {
  const reduced = useReduceMotion();
  if (reduced || index >= 8) {
    return <View style={style}>{children}</View>;
  }
  return (
    <Animated.View
      entering={FadeInDown.duration(duration.base).delay(index * 30)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
