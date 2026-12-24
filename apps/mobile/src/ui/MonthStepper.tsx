import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMonthLabel, shiftMonth } from '../lib/month';
import { fontFamily } from './fonts';

/** Month stepper (YYYY-MM) of the money and vehicle log lists. It does not step past `max`. */
export function MonthStepper({
  month,
  max,
  onChange,
}: {
  month: string;
  max: string;
  onChange: (month: string) => void;
}) {
  const atMax = month >= max;
  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous month"
        onPress={() => onChange(shiftMonth(month, -1))}
        style={styles.stepBtn}
      >
        <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
          ‹
        </Text>
      </Pressable>
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        {formatMonthLabel(month)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next month"
        disabled={atMax}
        onPress={() => onChange(shiftMonth(month, 1))}
        style={[styles.stepBtn, atMax && styles.stepDisabled]}
      >
        <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
          ›
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[2],
  },
  stepBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: {
    opacity: 0.35,
  },
  stepGlyph: {
    fontSize: 26,
    color: colors.text,
  },
  title: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
});
