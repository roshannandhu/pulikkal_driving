import { colors, radius, space } from '@pulikkal/shared/tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export type CardVariant = 'default' | 'dark' | 'subtle';

export interface CardProps {
  children: ReactNode;
  variant?: CardVariant;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}

export function Card({ children, variant = 'default', style, padded = true }: CardProps) {
  return (
    <View
      style={[
        styles.base,
        variant === 'default' && styles.default,
        variant === 'dark' && styles.dark,
        variant === 'subtle' && styles.subtle,
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  default: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  dark: {
    backgroundColor: colors.black,
    borderColor: colors.charcoal,
  },
  subtle: {
    backgroundColor: colors.subtle,
    borderColor: colors.border,
  },
  padded: {
    padding: space[4],
  },
});
