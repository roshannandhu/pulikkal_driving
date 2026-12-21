import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { fontFamily } from './fonts';

export type BannerTone = 'danger' | 'warning' | 'info' | 'neutral';

export interface BannerProps {
  message: string;
  tone?: BannerTone;
  style?: StyleProp<ViewStyle>;
}

const BG: Record<BannerTone, string> = {
  danger: colors.red,
  warning: colors.warningSoft,
  info: colors.infoSoft,
  neutral: colors.muted,
};

const TEXT: Record<BannerTone, string> = {
  danger: colors.white,
  warning: colors.warningText,
  info: colors.info,
  neutral: colors.textSecondary,
};

const BORDER: Record<BannerTone, string> = {
  danger: colors.redHover,
  warning: colors.warningBorder,
  info: colors.infoBorder,
  neutral: colors.border,
};

export function Banner({ message, tone = 'danger', style }: BannerProps) {
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.base,
        { backgroundColor: BG[tone], borderBottomColor: BORDER[tone] },
        style,
      ]}
    >
      <Text style={[styles.text, { color: TEXT[tone] }]} maxFontSizeMultiplier={1.3}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    width: '100%',
    borderBottomWidth: 1,
    paddingHorizontal: space[4],
    paddingVertical: space[2] + 2,
  },
  text: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    textAlign: 'center',
  },
});
