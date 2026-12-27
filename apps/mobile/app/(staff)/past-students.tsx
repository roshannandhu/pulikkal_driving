import {
  ApiError,
  formatDate,
  formatINR,
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  type StudentRow,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState, type ReactElement } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError } from '../../src/api';
import { useBackFallback } from '../../src/lib/back-navigation';
import {
  NO_PAST_FILTERS,
  activeFilterCount,
  pastStudentsQuery,
  type PastFilters,
} from '../../src/lib/past-filters';
import { PressScale } from '../../src/motion/PressScale';
import { Chip } from '../../src/screens/StudentFormScreen';
import { getCurrentBranchSlug } from '../../src/session';
import { Button } from '../../src/ui/Button';
import { DateField } from '../../src/ui/DateField';
import { EmptyState } from '../../src/ui/EmptyState';
import { Field } from '../../src/ui/Field';
import { Sheet } from '../../src/ui/Sheet';
import { Skeleton } from '../../src/ui/Skeleton';
import { fontFamily } from '../../src/ui/fonts';

// docs/10 MOB-PAST-STUDENTS: pages of 50, the search runs 300 ms after typing stops.
const PAGE_LIMIT = '50';
const SEARCH_DELAY_MS = 300;

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

function PastRow({ student, onPress }: { student: StudentRow; onPress: () => void }) {
  const balance = student.money.balance_paise;
  return (
    <PressScale accessibilityRole="button" onPress={onPress} style={styles.row}>
      <View style={styles.avatar} importantForAccessibility="no">
        <Text style={styles.avatarText} maxFontSizeMultiplier={1.3}>
          {initialsOf(student.name)}
        </Text>
      </View>
      <View style={styles.rowText}>
        <Text style={styles.name} maxFontSizeMultiplier={1.3}>
          {student.name}
        </Text>
        <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
          {student.code} ·{' '}
          {student.licence_no ? `Licence ${student.licence_no}` : 'No licence number'}
        </Text>
        <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
          {student.licence_issued_on ? `Issued ${formatDate(student.licence_issued_on)}` : 'Not issued'}
          {' · '}Joined {formatDate(student.enrol_date)}
        </Text>
        {student.instructor ? (
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {student.instructor.name}
          </Text>
        ) : null}
        {balance > 0 ? (
          <Text style={styles.balance} maxFontSizeMultiplier={1.3}>
            {formatINR(balance)}
          </Text>
        ) : null}
      </View>
      <Text style={styles.chevron} importantForAccessibility="no">
        ›
      </Text>
    </PressScale>
  );
}

