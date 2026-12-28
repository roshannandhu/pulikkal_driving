import {
  ApiError,
  formatINR,
  formatPhoneDisplay,
  monthOf,
  todayIST,
  type AdminOverviewBranch,
  type Sender,
  type SenderStatus,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api } from '../../src/api';
import { resetToRoute } from '../../src/lib/back-navigation';
import { formatMonthLabel, shiftMonth } from '../../src/lib/month';
import { removePushToken } from '../../src/lib/push-native';
import { CountUpText } from '../../src/motion/CountUpText';
import { ListStagger } from '../../src/motion/ListStagger';
import { PressScale } from '../../src/motion/PressScale';
import { clearSession, setSelectedBranch } from '../../src/session';
import { AccountCard } from '../../src/screens/AccountCard';
import { AppInfoCard } from '../../src/screens/AppInfoCard';
import { Badge, type BadgeTone } from '../../src/ui/Badge';
import { Button } from '../../src/ui/Button';
import { Card } from '../../src/ui/Card';
import { EmptyState } from '../../src/ui/EmptyState';
import { fontFamily } from '../../src/ui/fonts';
import { Sheet } from '../../src/ui/Sheet';
import { Skeleton } from '../../src/ui/Skeleton';

const NO_FADE_INDEX = 8;

const SENDER_STATUS_META: Record<SenderStatus, { label: string; tone: BadgeTone }> = {
  connected: { label: 'Connected', tone: 'success' },
  pairing: { label: 'Pairing', tone: 'info' },
  disconnected: { label: 'Disconnected', tone: 'danger' },
  logged_out: { label: 'Logged out', tone: 'danger' },
  unlinked: { label: 'Not linked', tone: 'neutral' },
};

