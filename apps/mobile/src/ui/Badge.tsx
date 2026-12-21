import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { fontFamily } from './fonts';

export type BadgeTone =
  | 'neutral'
  | 'danger'
  | 'success'
  | 'warning'
  | 'info'
  | 'whatsapp'
  | 'dark';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  chip?: boolean;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

const TONE_BG: Record<BadgeTone, string> = {
  neutral: colors.muted,
  danger: colors.redSoft,
  success: colors.successSoft,
  warning: colors.warningSoft,
  info: colors.infoSoft,
  whatsapp: colors.whatsappSoft,
  dark: colors.black,
};

const TONE_BORDER: Record<BadgeTone, string> = {
  neutral: colors.border,
  danger: colors.redBorder,
  success: colors.successBorder,
  warning: colors.warningBorder,
  info: colors.infoBorder,
  whatsapp: colors.successBorder,
  dark: colors.black,
};

const TONE_TEXT: Record<BadgeTone, string> = {
  neutral: colors.textSecondary,
  danger: colors.dangerText,
  success: colors.successText,
  warning: colors.warningText,
  info: colors.info,
  whatsapp: colors.whatsappText,
  dark: colors.white,
};

export function Badge({
  label,
  tone = 'neutral',
  chip = false,
  active = false,
  onPress,
  style,
}: BadgeProps) {
  const bg = active ? colors.black : TONE_BG[tone];
  const border = active ? colors.black : TONE_BORDER[tone];
  const textColor = active ? colors.white : TONE_TEXT[tone];

  if (chip && onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={[
          styles.chip,
          { backgroundColor: bg, borderColor: border },
          style,
        ]}
      >
        <Text style={[styles.text, { color: textColor }]} maxFontSizeMultiplier={1.3}>
          {label}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.base, { backgroundColor: bg, borderColor: border }, style]}>
      <Text style={[styles.text, { color: textColor }]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: space[2] + 2,
    paddingVertical: space[1],
  },
  chip: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.badge.sizePhone,
    fontWeight: '600',
  },
});
