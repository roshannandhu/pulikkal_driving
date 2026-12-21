import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { fontFamily } from './fonts';

export type ButtonVariant =
  | 'primary'
  | 'dark'
  | 'secondary'
  | 'ghost'
  | 'danger-outline'
  | 'whatsapp';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const SIZE_HEIGHT: Record<ButtonSize, number> = {
  sm: 44,
  md: 48,
  lg: 52,
  xl: 64,
};

const SIZE_PADDING_H: Record<ButtonSize, number> = {
  sm: space[3],
  md: space[4],
  lg: space[5],
  xl: space[6],
};

const VARIANT_BG: Record<ButtonVariant, string> = {
  primary: colors.red,
  dark: colors.black,
  secondary: colors.surface,
  ghost: 'transparent',
  'danger-outline': colors.surface,
  whatsapp: colors.whatsapp,
};

const VARIANT_PRESSED_BG: Record<ButtonVariant, string> = {
  primary: colors.redPressed,
  dark: colors.blackHover,
  secondary: colors.muted,
  ghost: colors.muted,
  'danger-outline': colors.redSoft,
  whatsapp: colors.whatsappPressed,
};

const VARIANT_BORDER: Record<ButtonVariant, string> = {
  primary: 'transparent',
  dark: 'transparent',
  secondary: colors.borderStrong,
  ghost: 'transparent',
  'danger-outline': colors.redBorder,
  whatsapp: 'transparent',
};

const VARIANT_TEXT: Record<ButtonVariant, string> = {
  primary: colors.white,
  dark: colors.white,
  secondary: colors.text,
  ghost: colors.textSecondary,
  'danger-outline': colors.dangerText,
  whatsapp: colors.white,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const textColor = VARIANT_TEXT[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: SIZE_HEIGHT[size],
          paddingHorizontal: SIZE_PADDING_H[size],
          backgroundColor: pressed && !isDisabled ? VARIANT_PRESSED_BG[variant] : VARIANT_BG[variant],
          borderColor: VARIANT_BORDER[variant],
          borderWidth: variant === 'secondary' || variant === 'danger-outline' ? 1 : 0,
        },
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <View style={styles.contentRow}>
          <ActivityIndicator size="small" color={textColor} />
          <Text
            style={[styles.label, { color: textColor }]}
            maxFontSizeMultiplier={1.3}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      ) : (
        <View style={styles.contentRow}>
          {icon}
          <Text
            style={[styles.label, size === 'xl' && styles.labelXl, { color: textColor }]}
            maxFontSizeMultiplier={1.3}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.5,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  label: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
  },
  labelXl: {
    fontSize: 16,
    fontWeight: '700',
  },
});
