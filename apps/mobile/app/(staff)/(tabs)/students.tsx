import {
  STAGE_LABELS,
  categoryHasClasses,
  formatINR,
  studentMarkVariant,
  type StudentCategory,
  type StudentLite,
  type StudentRow,
  type StudentStage,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, type ReactElement } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { ListStagger } from '../../../src/motion/ListStagger';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { LicenceBadge } from '../../../src/ui/LicenceBadge';
import { Ring } from '../../../src/ui/Ring';
import { Skeleton } from '../../../src/ui/Skeleton';
import { fontFamily } from '../../../src/ui/fonts';

// docs/10 MOB-STUDENTS: pages of 50, the next page when the list reaches its end.
const PAGE_LIMIT = '50';
// docs/10 MOB-STUDENTS: the search runs 300 ms after typing stops.
const SEARCH_DELAY_MS = 300;
// M-list-stagger runs on the first 8 rows only (docs/10 section 10).
const NO_FADE_INDEX = 8;

type StudentFilter = { category?: StudentCategory; payment?: 'due' };
type ChipKey = 'all' | StudentCategory | 'balance_due';

// docs/10 MOB-STUDENTS chips, in the order of docs/07 section 8 (D-090). The query values come from docs/05
// EP-STU-01 (category, payment).
const CHIPS: { key: ChipKey; label: string; filter: StudentFilter }[] = [
  { key: 'all', label: 'All', filter: {} },
  { key: 'learning_licence', label: 'Learning + Licence', filter: { category: 'learning_licence' } },
  { key: 'learning', label: 'Learning', filter: { category: 'learning' } },
  { key: 'licence_only', label: 'Licence Only', filter: { category: 'licence_only' } },
  { key: 'balance_due', label: 'Balance due', filter: { payment: 'due' } },
];

// The staff answer carries the row shape (with money). Instructors get the lite shape.
function isStudentRow(student: StudentRow | StudentLite): student is StudentRow {
  return 'money' in student;
}

// docs/07 CMP-Avatar: the first letters of the first two words.
function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

// docs/07 CMP-LPlate: a white square with a red border and a red L, beside the name of a Learning student.
function LPlate() {
  return (
    <View style={styles.lPlate} accessibilityRole="image" accessibilityLabel="Learning student">
      <Text style={styles.lPlateText} maxFontSizeMultiplier={1.3}>
        L
      </Text>
    </View>
  );
}

// docs/10 MOB-STUDENTS: a warning dot marks a number that is not on WhatsApp (docs/07 flag label).
function WarningDot() {
  return (
    <View style={styles.warningDot} accessibilityRole="image" accessibilityLabel="Not on WhatsApp" />
  );
}

function StudentRowItem({
  student,
  index,
  fadeIn,
  onPress,
}: {
  student: StudentRow;
  index: number;
  fadeIn: boolean;
  onPress: () => void;
}) {
  // Decided once, at mount, as in the instructor list: a later search must not replay the fade-in.
  const [staggerIndex] = useState(() => (fadeIn ? index : NO_FADE_INDEX));
  // D-090: the L-plate and the ring belong to the two types with classes, the licence card to Licence Only.
  const hasClasses = categoryHasClasses(student.category);
  const balance = student.money.balance_paise;
  return (
    <ListStagger index={staggerIndex}>
      <PressScale accessibilityRole="button" onPress={onPress} style={styles.row}>
        <View style={styles.avatar} importantForAccessibility="no">
          <Text style={styles.avatarText} maxFontSizeMultiplier={1.3}>
            {initialsOf(student.name)}
          </Text>
        </View>
        <View style={styles.rowText}>
          <View style={styles.nameLine}>
            <Text style={styles.name} maxFontSizeMultiplier={1.3}>
              {student.name}
            </Text>
            {studentMarkVariant(student.category) === 'learning' ? <LPlate /> : <LicenceBadge />}
            {student.wa_invalid ? <WarningDot /> : null}
          </View>
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {student.code} · {student.licence_class}
          </Text>
        </View>
        <View style={styles.rowEnd}>
          {hasClasses && student.classes ? (
            <Ring
              completed={student.classes.completed_classes}
              total={student.classes.total_classes}
              size="sm"
            />
          ) : null}
          {balance > 0 ? (
            <Text style={styles.balance} maxFontSizeMultiplier={1.3}>
              {formatINR(balance)}
            </Text>
          ) : (
            <Text style={styles.paid} maxFontSizeMultiplier={1.3}>
              Paid
            </Text>
          )}
        </View>
      </PressScale>
    </ListStagger>
  );
}

