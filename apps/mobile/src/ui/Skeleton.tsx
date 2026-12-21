import { colors, radius } from '@pulikkal/shared/tokens';
import { type StyleProp, type ViewStyle } from 'react-native';
import { SkeletonPulse } from '../motion/SkeletonPulse';

export interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  circle?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Skeleton({ width = '100%', height = 16, circle = false, style }: SkeletonProps) {
  return (
    <SkeletonPulse
      style={[
        {
          width,
          height,
          borderRadius: circle ? radius.full : radius.sm,
          backgroundColor: colors.muted,
        },
        style,
      ]}
    />
  );
}
