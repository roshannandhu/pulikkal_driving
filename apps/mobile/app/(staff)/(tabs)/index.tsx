import { formatDate, formatINR, monthOf, todayIST, type Alert } from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api } from '../../../src/api';
import { CountUpText } from '../../../src/motion/CountUpText';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { Gauge } from '../../../src/ui/Gauge';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';
import { fontFamily } from '../../../src/ui/fonts';

export default function StaffHomeScreen() {
  const router = useRouter();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const month = monthOf(todayIST());
  const animateKey = `${branchSlug}:${month}`;

  const [alertsOpen, setAlertsOpen] = useState(false);
  const [paySearchOpen, setPaySearchOpen] = useState(false);
  const [payQuery, setPayQuery] = useState('');

  const dashQuery = useQuery({
    queryKey: ['b', branchSlug, 'dashboard', month],
    queryFn: () => api.epDash01({ month }),
    enabled: Boolean(branchSlug),
  });

  const alertsQuery = useQuery({
    queryKey: ['b', branchSlug, 'alerts'],
    queryFn: () => api.epDash03(),
    enabled: Boolean(branchSlug),
  });

  const searchQuery = useQuery({
    queryKey: ['b', branchSlug, 'search', payQuery.trim()],
    queryFn: () => api.epDash04({ q: payQuery.trim() }),
    enabled: paySearchOpen && payQuery.trim().length >= 2 && Boolean(branchSlug),
  });

  function openAlert(alert: Alert) {
    setAlertsOpen(false);
    const code = alert.code;
    if (code === 'TEST_SOON_DUE') {
      router.push('/(staff)/(tabs)/payments');
    } else if (code === 'NO_INSTRUCTOR') {
      router.push({ pathname: '/(staff)/(tabs)/students', params: { instructor_id: 'none' } });
    } else if (code === 'WA_INVALID_NUMBERS') {
      router.push({ pathname: '/(staff)/(tabs)/students', params: { wa: 'invalid' } });
    } else if (code.startsWith('WA_')) {
      router.push('/(staff)/whatsapp');
    } else if (code === 'PASSED_NO_GROUP' || code === 'GROUP_FAILED') {
      router.push('/(staff)/groups');
    } else {
      toast.info(alert.message);
    }
  }

  function handleRefresh() {
    void dashQuery.refetch();
    void alertsQuery.refetch();
  }

  const alerts = alertsQuery.data?.items ?? [];
  const refreshing = dashQuery.isRefetching || alertsQuery.isRefetching;

  if (dashQuery.isLoading) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.grid}>
          <Skeleton height={86} width="48%" />
          <Skeleton height={86} width="48%" />
          <Skeleton height={86} width="48%" />
          <Skeleton height={86} width="48%" />
        </View>
        <Skeleton height={180} />
        <Skeleton height={120} />
      </ScrollView>
    );
  }

  if (dashQuery.isError || !dashQuery.data) {
    return (
      <View style={styles.screen}>
        <EmptyState
          message="Could not load dashboard."
          subtitle="Check the connection and try again."
          actionLabel="Retry"
          onAction={handleRefresh}
        />
      </View>
    );
  }

  const dash = dashQuery.data;
  // F22-S02/S03 compile fix only (`tests` replaces `tests_soon`, D-107): the two lists of BR-DSH-08
  // are built in the Android screens step.
  const testsSoon = dash.tests.driving.filter((s) => s.money.balance_paise > 0).slice(0, 5);
  const recentActivity = dash.activity.slice(0, 5);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.red} />
      }
    >
      {alerts.length > 0 ? (
        <Card style={styles.alertCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
              Alerts ({alerts.length})
            </Text>
            {alerts.length > 3 ? (
              <Pressable
                onPress={() => setAlertsOpen(true)}
                accessibilityRole="button"
                style={styles.linkTouch}
              >
                <Text style={styles.linkText} maxFontSizeMultiplier={1.3}>
                  View all
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.alertList}>
            {alerts.slice(0, 3).map((alert, idx) => (
              <Pressable
                key={`${alert.code}-${idx}`}
                onPress={() => openAlert(alert)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.alertRow, pressed && styles.rowPressed]}
              >
                <Badge
                  label={alert.level === 'danger' ? 'Action' : 'Note'}
                  tone={alert.level === 'danger' ? 'danger' : alert.level === 'warning' ? 'warning' : 'info'}
                />
                <Text style={styles.alertText} maxFontSizeMultiplier={1.3}>
                  {alert.message}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      <View style={styles.grid}>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel} maxFontSizeMultiplier={1.3}>
            Fee income
          </Text>
          <CountUpText
            value={dash.month.fee_income_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={styles.statValue}
          />
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel} maxFontSizeMultiplier={1.3}>
            Expenses
          </Text>
          <CountUpText
            value={dash.month.expenses_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={styles.statValue}
          />
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel} maxFontSizeMultiplier={1.3}>
            Net
          </Text>
          <CountUpText
            value={dash.month.net_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={styles.statValue}
          />
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel} maxFontSizeMultiplier={1.3}>
            Outstanding
          </Text>
          <CountUpText
            value={dash.now.outstanding_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={[styles.statValue, styles.statDanger]}
          />
        </Card>
      </View>

      <Card variant="dark">
        <Gauge ratio={dash.now.collection_ratio} label="Collection" animateKey={animateKey} />
      </Card>

      <View style={styles.quickRow}>
        <Button
          label="Add student"
          variant="primary"
          size="md"
          style={styles.quickBtn}
          onPress={() => router.push('/(staff)/students/new')}
        />
        <Button
          label="Record payment"
          variant="dark"
          size="md"
          style={styles.quickBtn}
          onPress={() => {
            setPayQuery('');
            setPaySearchOpen(true);
          }}
        />
        <Button
          label="Add expense"
          variant="secondary"
          size="md"
          style={styles.quickBtn}
          onPress={() => router.push('/(staff)/money/new')}
        />
      </View>

      <Card>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
            Test soon, balance due
          </Text>
          <Pressable
            onPress={() => router.push('/(staff)/(tabs)/payments')}
            accessibilityRole="button"
            style={styles.linkTouch}
          >
            <Text style={styles.linkText} maxFontSizeMultiplier={1.3}>
              See all
            </Text>
          </Pressable>
        </View>
        {testsSoon.length === 0 ? (
          <Text style={styles.mutedText} maxFontSizeMultiplier={1.3}>
            No tests in the next 7 days with fees due.
          </Text>
        ) : (
          <View style={styles.list}>
            {testsSoon.map((s) => (
              <View key={s.id} style={styles.listRow}>
                <View style={styles.listInfo}>
                  <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
                    {s.name}
                  </Text>
                  <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                    {s.code}
                    {s.test_date ? ` · Test ${formatDate(s.test_date)}` : ''}
                  </Text>
                </View>
                <Text style={styles.balanceText} maxFontSizeMultiplier={1.3}>
                  {formatINR(s.money.balance_paise)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Recent activity
        </Text>
        {recentActivity.length === 0 ? (
          <Text style={styles.mutedText} maxFontSizeMultiplier={1.3}>
            Nothing recorded yet.
          </Text>
        ) : (
          <View style={styles.list}>
            {recentActivity.map((entry) => (
              <View key={entry.id} style={styles.activityRow}>
                <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
                  {entry.summary}
                </Text>
                <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                  {entry.actor_name} · {formatDate(entry.at.slice(0, 10))}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Sheet
        visible={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        title={`Alerts (${alerts.length})`}
        footer={
          <Button label="Close" variant="secondary" fullWidth onPress={() => setAlertsOpen(false)} />
        }
      >
        {alerts.map((alert, idx) => (
          <Pressable
            key={`${alert.code}-sheet-${idx}`}
            onPress={() => openAlert(alert)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.alertRow, pressed && styles.rowPressed]}
          >
            <Badge
              label={alert.level === 'danger' ? 'Action' : 'Note'}
              tone={alert.level === 'danger' ? 'danger' : alert.level === 'warning' ? 'warning' : 'info'}
            />
            <Text style={styles.alertText} maxFontSizeMultiplier={1.3}>
              {alert.message}
            </Text>
          </Pressable>
        ))}
      </Sheet>

      <Sheet
        visible={paySearchOpen}
        onClose={() => setPaySearchOpen(false)}
        title="Record payment"
        footer={
          <Button label="Cancel" variant="ghost" fullWidth onPress={() => setPaySearchOpen(false)} />
        }
      >
        <Field
          label="Find student"
          placeholder="Type name, code or phone…"
          value={payQuery}
          onChangeText={setPayQuery}
        />
        {payQuery.trim().length < 2 ? (
          <Text style={styles.mutedText} maxFontSizeMultiplier={1.3}>
            Type at least 2 characters to search.
          </Text>
        ) : searchQuery.isLoading ? (
          <Skeleton height={48} />
        ) : (searchQuery.data?.items.length ?? 0) === 0 ? (
          <Text style={styles.mutedText} maxFontSizeMultiplier={1.3}>
            No student found.
          </Text>
        ) : (
          <View style={styles.list}>
            {searchQuery.data!.items.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => {
                  setPaySearchOpen(false);
                  router.push(`/(staff)/students/${s.id}/pay`);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
              >
                <View style={styles.listInfo}>
                  <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
                    {s.name}
                  </Text>
                  <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                    {s.code} · {s.whatsapp}
                  </Text>
                </View>
                <Text style={styles.linkText} maxFontSizeMultiplier={1.3}>
                  Select
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: space[4],
    gap: space[4],
    paddingBottom: space[10],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  statCard: {
    width: '47.5%',
    flexGrow: 1,
    gap: space[1],
  },
  statLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  statValue: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.kpi.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  statDanger: {
    color: colors.dangerText,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  quickBtn: {
    flexGrow: 1,
  },
  alertCard: {
    gap: space[2],
  },
  alertList: {
    gap: space[2],
  },
  alertRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderRadius: radius.sm,
    backgroundColor: colors.subtle,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  alertText: {
    flex: 1,
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.text,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space[2],
  },
  sectionTitle: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
    marginBottom: space[1],
  },
  linkTouch: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: space[1],
  },
  linkText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.red,
  },
  list: {
    gap: space[2],
  },
  listRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[2],
  },
  activityRow: {
    gap: 2,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[2],
  },
  listInfo: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  rowMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  balanceText: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.dangerText,
  },
  mutedText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textMuted,
  },
  rowPressed: {
    backgroundColor: colors.muted,
  },
});
