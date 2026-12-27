import {
  ApiError,
  formatDate,
  formatTimeForMessage,
  todayIST,
  type SafetyClass,
  type SafetyClassStatus,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api } from '../../../src/api';
import { useBackFallback } from '../../../src/lib/back-navigation';
import { ListStagger } from '../../../src/motion/ListStagger';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge, type BadgeTone } from '../../../src/ui/Badge';
import { EmptyState } from '../../../src/ui/EmptyState';
import { fontFamily } from '../../../src/ui/fonts';
import { Skeleton } from '../../../src/ui/Skeleton';

const PAGE_LIMIT = '50';
const NO_FADE_INDEX = 8;

const STATUS_META: Record<SafetyClassStatus, { label: string; tone: BadgeTone }> = {
  scheduled: { label: 'Scheduled', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

function SafetyClassRow({
  item,
  index,
  fadeIn,
  onPress,
}: {
  item: SafetyClass;
  index: number;
  fadeIn: boolean;
  onPress: () => void;
}) {
  const [staggerIndex] = useState(() => (fadeIn ? index : NO_FADE_INDEX));
  const status = STATUS_META[item.status];

  return (
    <ListStagger index={staggerIndex}>
      <PressScale accessibilityRole="button" onPress={onPress} style={styles.row}>
        <View style={styles.rowTop}>
          <Text style={styles.rowName} maxFontSizeMultiplier={1.3}>
            {item.name}
          </Text>
          <Badge label={status.label} tone={status.tone} />
        </View>
        <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
          {formatDate(item.class_date)} · {formatTimeForMessage(item.start_time)}
          {item.place ? ` · ${item.place}` : ''}
        </Text>
        <Text style={styles.counts} maxFontSizeMultiplier={1.3}>
          Invited {item.counts.invited} · Present {item.counts.present} · Absent{' '}
          {item.counts.absent}
        </Text>
      </PressScale>
    </ListStagger>
  );
}

// MOB-SAFETY list: Road Safety Classes, upcoming first (docs/10 §6, EP-SAF-01, BR-SAF-01 to BR-SAF-09).
export default function SafetyClassListScreen() {
  const router = useRouter();
  useBackFallback('/(staff)/(tabs)/more');
  const branchSlug = getCurrentBranchSlug() ?? '';
  const today = todayIST();
  const [fadeInRows, setFadeInRows] = useState(true);

  const listQuery = useInfiniteQuery({
    queryKey: ['b', branchSlug, 'safety'],
    queryFn: ({ pageParam }) => api.epSaf01({ limit: PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(branchSlug),
  });

  const pages = listQuery.data?.pages;

  const sortedItems = useMemo<SafetyClass[]>(() => {
    const all: SafetyClass[] = [];
    for (const page of pages ?? []) {
      all.push(...page.items);
    }
    const upcoming: SafetyClass[] = [];
    const past: SafetyClass[] = [];
    for (const cls of all) {
      if (cls.status === 'scheduled' && cls.class_date >= today) {
        upcoming.push(cls);
      } else {
        past.push(cls);
      }
    }
    upcoming.sort(
      (a, b) => a.class_date.localeCompare(b.class_date) || a.start_time.localeCompare(b.start_time),
    );
    past.sort(
      (a, b) => b.class_date.localeCompare(a.class_date) || b.start_time.localeCompare(a.start_time),
    );
    return [...upcoming, ...past];
  }, [pages, today]);

  useEffect(() => {
    if (sortedItems.length > 0) setFadeInRows(false);
  }, [sortedItems.length]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerTitle: 'Road Safety Class' }} />
      <FlatList
        contentContainerStyle={styles.content}
        data={sortedItems}
        keyExtractor={(item) => String(item.id)}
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
        ListEmptyComponent={
          listQuery.isLoading ? (
            <View style={styles.loadingList}>
              <Skeleton height={88} />
              <Skeleton height={88} />
              <Skeleton height={88} />
            </View>
          ) : listQuery.isError ? (
            <EmptyState
              message={
                listQuery.error instanceof ApiError
                  ? listQuery.error.message
                  : 'Could not load Road Safety Classes.'
              }
              actionLabel="Retry"
              onAction={() => void listQuery.refetch()}
            />
          ) : (
            <EmptyState message="No Road Safety Classes yet" />
          )
        }
        ListFooterComponent={listQuery.isFetchingNextPage ? <Skeleton height={88} /> : undefined}
        renderItem={({ item, index }) => (
          <SafetyClassRow
            item={item}
            index={index}
            fadeIn={fadeInRows}
            onPress={() => router.push(`/(staff)/safety/${item.id}`)}
          />
        )}
      />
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
    gap: space[3],
    paddingBottom: space[8],
  },
  loadingList: {
    gap: space[3],
  },
  row: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[4],
    gap: space[1] + 2,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  rowName: {
    flex: 1,
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  rowMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
  counts: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '500',
    color: colors.textMuted,
  },
});