function FigurePair({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'positive' | 'negative';
}) {
  return (
    <View style={styles.figCell}>
      <Text style={styles.figLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <Text
        style={[
          styles.figValue,
          tone === 'positive' && styles.positiveText,
          tone === 'negative' && styles.negativeText,
        ]}
        maxFontSizeMultiplier={1.3}
      >
        {value}
      </Text>
    </View>
  );
}

// MOB-ADMIN-OVERVIEW: both branches side by side for the owner (docs/10 §6, EP-ADM-07, BR-DSH-05).
// Combined figures come directly from EP-ADM-07 — never summed in the app. Request names no branch.
export default function AdminOverviewScreen() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const currentMonth = monthOf(todayIST());

  const [month, setMonth] = useState(currentMonth);
  const [fadeInCards, setFadeInCards] = useState(true);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview', month],
    queryFn: () => api.epAdm07({ month }, { branch: null }),
  });

  const data = overviewQuery.data;

  useEffect(() => {
    if (data) setFadeInCards(false);
  }, [data]);

  async function openBranch(slug: string) {
    queryClient.removeQueries({ queryKey: ['b'] });
    await setSelectedBranch(slug);
    resetToRoute(router, '/(staff)/(tabs)');
  }

  async function handleConfirmSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      // D-119: this phone's push token goes first; a failure does not block sign-out.
      await removePushToken();
      await api.epAuth03({ branch: null });
    } catch {
      // Clear local session even if sign-out call fails offline.
    }
    queryClient.clear();
    await clearSession(false);
    setSignOutOpen(false);
    setSigningOut(false);
    resetToRoute(router, '/login');
  }

  const animateKey = `admin:${month}`;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => void overviewQuery.refetch()}
            tintColor={colors.red}
          />
        }
      >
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
            disabled={month >= currentMonth}
            onPress={() => setMonth((m) => shiftMonth(m, 1))}
            style={[styles.stepBtn, month >= currentMonth && styles.stepDisabled]}
          >
            <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
              ›
            </Text>
          </Pressable>
        </View>

        {overviewQuery.isLoading ? (
          <View style={styles.stack}>
            <Skeleton height={156} />
            <Skeleton height={156} />
            <Skeleton height={156} />
            <Skeleton height={92} />
          </View>
        ) : overviewQuery.isError || !data ? (
          <EmptyState
            message={
              overviewQuery.error instanceof ApiError
                ? overviewQuery.error.message
                : 'Could not load overview.'
            }
            actionLabel="Retry"
            onAction={() => void overviewQuery.refetch()}
          />
        ) : (
          <>
            <ListStagger index={fadeInCards ? 0 : NO_FADE_INDEX}>
              <Card variant="dark" style={styles.combinedCard}>
                <Text style={styles.combinedTitle} maxFontSizeMultiplier={1.3}>
                  Both branches combined
                </Text>
                <View style={styles.grid}>
                  <View style={styles.darkCell}>
                    <Text style={styles.darkLabel} maxFontSizeMultiplier={1.3}>
                      Fee income
                    </Text>
                    <CountUpText
                      value={data.combined.month.fee_income_paise}
                      animateKey={animateKey}
                      formatter={(v) => formatINR(v)}
                      style={styles.darkValue}
                    />
                  </View>
                  <View style={styles.darkCell}>
                    <Text style={styles.darkLabel} maxFontSizeMultiplier={1.3}>
                      Expenses
                    </Text>
                    <CountUpText
                      value={data.combined.month.expenses_paise}
                      animateKey={animateKey}
                      formatter={(v) => formatINR(v)}
                      style={styles.darkValue}
                    />
                  </View>
                  <View style={styles.darkCell}>
                    <Text style={styles.darkLabel} maxFontSizeMultiplier={1.3}>
                      Net
                    </Text>
                    <CountUpText
                      value={data.combined.month.net_paise}
                      animateKey={animateKey}
                      formatter={(v) => formatINR(v)}
                      style={[
                        styles.darkValue,
                        data.combined.month.net_paise < 0 && styles.darkNeg,
                      ]}
                    />
                  </View>
                  <View style={styles.darkCell}>
                    <Text style={styles.darkLabel} maxFontSizeMultiplier={1.3}>
                      Outstanding
                    </Text>
                    <CountUpText
                      value={data.combined.now.outstanding_paise}
                      animateKey={animateKey}
                      formatter={(v) => formatINR(v)}
                      style={styles.darkValue}
                    />
                  </View>
                </View>
              </Card>
            </ListStagger>

            <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
              Branches
            </Text>

            {data.branches.map((item: AdminOverviewBranch, idx: number) => {
              const alertCount = item.alerts.length;
              const hasDanger = item.alerts.some((a) => a.level === 'danger');
              return (
                <ListStagger key={item.branch.id} index={fadeInCards ? idx + 1 : NO_FADE_INDEX}>
                  <PressScale
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${item.branch.name}`}
                    onPress={() => void openBranch(item.branch.slug)}
                    style={styles.branchCard}
                  >
                    <View style={styles.branchHeader}>
                      <Text style={styles.branchName} maxFontSizeMultiplier={1.3}>
                        {item.branch.name}
                      </Text>
                      <Text style={styles.openHint} maxFontSizeMultiplier={1.3}>
                        Open ›
                      </Text>
                    </View>

                    <View style={styles.grid}>
                      <FigurePair
                        label="Fee income"
                        value={formatINR(item.month.fee_income_paise)}
                      />
                      <FigurePair
                        label="Expenses"
                        value={formatINR(item.month.expenses_paise)}
                      />
                      <FigurePair
                        label="Net"
                        value={formatINR(item.month.net_paise)}
                        tone={
                          item.month.net_paise < 0
                            ? 'negative'
                            : item.month.net_paise > 0
                              ? 'positive'
                              : 'default'
                        }
                      />
                      <FigurePair
                        label="Outstanding"
                        value={formatINR(item.now.outstanding_paise)}
                      />
                    </View>

                    <View style={styles.branchFooter}>
                      <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                        {item.now.students_active} active{' '}
                        {item.now.students_active === 1 ? 'student' : 'students'}
                      </Text>
                      {alertCount > 0 ? (
                        <Badge
                          label={`${alertCount} ${alertCount === 1 ? 'alert' : 'alerts'}`}
                          tone={hasDanger ? 'danger' : 'warning'}
                        />
                      ) : (
                        <Badge label="No alerts" tone="success" />
                      )}
                    </View>
                  </PressScale>
                </ListStagger>
              );
            })}

            <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
              WhatsApp numbers
            </Text>

            {data.senders.length === 0 ? (
              <Card>
                <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                  No WhatsApp numbers set up. Manage numbers on the web app.
                </Text>
              </Card>
            ) : (
              data.senders.map((sender: Sender, idx: number) => {
                const st = SENDER_STATUS_META[sender.status];
                return (
                  <ListStagger
                    key={sender.id}
                    index={fadeInCards ? data.branches.length + idx + 1 : NO_FADE_INDEX}
                  >
                    <Card style={styles.senderCard}>
                      <View style={styles.senderTop}>
                        <View style={styles.senderInfo}>
                          <Text style={styles.senderLabel} maxFontSizeMultiplier={1.3}>
                            {sender.label}
                          </Text>
                          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                            {sender.phone ? formatPhoneDisplay(sender.phone) : 'Not linked'}
                          </Text>
                        </View>
                        <View style={styles.badgeRow}>
                          <Badge label={st.label} tone={st.tone} />
                          {sender.paused ? <Badge label="Paused" tone="warning" /> : null}
                        </View>
                      </View>
                      <Text style={styles.senderUsage} maxFontSizeMultiplier={1.3}>
                        {sender.sent_today} of {sender.per_day} today
                      </Text>
                    </Card>
                  </ListStagger>
                );
              })
            )}

            <Card style={styles.voidsCard}>
              <Text style={styles.voidsTitle} maxFontSizeMultiplier={1.3}>
                Cancelled payments this month
              </Text>
              <View style={styles.voidsRow}>
                <Text style={styles.voidsCount} maxFontSizeMultiplier={1.3}>
                  {data.voids.count} {data.voids.count === 1 ? 'payment' : 'payments'}
                </Text>
                <Text
                  style={[styles.voidsAmount, data.voids.amount_paise > 0 && styles.negativeText]}
                  maxFontSizeMultiplier={1.3}
                >
                  {formatINR(data.voids.amount_paise)}
                </Text>
              </View>
            </Card>
          </>
        )}

        {/* The Super Admin's More: Password, User ID, Notifications, version and update (docs/10 MOB-MORE). */}
        <AccountCard />
        <AppInfoCard />

        <Button
          label="Sign out"
          variant="danger-outline"
          fullWidth
          onPress={() => setSignOutOpen(true)}
        />
      </ScrollView>

      <Sheet
        visible={signOutOpen}
        onClose={() => {
          if (!signingOut) setSignOutOpen(false);
        }}
        title="Sign out?"
        footer={
          <>
            <Button
              label="Sign out"
              variant="primary"
              fullWidth
              loading={signingOut}
              disabled={signingOut}
              onPress={() => void handleConfirmSignOut()}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              disabled={signingOut}
              onPress={() => setSignOutOpen(false)}
            />
          </>
        }
      >
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          You will need to sign in again to open the app.
        </Text>
      </Sheet>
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
  stack: {
    gap: space[3],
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
  combinedCard: {
    gap: space[3],
  },
  combinedTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.white,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  darkCell: {
    width: '46%',
    gap: 2,
  },
  darkLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textOnBlack,
    textTransform: 'uppercase',
  },
  darkValue: {
    fontFamily: fontFamily.display,
    fontSize: 24,
    fontWeight: '700',
    color: colors.white,
  },
  darkNeg: {
    color: colors.redBorder,
  },
  sectionTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
    marginTop: space[1],
  },
  branchCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[4],
    gap: space[3],
  },
  branchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  branchName: {
    flex: 1,
    fontFamily: fontFamily.sansBold,
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  openHint: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.red,
  },
  figCell: {
    width: '46%',
    gap: 2,
  },
  figLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  figValue: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  positiveText: {
    color: colors.successText,
  },
  negativeText: {
    color: colors.red,
  },
  branchFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[2],
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  senderCard: {
    gap: space[2],
  },
  senderTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[2],
  },
  senderInfo: {
    flex: 1,
    gap: 2,
  },
  senderLabel: {
    fontFamily: fontFamily.sansBold,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[1],
  },
  senderUsage: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  voidsCard: {
    gap: space[2],
  },
  voidsTitle: {
    fontFamily: fontFamily.sansBold,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  voidsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  voidsCount: {
    fontFamily: fontFamily.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
  voidsAmount: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
