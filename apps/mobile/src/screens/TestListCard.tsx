import { formatDate } from '@pulikkal/shared';
import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { groupByTestDay } from '../lib/test-lists';
import { Card } from '../ui/Card';
import { fontFamily } from '../ui/fonts';

export interface TestListCardProps<T> {
  title: string;
  students: readonly T[];
  dateOf: (student: T) => string | null;
  today: string;
  // The line of a list with no student. Without it such a list is not shown (MOB-MY-STUDENTS).
  emptyText?: string;
  onOpen: (student: T) => void;
  // What stands at the right of a row: the balance and "Remind" on MOB-HOME. Nothing for an instructor.
  trailing?: (student: T) => ReactNode;
}

// One of the two test lists, "Learner's tests" or "Driving tests" (docs/10 MOB-HOME and MOB-MY-STUDENTS,
// BR-DSH-08, D-107): the students under "Today", "Tomorrow" and "Next 7 days". Row: name, code and, under
// "Next 7 days", the date.
export function TestListCard<T extends { id: number; name: string; code: string }>({
  title,
  students,
  dateOf,
  today,
  emptyText,
  onOpen,
  trailing,
}: TestListCardProps<T>) {
  const groups = groupByTestDay(students, dateOf, today);
  if (groups.length === 0 && !emptyText) return null;
  return (
    <Card>
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        {title}
      </Text>
      {groups.length === 0 ? (
        <Text style={styles.muted} maxFontSizeMultiplier={1.3}>
          {emptyText}
        </Text>
      ) : (
        groups.map((group) => (
          <View key={group.bucket} style={styles.group}>
            <Text style={styles.heading} maxFontSizeMultiplier={1.3}>
              {group.label}
            </Text>
            {group.students.map((student) => {
              const date = dateOf(student);
              return (
                <View key={student.id} style={styles.row}>
                  <Pressable
                    onPress={() => onOpen(student)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.info, pressed && styles.pressed]}
                  >
                    <Text style={styles.name} maxFontSizeMultiplier={1.3}>
                      {student.name}
                    </Text>
                    <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                      {student.code}
                      {group.bucket === 'next_7_days' && date ? ` · ${formatDate(date)}` : ''}
                    </Text>
                  </Pressable>
                  {trailing?.(student)}
                </View>
              );
            })}
          </View>
        ))
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
    marginBottom: space[1],
  },
  group: {
    gap: space[1],
    marginTop: space[2],
  },
  heading: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[1],
  },
  info: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    gap: 2,
  },
  pressed: {
    backgroundColor: colors.muted,
  },
  name: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  muted: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textMuted,
  },
});
