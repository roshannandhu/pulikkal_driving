import { colors, radius } from '@pulikkal/shared/tokens';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  circle?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Skeleton({ width = '100%', height = 16, circle = false, style }: SkeletonProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.base,
        {
          width,
          height,
          borderRadius: circle ? radius.full : radius.sm,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.muted,
  },
});
