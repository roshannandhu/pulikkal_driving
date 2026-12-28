import {
  ApiError,
  STAGE_LABELS,
  categoryHasLicence,
  formatINR,
  todayIST,
  upcomingTests,
  type StudentLite,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { nonApiErrorText } from '../../../src/lib/error-text';
import { api } from '../../../src/api';
import { ListStagger } from '../../../src/motion/ListStagger';
import { PressScale } from '../../../src/motion/PressScale';
import { TestListCard } from '../../../src/screens/TestListCard';
import { getCurrentBranchSlug, useSession } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { Ring } from '../../../src/ui/Ring';
import { Skeleton } from '../../../src/ui/Skeleton';
import { fontFamily } from '../../../src/ui/fonts';

// Progress texts of BR-CLS-09 (docs/04). The API sends the status; the app only names it.
const PROGRESS_LABEL: Record<StudentLite['classes']['class_status'], string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  almost: 'Almost completed',
  completed: 'Completed',
};

// Name or code contains the text. A phone matches by its digits when the text has no letters.
function matchesSearch(student: StudentLite, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (q === '') return true;
  if (student.name.toLowerCase().includes(q) || student.code.toLowerCase().includes(q)) return true;
  const digits = q.replace(/\D/g, '');
  return (
    digits !== '' &&
    !/[a-z]/.test(q) &&
    [student.whatsapp, student.alt_phone ?? ''].some((phone) => phone.includes(digits))
  );
}

// Not completed first, then by name (docs/10, MOB-MY-STUDENTS).
function byNotCompletedThenName(a: StudentLite, b: StudentLite): number {
  const aDone = a.classes.class_status === 'completed' ? 1 : 0;
  const bDone = b.classes.class_status === 'completed' ? 1 : 0;
  return aDone - bDone || a.name.localeCompare(b.name);
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <Card style={styles.figure}>
      <Text style={styles.figureLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <Text style={styles.figureValue} maxFontSizeMultiplier={1.3}>
        {value}
      </Text>
    </Card>
  );
}

// ListStagger fades in only the rows whose index is below this value.
const NO_FADE_INDEX = 8;

function StudentRow({
  student,
  index,
  fadeIn,
  onPress,
}: {
  student: StudentLite;
  index: number;
  fadeIn: boolean;
  onPress: () => void;
}) {
  // Decided once, at mount. A later search or refresh must not change it: that would remount the
  // row and replay its fade-in and its ring.
  const [staggerIndex] = useState(() => (fadeIn ? index : NO_FADE_INDEX));
  return (
    <ListStagger index={staggerIndex}>
      <PressScale accessibilityRole="button" onPress={onPress} style={styles.row}>
        <Ring
          completed={student.classes.completed_classes}
          total={student.classes.total_classes}
          size="row"
        />
        <View style={styles.rowText}>
          <Text style={styles.name} maxFontSizeMultiplier={1.3}>
            {student.name}
          </Text>
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {student.code} · {student.licence_class}
          </Text>
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {PROGRESS_LABEL[student.classes.class_status]}
          </Text>
          {/* D-116: the licence stage, for the types with a licence. */}
          {categoryHasLicence(student.category) ? (
            <Badge label={STAGE_LABELS[student.stage]} style={styles.stage} />
          ) : null}
          {student.balance_paise > 0 ? (
            <Text style={styles.balance} maxFontSizeMultiplier={1.3}>
              Balance {formatINR(student.balance_paise)}
            </Text>
          ) : null}
        </View>
        <Text style={styles.chevron} importantForAccessibility="no">
          ›
        </Text>
      </PressScale>
    </ListStagger>
  );
}

export default function InstructorStudentsScreen() {
  const router = useRouter();
  const branchSlug = getCurrentBranchSlug() ?? '';
  // BR-STU-18, D-093: "Add student" is drawn only while the owner allows at least one type.
  const { instructor } = useSession();
  const canAddStudents = (instructor?.add_students.length ?? 0) > 0;
  const [search, setSearch] = useState('');
  // Rows fade in on the first load only (docs/10, MOB-MY-STUDENTS). Rows that mount later show at once.
  const [fadeInRows, setFadeInRows] = useState(true);

  const listQuery = useQuery({
    queryKey: ['b', branchSlug, 'instructor-dashboard'],
    queryFn: () => api.epDash02(),
    enabled: Boolean(branchSlug),
  });

  const itemCount = listQuery.data?.items.length ?? 0;
  useEffect(() => {
    if (itemCount > 0) setFadeInRows(false);
  }, [itemCount]);

  if (listQuery.isLoading) {
    return (
      <View style={styles.loading}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={72} />
        ))}
      </View>
    );
  }

  const dash = listQuery.data;
  if (!dash) {
    const message =
      listQuery.error instanceof ApiError ? listQuery.error.message : nonApiErrorText(listQuery.error);
    return (
      <View style={styles.screen}>
        <EmptyState message={message} actionLabel="Retry" onAction={() => void listQuery.refetch()} />
      </View>
    );
  }

  const visible = dash.items.filter((s) => matchesSearch(s, search)).sort(byNotCompletedThenName);
  const today = todayIST();
  const tests = upcomingTests(dash.items, today);

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={visible}
      keyExtractor={(s) => String(s.id)}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={listQuery.isRefetching}
          onRefresh={() => void listQuery.refetch()}
          tintColor={colors.red}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          {canAddStudents ? (
            <Button
              label="Add student"
              variant="primary"
              size="md"
              fullWidth
              onPress={() => router.push('/(instructor)/students/new')}
            />
          ) : null}
          <View style={styles.figures}>
            <Figure label="Students" value={dash.students} />
            <Figure label="Marked today" value={dash.marked_today} />
            <Figure label="Marked this month" value={dash.marked_this_month} />
            <Figure label="Almost done" value={dash.almost_done} />
          </View>
          {/* BR-DSH-08, D-107: the two test lists of own students, built here from `items`. No amount and
              no button; a list with no student is not shown. */}
          <TestListCard
            title="Learner's tests"
            students={tests.learners}
            dateOf={(s) => s.learners_test_date}
            today={today}
            onOpen={(s) => router.push(`/(instructor)/students/${s.id}`)}
          />
          <TestListCard
            title="Driving tests"
            students={tests.driving}
            dateOf={(s) => s.test_date}
            today={today}
            onOpen={(s) => router.push(`/(instructor)/students/${s.id}`)}
          />
          <Field
            placeholder="Type name, code or phone…"
            value={search}
            onChangeText={setSearch}
            accessibilityLabel="Search students"
          />
        </View>
      }
      ListEmptyComponent={
        dash.items.length === 0 ? (
          <EmptyState message="No students are assigned to you yet. Ask the office." />
        ) : (
          <EmptyState message="No student matches" />
        )
      }
      renderItem={({ item, index }) => (
        <StudentRow
          student={item}
          index={index}
          fadeIn={fadeInRows}
          onPress={() => router.push(`/(instructor)/students/${item.id}`)}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loading: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: space[4],
    gap: space[2],
  },
  content: {
    padding: space[4],
    gap: space[2],
    paddingBottom: space[10],
  },
  header: {
    gap: space[3],
    marginBottom: space[1],
  },
  figures: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  figure: {
    width: '47.5%',
    flexGrow: 1,
    gap: space[1],
  },
  figureLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  figureValue: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textMuted,
  },
  stage: {
    alignSelf: 'flex-start',
  },
  balance: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.red,
  },
  chevron: {
    fontFamily: fontFamily.sans,
    fontSize: 22,
    color: colors.textMuted,
  },
});
