import {
  ApiError,
  formatINR,
  monthOf,
  todayIST,
  type SalaryOverviewItem,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api } from '../../../src/api';
import { useBackFallback } from '../../../src/lib/back-navigation';
import { formatMonthLabel, shiftMonth } from '../../../src/lib/month';
import { CountUpText } from '../../../src/motion/CountUpText';
import { ListStagger } from '../../../src/motion/ListStagger';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { fontFamily } from '../../../src/ui/fonts';
import { Skeleton } from '../../../src/ui/Skeleton';

const NO_FADE_INDEX = 8;

function StaffSalaryRow({
  item,
  index,
  fadeIn,
  onPress,
}: {
  item: SalaryOverviewItem;
  index: number;
  fadeIn: boolean;
  onPress: () => void;
}) {
  const [staggerIndex] = useState(() => (fadeIn ? index : NO_FADE_INDEX));
  const hasPending = item.pending_paise > 0;

  return (
    <ListStagger index={staggerIndex}>
      <PressScale accessibilityRole="button" onPress={onPress} style={styles.row}>
        <View style={styles.rowInfo}>
          <View style={styles.titleRow}>
            <Text style={styles.rowName} maxFontSizeMultiplier={1.3}>
              {item.staff.name}
            </Text>
            {!item.staff.active ? <Badge label="Inactive" tone="neutral" /> : null}
          </View>
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            {item.staff.designation} · Payable {formatINR(item.payable_paise)}
          </Text>
        </View>
        <View style={styles.rowEnd}>
          <Text
            style={[styles.pendingText, hasPending ? styles.pendingDue : styles.pendingPaid]}
            maxFontSizeMultiplier={1.3}
          >
            {hasPending ? formatINR(item.pending_paise) : 'Paid'}
          </Text>
          <Text style={styles.rowSub} maxFontSizeMultiplier={1.3}>
            {hasPending ? 'Pending' : `Paid ${formatINR(item.paid_paise)}`}
          </Text>
        </View>
      </PressScale>
    </ListStagger>
  );
}

// MOB-STAFF list: Staff and salary overview by month (docs/10 §6, EP-STF-08, BR-SAL-01 to BR-SAL-06).
export default function StaffSalaryListScreen() {
  const router = useRouter();
  useBackFallback('/(staff)/(tabs)/more');
  const branchSlug = getCurrentBranchSlug() ?? '';
  const currentMonth = monthOf(todayIST());
  const nextMonth = shiftMonth(currentMonth, 1);

  const [month, setMonth] = useState(currentMonth);
  const [fadeInRows, setFadeInRows] = useState(true);

  const overviewQuery = useQuery({
    queryKey: ['b', branchSlug, 'salary', 'overview', month],
    queryFn: () => api.epStf08({ month }),
    enabled: Boolean(branchSlug),
  });

  const items = overviewQuery.data?.items ?? [];
  const totals = overviewQuery.data?.totals ?? {
    payable_paise: 0,
    paid_paise: 0,
    pending_paise: 0,
    bonus_paise: 0,
  };

  useEffect(() => {
    if (items.length > 0) setFadeInRows(false);
  }, [items.length]);

  const animateKey = `${branchSlug}:${month}`;

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.monthBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => setMonth((m) => shiftMonth(m, -1))}
          style={styles.stepBtn}
        >
          <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
            ‹
          </Text>
        </Pressable>
        <Text style={styles.monthTitle} maxFontSizeMultiplier={1.3}>
          {formatMonthLabel(month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          disabled={month >= nextMonth}
          onPress={() => setMonth((m) => shiftMonth(m, 1))}
          style={[styles.stepBtn, month >= nextMonth && styles.stepDisabled]}
        >
          <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
            ›
          </Text>
        </Pressable>
      </View>

      <View style={styles.totalsRow}>
        <Card style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            Payable
          </Text>
          <CountUpText
            value={totals.payable_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={styles.totalValue}
          />
        </Card>
        <Card style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            Paid
          </Text>
          <CountUpText
            value={totals.paid_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={[styles.totalValue, styles.paidVal]}
          />
        </Card>
        <Card style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            Pending
          </Text>
          <CountUpText
            value={totals.pending_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={[styles.totalValue, totals.pending_paise > 0 && styles.pendingVal]}
          />
        </Card>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerTitle: 'Staff and salary' }} />
      <FlatList
        contentContainerStyle={styles.content}
        data={items}
        keyExtractor={(item) => String(item.staff.id)}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => void overviewQuery.refetch()}
            tintColor={colors.red}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          overviewQuery.isLoading ? (
            <View style={styles.loadingList}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} height={72} />
              ))}
            </View>
          ) : overviewQuery.isError ? (
            <EmptyState
              message={
                overviewQuery.error instanceof ApiError
                  ? overviewQuery.error.message
                  : 'Could not load staff salaries.'
              }
              actionLabel="Retry"
              onAction={() => void overviewQuery.refetch()}
            />
          ) : (
            <EmptyState message="Add staff on the web app" />
          )
        }
        renderItem={({ item, index }) => (
          <StaffSalaryRow
            item={item}
            index={index}
            fadeIn={fadeInRows}
            onPress={() => router.push(`/(staff)/staff/${item.staff.id}`)}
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
    gap: space[2],
    paddingBottom: space[8],
  },
  headerBlock: {
    gap: space[3],
    marginBottom: space[1],
  },
  monthBar: {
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
  monthTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  totalsRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  totalCard: {
    flex: 1,
    padding: space[3],
    gap: 2,
  },
  totalLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  totalValue: {
    fontFamily: fontFamily.display,
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
  paidVal: {
    color: colors.successText,
  },
  pendingVal: {
    color: colors.red,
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
  rowName: {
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
  rowEnd: {
    alignItems: 'flex-end',
    gap: 2,
  },
  pendingText: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
  },
  pendingDue: {
    color: colors.red,
  },
  pendingPaid: {
    color: colors.successText,
  },
  rowSub: {
    fontFamily: fontFamily.sans,
    fontSize: 11,
    color: colors.textMuted,
  },
});