export default function StaffStudentsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    group_id?: string;
    instructor_id?: string;
    wa?: 'invalid' | 'blocked';
    stage?: string;
  }>();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [chipKey, setChipKey] = useState<ChipKey>('all');
  const [groupFilter, setGroupFilter] = useState<string | undefined>(params.group_id);
  const [instructorFilter, setInstructorFilter] = useState<string | undefined>(
    params.instructor_id,
  );
  const [waFilter, setWaFilter] = useState<'invalid' | 'blocked' | undefined>(params.wa);
  // D-116: the alerts "Test failed" and "Test passed" open the list at that stage. Any other text is no filter.
  const stageFilter = params.stage && params.stage in STAGE_LABELS ? (params.stage as StudentStage) : undefined;
  // Rows fade in on the first load only (M-list-stagger, first page only).
  const [fadeInRows, setFadeInRows] = useState(true);

  useEffect(() => {
    setGroupFilter(params.group_id);
  }, [params.group_id]);

  useEffect(() => {
    setInstructorFilter(params.instructor_id);
  }, [params.instructor_id]);

  useEffect(() => {
    setWaFilter(params.wa);
  }, [params.wa]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const filter: StudentFilter = CHIPS.find((chip) => chip.key === chipKey)?.filter ?? {};

  const listQuery = useInfiniteQuery({
    queryKey: [
      'b',
      branchSlug,
      'students',
      chipKey,
      query,
      groupFilter ?? null,
      instructorFilter ?? null,
      waFilter ?? null,
      stageFilter ?? null,
    ],
    queryFn: ({ pageParam }) =>
      api.epStu01({
        ...filter,
        past: 'no',
        group_id: groupFilter,
        instructor_id: instructorFilter,
        wa: waFilter,
        stage: stageFilter,
        q: query || undefined,
        limit: PAGE_LIMIT,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled: Boolean(branchSlug),
  });

  const rows: StudentRow[] = [];
  for (const page of listQuery.data?.pages ?? []) {
    for (const student of page.items) {
      if (isStudentRow(student)) rows.push(student);
    }
  }

  const rowCount = rows.length;
  useEffect(() => {
    if (rowCount > 0) setFadeInRows(false);
  }, [rowCount]);

  // A failed refresh or next page keeps the rows on screen and says why.
  useEffect(() => {
    if (listQuery.isError && listQuery.data) handleMobileApiError(listQuery.error);
  }, [listQuery.isError, listQuery.error, listQuery.data]);

  const filtered =
    query !== '' ||
    chipKey !== 'all' ||
    Boolean(groupFilter) ||
    Boolean(instructorFilter) ||
    Boolean(waFilter) ||
    Boolean(stageFilter);
  let emptyContent: ReactElement;
  if (listQuery.isLoading) {
    emptyContent = (
      <View style={styles.loading}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={72} />
        ))}
      </View>
    );
  } else if (listQuery.isError && !listQuery.data) {
    emptyContent = (
      <EmptyState
        message="Could not load students."
        actionLabel="Retry"
        onAction={() => void listQuery.refetch()}
      />
    );
  } else {
    emptyContent = (
      <EmptyState
        message={filtered ? 'No student matches' : 'No students yet. Tap + to add the first one.'}
      />
    );
  }

  // The header stays mounted while the list loads, so the search field keeps its focus.
  const header = (
    <View style={styles.header}>
      <Field
        placeholder="Search students"
        value={search}
        onChangeText={setSearch}
        accessibilityLabel="Search students"
        autoCapitalize="none"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {groupFilter === 'none' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear Passed, no group filter"
            onPress={() => {
              setGroupFilter(undefined);
              router.setParams({ group_id: undefined });
            }}
            style={styles.chipHit}
          >
            <View style={[styles.chip, styles.chipOn]}>
              <Text style={[styles.chipText, styles.chipTextOn]} maxFontSizeMultiplier={1.3}>
                Passed, no group ×
              </Text>
            </View>
          </Pressable>
        ) : null}
        {instructorFilter === 'none' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear No instructor filter"
            onPress={() => {
              setInstructorFilter(undefined);
              router.setParams({ instructor_id: undefined });
            }}
            style={styles.chipHit}
          >
            <View style={[styles.chip, styles.chipOn]}>
              <Text style={[styles.chipText, styles.chipTextOn]} maxFontSizeMultiplier={1.3}>
                No instructor ×
              </Text>
            </View>
          </Pressable>
        ) : null}
        {waFilter === 'invalid' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear Not on WhatsApp filter"
            onPress={() => {
              setWaFilter(undefined);
              router.setParams({ wa: undefined });
            }}
            style={styles.chipHit}
          >
            <View style={[styles.chip, styles.chipOn]}>
              <Text style={[styles.chipText, styles.chipTextOn]} maxFontSizeMultiplier={1.3}>
                Not on WhatsApp ×
              </Text>
            </View>
          </Pressable>
        ) : null}
        {stageFilter ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${STAGE_LABELS[stageFilter]} filter`}
            onPress={() => router.setParams({ stage: undefined })}
            style={styles.chipHit}
          >
            <View style={[styles.chip, styles.chipOn]}>
              <Text style={[styles.chipText, styles.chipTextOn]} maxFontSizeMultiplier={1.3}>
                {STAGE_LABELS[stageFilter]} ×
              </Text>
            </View>
          </Pressable>
        ) : null}
        {CHIPS.map((chip) => {
          const selected = chip.key === chipKey;
          return (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setChipKey(chip.key)}
              style={styles.chipHit}
            >
              <View style={[styles.chip, selected ? styles.chipOn : styles.chipOff]}>
                <Text
                  style={[styles.chipText, selected ? styles.chipTextOn : styles.chipTextOff]}
                  maxFontSizeMultiplier={1.3}
                >
                  {chip.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.content}
        data={rows}
        keyExtractor={(student) => String(student.id)}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching && !listQuery.isFetchingNextPage}
            onRefresh={() => void listQuery.refetch()}
            tintColor={colors.red}
          />
        }
        onEndReached={() => {
          if (listQuery.hasNextPage && !listQuery.isFetchingNextPage) {
            void listQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={header}
        ListEmptyComponent={emptyContent}
        ListFooterComponent={listQuery.isFetchingNextPage ? <Skeleton height={72} /> : undefined}
        renderItem={({ item, index }) => (
          <StudentRowItem
            student={item}
            index={index}
            fadeIn={fadeInRows}
            onPress={() => router.push(`/(staff)/students/${item.id}`)}
          />
        )}
      />
      <PressScale
        accessibilityRole="button"
        accessibilityLabel="Add student"
        onPress={() => router.push('/(staff)/students/new')}
        style={styles.fab}
      >
        <Text style={styles.fabText} importantForAccessibility="no" maxFontSizeMultiplier={1.3}>
          +
        </Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loading: {
    gap: space[2],
  },
  content: {
    padding: space[4],
    gap: space[2],
    // Room below the last row for the + button (56 px at 16 px from the edge).
    paddingBottom: space[16] + space[4],
  },
  header: {
    gap: space[3],
    marginBottom: space[1],
  },
  chips: {
    gap: space[2],
  },
  chipHit: {
    minHeight: 44,
    justifyContent: 'center',
  },
  chip: {
    height: 28,
    borderRadius: radius.full,
    paddingHorizontal: space[3],
    justifyContent: 'center',
  },
  chipOn: {
    backgroundColor: colors.black,
  },
  chipOff: {
    backgroundColor: colors.muted,
  },
  chipText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
  },
  chipTextOn: {
    color: colors.white,
  },
  chipTextOff: {
    color: colors.textMuted,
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
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.white,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  name: {
    flexShrink: 1,
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  lPlate: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.red,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lPlateText: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '700',
    color: colors.red,
  },
  warningDot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.warning,
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textMuted,
  },
  rowEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  balance: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.red,
  },
  paid: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.successText,
  },
  fab: {
    position: 'absolute',
    right: space[4],
    bottom: space[4],
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '600',
    color: colors.white,
  },
});
