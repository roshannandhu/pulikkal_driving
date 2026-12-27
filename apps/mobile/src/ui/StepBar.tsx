import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { StyleSheet, Text, View } from 'react-native';
import { fontFamily } from './fonts';

export interface StepBarProps {
  /** The step names, in order (the five of `LICENCE_BAR`). */
  steps: readonly string[];
  /** The index of the step the student stands on. */
  current: number;
  /** The current step failed: it is drawn red with a cross. */
  failed?: boolean;
  /** The line under the bar, such as "Test on 27 Dec". */
  caption?: string | null;
}

const DOT = 20;

/** The licence step bar (D-116): steps done are black, the current one is ringed, a failed one is red. */
export function StepBar({ steps, current, failed = false, caption }: StepBarProps) {
  const now = steps[current] ?? '';
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${current + 1} of ${steps.length}: ${now}${caption ? `. ${caption}` : ''}`}
      accessibilityValue={{ min: 1, max: steps.length, now: current + 1 }}
    >
      <View style={styles.row}>
        {steps.map((label, index) => {
          const done = index < current;
          const here = index === current;
          const bad = here && failed;
          return (
            <View key={label} style={styles.step}>
              <View style={styles.track}>
                <View style={[styles.line, index === 0 && styles.hidden, index <= current && styles.lineOn]} />
                <View style={[styles.dot, (done || here) && styles.dotOn, here && styles.dotHere, bad && styles.dotBad]}>
                  {bad ? <Text style={styles.cross}>×</Text> : null}
                </View>
                <View
                  style={[styles.line, index === steps.length - 1 && styles.hidden, done && styles.lineOn]}
                />
              </View>
              <Text
                style={[styles.label, here && styles.labelHere, bad && styles.labelBad]}
                maxFontSizeMultiplier={1.3}
              >
                {label}
              </Text>
            </View>
          );
        })}
      </View>
      {caption ? (
        <Text style={[styles.caption, failed && styles.labelBad]} maxFontSizeMultiplier={1.3}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space[2],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  step: {
    flex: 1,
    alignItems: 'center',
    gap: space[1],
  },
  track: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
  },
  line: {
    flex: 1,
    height: 2,
    backgroundColor: colors.borderStrong,
  },
  lineOn: {
    backgroundColor: colors.black,
  },
  hidden: {
    opacity: 0,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOn: {
    borderColor: colors.black,
    backgroundColor: colors.black,
  },
  dotHere: {
    borderColor: colors.borderStrong,
  },
  dotBad: {
    borderColor: colors.red,
    backgroundColor: colors.red,
  },
  cross: {
    fontFamily: fontFamily.sansBold,
    fontSize: 14,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.white,
  },
  label: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
    textAlign: 'center',
  },
  labelHere: {
    fontFamily: fontFamily.sansSemiBold,
    fontWeight: '600',
    color: colors.text,
  },
  labelBad: {
    color: colors.dangerText,
  },
  caption: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
});
