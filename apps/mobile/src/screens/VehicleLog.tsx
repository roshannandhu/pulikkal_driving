import {
  ApiError,
  formatDate,
  formatINR,
  type VehicleLog,
  type VehicleLogTotals,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError } from '../api';
import { monthDateRange } from '../lib/month';
import { useIsOffline } from '../lib/online';
import { METHOD_LABEL } from '../lib/receipt';
import {
  FUEL_LABEL,
  NO_LOG_ENTRIES_TEXT,
  formatKm,
  fuelLine,
  kmRangeText,
  litresText,
  otherLine,
} from '../lib/vehicle-log';
import { CountUpText } from '../motion/CountUpText';
import { hapticError } from '../motion/haptics';
import { ListStagger } from '../motion/ListStagger';
import { PressScale } from '../motion/PressScale';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { fontFamily } from '../ui/fonts';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { toast } from '../ui/Toast';

const MIN_REASON = 5;
// ponytail: one page of 200 entries for the month, no paging. A branch with more than six vehicles
// logged every day passes it; page with `next_cursor` then.
export const LOG_PAGE_LIMIT = '200';

export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <Text style={styles.detailValue} maxFontSizeMultiplier={1.3}>
        {value}
      </Text>
    </View>
  );
}

/** The totals of the vehicle log (BR-VEH-08). Staff also get the cost per km (docs/10 MOB-MONEY). */
export function LogTotals({
  totals,
  withCostPerKm = false,
  animateKey,
}: {
  totals: VehicleLogTotals;
  withCostPerKm?: boolean;
  animateKey: string;
}) {
  const tiles: { label: string; value: number | null; format: (v: number) => string }[] = [
    { label: 'Km run', value: totals.km, format: (v) => `${formatKm(Math.round(v))} km` },
    { label: 'Fuel', value: totals.fuel_paise, format: (v) => formatINR(Math.round(v)) },
    { label: 'Other expenses', value: totals.other_paise, format: (v) => formatINR(Math.round(v)) },
    { label: 'Total', value: totals.total_paise, format: (v) => formatINR(Math.round(v)) },
  ];
  if (withCostPerKm) {
    tiles.push({
      label: 'Cost per km',
      value: totals.cost_per_km_paise,
      format: (v) => formatINR(Math.round(v)),
    });
  }
  return (
    <View style={styles.totalsGrid}>
      {tiles.map((tile) => (
        <Card key={tile.label} style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            {tile.label}
          </Text>
          {tile.value === null ? (
            <Text style={styles.totalValue} maxFontSizeMultiplier={1.3}>
              —
            </Text>
          ) : (
            <CountUpText
              value={tile.value}
              animateKey={animateKey}
              formatter={tile.format}
              style={styles.totalValue}
            />
          )}
        </Card>
      ))}
    </View>
  );
}

/** One entry of the log: vehicle, date, "45,280 to 45,330 km", fuel and litres, other expenses, total. */
export function LogRow({
  log,
  showDriver = false,
  onPress,
}: {
  log: VehicleLog;
  showDriver?: boolean;
  onPress?: () => void;
}) {
  const cancelled = log.voided_at !== null;
  const fuel = fuelLine(log);
  const other = otherLine(log);
  const body = (
    <>
      <View style={styles.rowInfo}>
        <View style={styles.titleRow}>
          <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
            {log.vehicle.label} · {log.vehicle.vehicle_no}
          </Text>
          {cancelled ? <Badge label="Cancelled" tone="danger" /> : null}
        </View>
        <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
          {formatDate(log.log_date)}
          {showDriver ? ` · ${log.driver.name}` : ''}
        </Text>
        <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
          {kmRangeText(log)}
        </Text>
        {fuel ? (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            {fuel}
          </Text>
        ) : null}
        {other ? (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            {other}
          </Text>
        ) : null}
        {cancelled && log.void_reason ? (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            Reason: {log.void_reason}
          </Text>
        ) : null}
      </View>
      <Text style={styles.amount} maxFontSizeMultiplier={1.3}>
        {formatINR(log.total_paise)}
      </Text>
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, cancelled && styles.rowMuted]}>{body}</View>;
  }
  return (
    <PressScale accessibilityRole="button" onPress={onPress} style={[styles.row, cancelled && styles.rowMuted]}>
      {body}
    </PressScale>
  );
}