// MOB-PAST-STUDENTS (docs/10, BR-STU-15, BR-STU-16, D-091): find a finished student years later by licence
// number, joining date, instructor and other filters. Staff and Super Admin only.
export default function PastStudentsScreen() {
  const router = useRouter();
  useBackFallback('/(staff)/(tabs)/more');
  const branchSlug = getCurrentBranchSlug() ?? '';
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<PastFilters>(NO_PAST_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const foldersQuery = useQuery({
    queryKey: ['b', branchSlug, 'students', 'past-folders'],
    queryFn: () => api.epStu16(),
    enabled: Boolean(branchSlug),
  });
  const settingsQuery = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });

  const listQuery = useInfiniteQuery({
    queryKey: ['b', branchSlug, 'students', 'past', query, filters],
    queryFn: ({ pageParam }) =>
      api.epStu01({ ...pastStudentsQuery(filters, query), limit: PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled: Boolean(branchSlug),
  });

  const rows: StudentRow[] = [];
  for (const page of listQuery.data?.pages ?? []) {
    for (const student of page.items) {
      if ('money' in student) rows.push(student);
    }
  }

  // A failed refresh or next page keeps the rows on screen and says why.
  useEffect(() => {
    if (listQuery.isError && listQuery.data) handleMobileApiError(listQuery.error);
  }, [listQuery.isError, listQuery.error, listQuery.data]);

  const filterCount = activeFilterCount(filters);
  const filtered = query !== '' || filterCount > 0 || filters.folder !== 'all';
  const folders = foldersQuery.data;
  const classes = settingsQuery.data?.licence_classes ?? [];

  const folderChips: { key: string; label: string; value: PastFilters['folder'] }[] = folders
    ? [
        { key: 'all', label: `All · ${folders.total}`, value: 'all' },
        ...folders.items.map((folder) => ({
          key: folder.instructor ? String(folder.instructor.id) : 'none',
          label: `${folder.instructor ? folder.instructor.name : 'No instructor'} · ${folder.count}`,
          value: folder.instructor ? folder.instructor.id : ('none' as const),
        })),
      ]
    : [];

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
        message={listQuery.error instanceof ApiError ? listQuery.error.message : 'Could not load students.'}
        actionLabel="Retry"
        onAction={() => void listQuery.refetch()}
      />
    );
  } else {
    emptyContent = (
      <EmptyState message={filtered ? 'No past student matches' : 'No past students yet.'} />
    );
  }

  function patch(changes: Partial<PastFilters>) {
    setFilters((current) => ({ ...current, ...changes }));
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerTitle: 'Past students' }} />
      <FlatList
        data={rows}
        keyExtractor={(student) => String(student.id)}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching}
            onRefresh={() => void listQuery.refetch()}
            tintColor={colors.red}
          />
        }
        onEndReached={() => {
          if (listQuery.hasNextPage && !listQuery.isFetchingNextPage) void listQuery.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={styles.header}>
            <Field
              placeholder="Name, phone, code or licence number"
              value={search}
              onChangeText={setSearch}
              accessibilityLabel="Search past students"
              autoCapitalize="none"
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {folderChips.map((chip) => (
                <Chip
                  key={chip.key}
                  label={chip.label}
                  selected={filters.folder === chip.value}
                  onPress={() => patch({ folder: chip.value })}
                />
              ))}
            </ScrollView>
            <Button
              label={filterCount > 0 ? `Filters (${filterCount})` : 'Filters'}
              variant="secondary"
              size="md"
              onPress={() => setSheetOpen(true)}
            />
          </View>
        }
        ListEmptyComponent={emptyContent}
        renderItem={({ item }) => (
          <PastRow student={item} onPress={() => router.push(`/(staff)/students/${item.id}`)} />
        )}
      />

      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Filters"
        footer={
          <>
            <Button label="Show students" fullWidth onPress={() => setSheetOpen(false)} />
            <Button
              label="Clear"
              variant="secondary"
              fullWidth
              disabled={filterCount === 0}
              onPress={() => setFilters((current) => ({ ...NO_PAST_FILTERS, folder: current.folder }))}
            />
          </>
        }
      >
        <Text style={styles.sheetLabel} maxFontSizeMultiplier={1.3}>
          Type
        </Text>
        <View style={styles.chipRow}>
          {STUDENT_CATEGORIES.map((category) => (
            <Chip
              key={category}
              label={studentCategoryLabel(category)}
              selected={filters.type === category}
              onPress={() => patch({ type: filters.type === category ? null : category })}
            />
          ))}
        </View>
        <Text style={styles.sheetLabel} maxFontSizeMultiplier={1.3}>
          Licence class
        </Text>
        <View style={styles.chipRow}>
          {classes.map((item) => (
            <Chip
              key={item.code}
              label={item.label}
              selected={filters.licenceClass === item.code}
              onPress={() => patch({ licenceClass: filters.licenceClass === item.code ? null : item.code })}
            />
          ))}
        </View>
        <Text style={styles.sheetLabel} maxFontSizeMultiplier={1.3}>
          Gender
        </Text>
        <View style={styles.chipRow}>
          <Chip
            label="Boys"
            selected={filters.gender === 'male'}
            onPress={() => patch({ gender: filters.gender === 'male' ? null : 'male' })}
          />
          <Chip
            label="Girls"
            selected={filters.gender === 'female'}
            onPress={() => patch({ gender: filters.gender === 'female' ? null : 'female' })}
          />
        </View>
        <DateField label="Joined from" value={filters.enrolFrom} onChange={(iso) => patch({ enrolFrom: iso })} />
        <DateField label="Joined to" value={filters.enrolTo} onChange={(iso) => patch({ enrolTo: iso })} />
        <DateField
          label="Licence issued from"
          value={filters.licenceFrom}
          onChange={(iso) => patch({ licenceFrom: iso })}
        />
        <DateField
          label="Licence issued to"
          value={filters.licenceTo}
          onChange={(iso) => patch({ licenceTo: iso })}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { gap: space[2] },
  content: { padding: space[4], gap: space[2], paddingBottom: space[10] },
  header: { gap: space[3], marginBottom: space[1] },
  chips: { flexDirection: 'row', gap: space[2], paddingRight: space[4] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  sheetLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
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
  avatar: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.muted,
  },
  avatarText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  rowText: { flex: 1, gap: 2 },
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
  balance: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.red,
  },
  chevron: { fontFamily: fontFamily.sans, fontSize: 22, color: colors.textMuted },
});
