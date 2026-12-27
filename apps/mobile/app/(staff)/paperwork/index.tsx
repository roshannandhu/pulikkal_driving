import { ApiError, formatDate, formatINR, formatPhoneDisplay, jobStatusLabel, type Job } from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../../src/api';
import { useBackFallback } from '../../../src/lib/back-navigation';
import {
  JOB_STATUS_CHIPS,
  JOB_STATUS_TONE,
  NO_JOBS_TEXT,
  NO_KIND_TEXT,
  activeKinds,
  kindLabel,
  paidOfText,
  type JobStatusFilter,
} from '../../../src/lib/jobs';
import { ListStagger } from '../../../src/motion/ListStagger';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Skeleton } from '../../../src/ui/Skeleton';

// Pages of 50; the search runs 300 ms after typing stops, as on MOB-PAST-STUDENTS.
const PAGE_LIMIT = '50';
const SEARCH_DELAY_MS = 300;

// MOB-JOBS: the register of paperwork jobs (docs/10 §6, BR-JOB-08, D-108).
export default function JobsScreen() {
  const router = useRouter();
  useBackFallback('/(staff)/(tabs)/more');
  const branchSlug = getCurrentBranchSlug() ?? '';

  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<JobStatusFilter>('all');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const settingsQuery = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });
  const kinds = settingsQuery.data?.paperwork_kinds;
  // Only a settings answer with no active kind disables "+": while it loads, the button stays on.
  const noKind = settingsQuery.isSuccess && activeKinds(kinds).length === 0;

  const listQuery = useInfiniteQuery({
    queryKey: ['b', branchSlug, 'jobs', 'list', status, query],
    queryFn: ({ pageParam }) =>
      api.epJob01({
        status: status === 'all' ? undefined : status,
        q: query || undefined,
        limit: PAGE_LIMIT,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(branchSlug),
  });

  const items: Job[] = [];
  for (const page of listQuery.data?.pages ?? []) items.push(...page.items);
  const totals = listQuery.data?.pages[0]?.totals;

  const header = (
    <View style={styles.headerBlock}>
      <Field
        placeholder="Name, phone or vehicle number"
        accessibilityLabel="Search paperwork jobs"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        maxLength={120}
      />

      <View style={styles.totalsRow}>
        <Card style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            Received
          </Text>
          <Text style={[styles.totalValue, styles.received]} maxFontSizeMultiplier={1.3}>
            {formatINR(totals?.paid_paise ?? 0)}
          </Text>
        </Card>
        <Card style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            Balance
          </Text>
          <Text style={styles.totalValue} maxFontSizeMultiplier={1.3}>
            {formatINR(totals?.balance_paise ?? 0)}
          </Text>
        </Card>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {JOB_STATUS_CHIPS.map((chip) => (
          <Badge
            key={chip.key}
            label={chip.label}
            chip
            active={status === chip.key}
            onPress={() => setStatus(chip.key)}
          />
        ))}
      </ScrollView>

      {noKind ? (
        <Text style={styles.notice} maxFontSizeMultiplier={1.3}>
          {NO_KIND_TEXT}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerTitle: 'Paperwork' }} />
      <FlatList
        contentContainerStyle={styles.content}
        data={items}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching && !listQuery.isFetchingNextPage}
            onRefresh={() => void listQuery.refetch()}
            tintColor={colors.red}
          />
        }
        onEndReached={() => {
          if (listQuery.hasNextPage && !listQuery.isFetchingNextPage) void listQuery.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={header}
        ListEmptyComponent={
          listQuery.isLoading ? (
            <View style={styles.loadingList}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} height={96} />
              ))}
            </View>
          ) : listQuery.isError ? (
            <EmptyState
              message={listQuery.error instanceof ApiError ? listQuery.error.message : 'Could not load the jobs.'}
              actionLabel="Retry"
              onAction={() => void listQuery.refetch()}
            />
          ) : (
            <EmptyState message={NO_JOBS_TEXT} />
          )
        }
        ListFooterComponent={listQuery.isFetchingNextPage ? <Skeleton height={96} /> : undefined}
        renderItem={({ item, index }) => (
          <ListStagger index={index}>
            <PressScale
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/(staff)/paperwork/[id]', params: { id: String(item.id) } })
              }
              style={styles.row}
            >
              <View style={styles.rowInfo}>
                <View style={styles.titleRow}>
                  <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
                    {item.customer_name}
                  </Text>
                  <Badge label={jobStatusLabel(item.status)} tone={JOB_STATUS_TONE[item.status]} />
                </View>
                <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                  {formatPhoneDisplay(item.phone)}
                  {item.vehicle_no ? ` · ${item.vehicle_no}` : ''}
                </Text>
                <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                  {kindLabel(kinds, item.kind)} · {formatDate(item.received_on)}
                </Text>
                <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                  {paidOfText(item)}
                </Text>
              </View>
              <Text
                style={[styles.balance, item.balance_paise > 0 ? styles.balanceDue : styles.balanceNone]}
                maxFontSizeMultiplier={1.3}
              >
                {formatINR(item.balance_paise)}
              </Text>
            </PressScale>
          </ListStagger>
        )}
      />

      <PressScale
        accessibilityRole="button"
        accessibilityLabel="Add job"
        accessibilityState={{ disabled: noKind }}
        disabled={noKind}
        onPress={() => router.push('/(staff)/paperwork/new')}
        style={[styles.fab, noKind && styles.fabDisabled]}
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
  content: {
    padding: space[4],
    gap: space[2],
    paddingBottom: space[16] + space[4],
  },
  headerBlock: {
    gap: space[3],
    marginBottom: space[1],
  },
  totalsRow: {
    flexDirection: 'row',
    gap: space[3],
  },
  totalCard: {
    flex: 1,
    gap: 2,
  },
  totalLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  totalValue: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.kpi.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  received: {
    color: colors.successText,
  },
  chips: {
    gap: space[2],
  },
  notice: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.warningText,
  },
  loadingList: {
    gap: space[2],
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
    paddingVertical: space[3],
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  rowTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  rowMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  balance: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
  },
  balanceDue: {
    color: colors.red,
  },
  balanceNone: {
    color: colors.textMuted,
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
  fabDisabled: {
    opacity: 0.4,
  },
  fabText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '600',
    color: colors.white,
  },
});