function BreakdownCard({
  title,
  lines,
}: {
  title: string;
  lines: { key: string; name: string; km: number; total_paise: number }[];
}) {
  return (
    <Card style={styles.breakdown}>
      <Text style={styles.cardTitle} maxFontSizeMultiplier={1.3}>
        {title}
      </Text>
      {lines.map((line) => (
        <View key={line.key} style={styles.breakdownLine}>
          <Text style={styles.breakdownName} maxFontSizeMultiplier={1.3}>
            {line.name}
          </Text>
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            {formatKm(line.km)} km
          </Text>
          <Text style={styles.breakdownTotal} maxFontSizeMultiplier={1.3}>
            {formatINR(line.total_paise)}
          </Text>
        </View>
      ))}
    </Card>
  );
}

/**
 * MOB-MONEY, the view of the chip "Vehicle log" (docs/10 §6, BR-VEH-06, BR-VEH-08, D-110): the month's
 * totals, by vehicle, driver expense and the entries, for staff and the Super Admin. Tap an entry: every
 * field and "Cancel entry" (EP-VEH-04). Nobody adds an entry here: only the in-charge does.
 */
export function StaffVehicleLog({
  month,
  branchSlug,
  monthBar,
  chips,
}: {
  month: string;
  branchSlug: string;
  monthBar: ReactNode;
  chips: ReactNode;
}) {
  const queryClient = useQueryClient();
  const offline = useIsOffline();
  const range = monthDateRange(month);

  const [selected, setSelected] = useState<VehicleLog | null>(null);
  const [cancelStep, setCancelStep] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [voiding, setVoiding] = useState(false);
  const inFlight = useRef(false);

  const logQuery = useQuery({
    queryKey: ['b', branchSlug, 'vehicle-log', 'list', month],
    queryFn: () => api.epVeh02({ from: range.from, to: range.to, limit: LOG_PAGE_LIMIT }),
    enabled: Boolean(branchSlug),
  });

  function resetSheet() {
    setSelected(null);
    setCancelStep(false);
    setReason('');
    setReasonError(undefined);
  }

  function closeSheet() {
    if (voiding) return;
    if (cancelStep && reason.trim() !== '') {
      Alert.alert('Discard changes?', undefined, [
        { text: 'Go back', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: resetSheet },
      ]);
      return;
    }
    resetSheet();
  }

  async function handleVoid() {
    if (!selected || inFlight.current || voiding || offline) return;
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }
    inFlight.current = true;
    setVoiding(true);
    setReasonError(undefined);
    try {
      await api.epVeh04(selected.id, { reason: trimmed });
      resetSheet();
      toast.success('Entry cancelled.');
      // The entry's linked Petrol and Vehicle maintenance rows are cancelled with it (BR-VEH-06).
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'vehicle-log'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onFieldErrors: (fields) => setReasonError(fields.reason),
        // ALREADY_VOIDED shows its own message.
        onRuleError: (message) => toast.error(message),
      });
    } finally {
      inFlight.current = false;
      setVoiding(false);
    }
  }

  const data = logQuery.data;

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={logQuery.isRefetching}
            onRefresh={() => void logQuery.refetch()}
            tintColor={colors.red}
          />
        }
      >
        {monthBar}
        {data ? <LogTotals totals={data.totals} withCostPerKm animateKey={`${branchSlug}:${month}`} /> : null}
        {chips}

        {logQuery.isLoading ? (
          <View style={styles.list}>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} height={96} />
            ))}
          </View>
        ) : logQuery.isError || !data ? (
          <EmptyState
            message={
              logQuery.error instanceof ApiError ? logQuery.error.message : 'Could not load the vehicle log.'
            }
            actionLabel="Retry"
            onAction={() => void logQuery.refetch()}
          />
        ) : data.items.length === 0 ? (
          <EmptyState message={NO_LOG_ENTRIES_TEXT} />
        ) : (
          <View style={styles.list}>
            {data.by_vehicle && data.by_vehicle.length > 0 ? (
              <BreakdownCard
                title="By vehicle"
                lines={data.by_vehicle.map((v) => ({
                  key: v.vehicle.vehicle_no,
                  name: `${v.vehicle.label} · ${v.vehicle.vehicle_no}`,
                  km: v.km,
                  total_paise: v.total_paise,
                }))}
              />
            ) : null}
            {data.by_driver && data.by_driver.length > 0 ? (
              <BreakdownCard
                title="Driver expense"
                lines={data.by_driver.map((d) => ({
                  key: String(d.driver.id),
                  name: d.driver.name,
                  km: d.km,
                  total_paise: d.total_paise,
                }))}
              />
            ) : null}
            {data.items.map((log, idx) => (
              <ListStagger key={log.id} index={idx}>
                <LogRow log={log} showDriver onPress={() => setSelected(log)} />
              </ListStagger>
            ))}
          </View>
        )}
      </ScrollView>

      <Sheet
        visible={selected !== null}
        onClose={closeSheet}
        title={cancelStep ? 'Cancel entry' : 'Vehicle log entry'}
        footer={
          selected ? (
            cancelStep ? (
              <>
                <Button
                  label="Cancel entry"
                  variant="primary"
                  fullWidth
                  loading={voiding}
                  disabled={offline || voiding || reason.trim().length < MIN_REASON}
                  onPress={() => void handleVoid()}
                />
                <Button
                  label="Go back"
                  variant="secondary"
                  fullWidth
                  disabled={voiding}
                  onPress={() => setCancelStep(false)}
                />
              </>
            ) : (
              <>
                {selected.voided_at === null ? (
                  <Button
                    label="Cancel entry"
                    variant="danger-outline"
                    fullWidth
                    disabled={offline}
                    onPress={() => setCancelStep(true)}
                  />
                ) : null}
                <Button label="Close" variant="secondary" fullWidth onPress={closeSheet} />
              </>
            )
          ) : null
        }
      >
        {selected ? (
          cancelStep ? (
            <View style={styles.sheetStack}>
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                Cancel this entry of {formatINR(selected.total_paise)}? Its fuel and expense rows are
                cancelled with it. They stay in the record as cancelled and leave all totals.
              </Text>
              <Field
                label="Reason"
                required
                placeholder="Give a reason (at least 5 characters)"
                value={reason}
                onChangeText={(text) => {
                  setReason(text);
                  setReasonError(undefined);
                }}
                error={reasonError}
                multiline
                numberOfLines={3}
                maxLength={200}
              />
            </View>
          ) : (
            <View style={styles.sheetStack}>
              <DetailRow label="Vehicle" value={`${selected.vehicle.label} · ${selected.vehicle.vehicle_no}`} />
              <DetailRow label="Date" value={formatDate(selected.log_date)} />
              <DetailRow label="Driver" value={selected.driver.name} />
              <DetailRow label="Km" value={kmRangeText(selected)} />
              <DetailRow label="Km run" value={`${formatKm(selected.km)} km`} />
              <DetailRow label="Fuel type" value={FUEL_LABEL[selected.fuel]} />
              {selected.fuel_entry ? (
                <>
                  <DetailRow
                    label="Fuel"
                    value={`${formatINR(selected.fuel_entry.amount_paise)} · ${litresText(selected.fuel_entry.litres_milli)} · ${METHOD_LABEL[selected.fuel_entry.method]}`}
                  />
                  {selected.fuel_entry.station ? (
                    <DetailRow label="Station" value={selected.fuel_entry.station} />
                  ) : null}
                </>
              ) : null}
              {selected.other_expenses.map((expense, idx) => (
                <DetailRow
                  key={idx}
                  label={expense.note}
                  value={`${formatINR(expense.amount_paise)} · ${METHOD_LABEL[expense.method]}`}
                />
              ))}
              <DetailRow label="Total" value={formatINR(selected.total_paise)} />
              {selected.note ? <DetailRow label="Note" value={selected.note} /> : null}
              <DetailRow label="Entered by" value={selected.created_by_name} />
            </View>
          )
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space[4],
    gap: space[3],
    paddingBottom: space[10],
  },
  list: {
    gap: space[2],
  },
  totalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  totalCard: {
    flexGrow: 1,
    flexBasis: '45%',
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
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  breakdown: {
    gap: space[2],
  },
  cardTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  breakdownLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  breakdownName: {
    flex: 1,
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  breakdownTotal: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.text,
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
  rowMuted: {
    opacity: 0.6,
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
  amount: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  sheetStack: {
    gap: space[3],
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: space[2],
  },
  detailLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
  },
  detailValue: {
    flex: 1,
    textAlign: 'right',
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.text,
  },
});
