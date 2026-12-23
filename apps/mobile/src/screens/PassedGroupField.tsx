import {
  GROUP_JOIN_LINES,
  NO_GROUP_FOR_DATE_LINE,
  groupJoinKind,
  type PassedGroupChoice,
} from '@pulikkal/shared';
import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { StyleSheet, Text, View } from 'react-native';
import { fontFamily } from '../ui/fonts';
import { Chip, GroupLabel } from './StudentFormScreen';

export interface PassedGroupFieldProps {
  label: string;
  /** The answer of EP-STU-20 for the student's gender; undefined while it loads or when it could not load. */
  choice: PassedGroupChoice | undefined;
  /** The chosen group, or null for no group. */
  value: number | null;
  /** Left out for an instructor, who sees the group and cannot change it (BR-GRP-12). */
  onChange?: (groupId: number | null) => void;
  /** Said when there is no group, in place of the office wording (the instructor's sentence). */
  noGroupText?: string;
  loadFailed?: boolean;
}

/**
 * The WhatsApp group shown before a pass is saved (docs/10 MOB-STUDENT-PROFILE and MOB-CLASS-TAP,
 * BR-GRP-12, D-103): the group of the student's gender and pass date, and under it what will happen
 * there. Office staff may choose another group of the same gender; while a group is suggested one chip
 * stays chosen. The words come from `packages/shared`.
 */
export function PassedGroupField({
  label,
  choice,
  value,
  onChange,
  noGroupText,
  loadFailed = false,
}: PassedGroupFieldProps) {
  if (!choice) {
    return (
      <View style={styles.block}>
        <GroupLabel label={label} />
        <Text style={styles.line} maxFontSizeMultiplier={1.3}>
          {loadFailed
            ? 'Could not load the WhatsApp groups. The student is placed in the group of this date.'
            : 'Finding the group…'}
        </Text>
      </View>
    );
  }

  const chosen = choice.options.find((option) => option.id === value) ?? null;
  const line = chosen ? GROUP_JOIN_LINES[groupJoinKind(chosen)] : (noGroupText ?? NO_GROUP_FOR_DATE_LINE);

  // An instructor, or nothing to choose from: the group is shown as text.
  if (!onChange || choice.options.length === 0) {
    return (
      <View style={styles.block}>
        <GroupLabel label={label} />
        {chosen ? (
          <Text style={styles.name} maxFontSizeMultiplier={1.3}>
            {chosen.name}
          </Text>
        ) : null}
        <Text style={styles.line} maxFontSizeMultiplier={1.3}>
          {line}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.block}>
      <GroupLabel label={label} required={choice.suggested_id !== null} />
      <View style={styles.chipRow} accessibilityRole="radiogroup">
        {choice.options.map((option) => (
          <Chip
            key={option.id}
            label={option.name}
            selected={value === option.id}
            onPress={() => onChange(option.id)}
          />
        ))}
        {/* With no suggested group the student may stay unplaced; with one, a group stays chosen. */}
        {choice.suggested_id === null ? (
          <Chip label="No group for this date" selected={value === null} onPress={() => onChange(null)} />
        ) : null}
      </View>
      <Text style={styles.line} maxFontSizeMultiplier={1.3}>
        {line}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: space[2],
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  name: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  line: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
