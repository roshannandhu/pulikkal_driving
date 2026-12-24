import {
  ApiError,
  formatINR,
  monthOf,
  todayIST,
  type ConfirmItem,
  type Method,
  type VehicleLogVehicle,
} from '@pulikkal/shared';
import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../src/lib/action-key';
import { monthDateRange } from '../../../src/lib/month';
import { useIsOffline } from '../../../src/lib/online';
import { METHOD_LABEL } from '../../../src/lib/receipt';
import {
  CORRECT_ENTRY_TEXT,
  FUEL_LABEL,
  MAX_EXPENSES,
  NO_ENTRIES_TEXT,
  NO_VEHICLES_TEXT,
  VEHICLE_LOG_EXISTS_TEXT,
  buildLogBody,
  confirmText,
  emptyLogForm,
  formatKm,
  kmRun,
  lastEntryHint,
  logDateChips,
  serverLogErrors,
  totalTodayPaise,
  type ExpenseLine,
  type LogErrors,
  type LogFormValues,
} from '../../../src/lib/vehicle-log';
import { hapticError, hapticLight } from '../../../src/motion/haptics';
import { ListStagger } from '../../../src/motion/ListStagger';
import { SuccessCheck } from '../../../src/motion/SuccessCheck';
import { Chip, ErrorText, GroupLabel } from '../../../src/screens/StudentFormScreen';
import { LOG_PAGE_LIMIT, LogRow, LogTotals } from '../../../src/screens/VehicleLog';
import { getCurrentBranchName, getCurrentBranchSlug } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { MonthStepper } from '../../../src/ui/MonthStepper';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

const METHODS: Method[] = ['cash', 'upi', 'bank', 'other'];

function MethodChips({ value, onChange }: { value: Method; onChange: (method: Method) => void }) {
  return (
    <View style={styles.chipWrap}>
      {METHODS.map((m) => (
        <Chip key={m} label={METHOD_LABEL[m]} selected={value === m} onPress={() => onChange(m)} />
      ))}
    </View>
  );
}

// MOB-VEHICLE-LOG: the Vehicle In-charge's only screen (docs/10 §6, BR-VEH-02 to BR-VEH-05, BR-VEH-08,
// D-109, D-110). It calls EP-VEH-01, EP-VEH-02 and EP-VEH-03 and no other endpoint.
export default function VehicleLogScreen() {
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();
  const currentMonth = monthOf(today);

  const [values, setValues] = useState<LogFormValues>(() => emptyLogForm(today));
  const [errors, setErrors] = useState<LogErrors>({});
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmItem[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(0);
  const [showSaved, setShowSaved] = useState(false);
  const [month, setMonth] = useState(currentMonth);

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    };
  }, []);

  const vehiclesQuery = useQuery({
    queryKey: ['b', branchSlug, 'vehicle-log', 'vehicles'],
    queryFn: () => api.epVeh01(),
    enabled: Boolean(branchSlug),
  });

  const range = monthDateRange(month);
  // Own entries only; the server decides that (BR-VEH-08). Cancelled ones are shown, muted.
  const listQuery = useQuery({
    queryKey: ['b', branchSlug, 'vehicle-log', 'own', month],
    queryFn: () => api.epVeh02({ from: range.from, to: range.to, voided: 'all', limit: LOG_PAGE_LIMIT }),
    enabled: Boolean(branchSlug),
  });

  const vehicles = vehiclesQuery.data?.items ?? [];
  const vehicle = vehicles.find((v) => v.vehicle_no === values.vehicleNo) ?? null;
  const run = kmRun(values.startKm, values.endKm);

  function patch(next: Partial<LogFormValues>, cleared?: keyof LogErrors) {
    setValues((prev) => ({ ...prev, ...next }));
    if (cleared) setErrors((prev) => (prev[cleared] ? { ...prev, [cleared]: undefined } : prev));
  }

  function chooseVehicle(next: VehicleLogVehicle) {
    // Start km is filled from the list already loaded.
    patch({ vehicleNo: next.vehicle_no, startKm: next.last_end_km !== null ? String(next.last_end_km) : '' });
    setErrors((prev) => ({ ...prev, vehicle: undefined, startKm: undefined }));
  }

  function patchExpense(idx: number, next: Partial<ExpenseLine>) {
    setValues((prev) => ({
      ...prev,
      expenses: prev.expenses.map((line, i) => (i === idx ? { ...line, ...next } : line)),
    }));
    setErrors((prev) => (prev.expenses ? { ...prev, expenses: undefined } : prev));
  }

  async function submit(confirm?: string[]) {
    if (inFlight.current || saving || offline) return;
    const built = buildLogBody(values, today, confirm);
    if ('errors' in built) {
      setErrors(built.errors);
      hapticError();
      return;
    }
    const body = built.body;
    setErrors({});
    setPendingConfirm(null);
    inFlight.current = true;
    setSaving(true);
    try {
      await sendWithActionKey(keys.current, 'vehicle-log', body, (key) =>
        api.epVeh03(body, { idempotencyKey: key }),
      );
      hapticLight();
      toast.success('Entry saved');
      setValues(emptyLogForm(today));
      setMonth(monthOf(body.log_date));
      setSavedTick((n) => n + 1);
      setShowSaved(true);
      if (savedTimer.current) clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => setShowSaved(false), 2000);
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'vehicle-log'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        ruleMessages: { VEHICLE_LOG_EXISTS: VEHICLE_LOG_EXISTS_TEXT },
        onFieldErrors: (fields) => setErrors(serverLogErrors(fields)),
        onConfirmRequired: (items) => setPendingConfirm(items),
      });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const form =
    vehiclesQuery.isLoading ? (
      <View style={styles.stack}>
        <Skeleton height={48} />
        <Skeleton height={160} />
      </View>
    ) : vehiclesQuery.isError ? (
      <EmptyState
        message={
          vehiclesQuery.error instanceof ApiError ? vehiclesQuery.error.message : 'Could not load the vehicles.'
        }
        actionLabel="Retry"
        onAction={() => void vehiclesQuery.refetch()}
      />
    ) : vehicles.length === 0 ? (
      <EmptyState message={NO_VEHICLES_TEXT} />
    ) : (
      <Card style={styles.stack}>
        <Text style={styles.cardTitle} maxFontSizeMultiplier={1.3}>
          Today&apos;s entry
        </Text>

        {showSaved ? (
          <View style={styles.savedRow}>
            <SuccessCheck size={24} playKey={savedTick} />
            <Text style={styles.savedLabel} maxFontSizeMultiplier={1.3}>
              Entry saved
            </Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <GroupLabel label="Date" required />
          <View style={styles.chipWrap}>
            {logDateChips(today).map((chip) => (
              <Chip
                key={chip.date}
                label={chip.label}
                selected={values.logDate === chip.date}
                onPress={() => patch({ logDate: chip.date }, 'logDate')}
              />
            ))}
          </View>
          {errors.logDate ? <ErrorText message={errors.logDate} /> : null}
        </View>

        <View style={styles.section}>
          <GroupLabel label="Vehicle" required />
          <View style={styles.chipWrap}>
            {vehicles.map((v) => (
              <Chip
                key={v.vehicle_no}
                label={`${v.label} · ${v.vehicle_no}`}
                selected={values.vehicleNo === v.vehicle_no}
                onPress={() => chooseVehicle(v)}
              />
            ))}
          </View>
          {errors.vehicle ? <ErrorText message={errors.vehicle} /> : null}
        </View>

        <Field
          label="Start km"
          required
          keyboardType="number-pad"
          value={values.startKm}
          onChangeText={(text) => patch({ startKm: text }, 'startKm')}
          error={errors.startKm}
          help={vehicle ? lastEntryHint(vehicle) : undefined}
        />
        <Field
          label="End km"
          required
          keyboardType="number-pad"
          value={values.endKm}
          onChangeText={(text) => patch({ endKm: text }, 'endKm')}
          error={errors.endKm}
        />
        <Text style={styles.figure} maxFontSizeMultiplier={1.3}>
          Km run: {run === null ? '—' : formatKm(run)}
        </Text>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel} maxFontSizeMultiplier={1.3}>
            Fuel bought today
          </Text>
          <Switch
            value={values.fuelOn}
            onValueChange={(on) => patch({ fuelOn: on })}
            accessibilityLabel="Fuel bought today"
          />
        </View>

        {values.fuelOn ? (
          <View style={styles.stack}>
            {vehicle ? <Badge label={FUEL_LABEL[vehicle.fuel]} tone="info" /> : null}
            <Field
              label="Fuel amount"
              required
              prefix="₹"
              keyboardType="decimal-pad"
              placeholder="0"
              value={values.fuelAmount}
              onChangeText={(text) => patch({ fuelAmount: text }, 'fuelAmount')}
              error={errors.fuelAmount}
            />
            <Field
              label="Litres"
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              value={values.litres}
              onChangeText={(text) => patch({ litres: text }, 'litres')}
              error={errors.litres}
            />
            <View style={styles.section}>
              <GroupLabel label="Method" required />
              <MethodChips value={values.fuelMethod} onChange={(m) => patch({ fuelMethod: m })} />
            </View>
            <Field
              label="Station"
              placeholder="Optional"
              value={values.station}
              onChangeText={(text) => patch({ station: text }, 'station')}
              error={errors.station}
              maxLength={100}
            />
          </View>
        ) : null}

        {values.expenses.map((line, idx) => (
          <View key={idx} style={styles.expense}>
            <Field
              label={`Expense ${idx + 1}`}
              required
              prefix="₹"
              keyboardType="decimal-pad"
              placeholder="0"
              value={line.amount}
              onChangeText={(text) => patchExpense(idx, { amount: text })}
              error={errors.expenses?.[idx]?.amount}
            />
            <Field
              label="What for"
              required
              placeholder="Puncture repair"
              value={line.note}
              onChangeText={(text) => patchExpense(idx, { note: text })}
              error={errors.expenses?.[idx]?.note}
              maxLength={200}
            />
            <MethodChips value={line.method} onChange={(m) => patchExpense(idx, { method: m })} />
            <Button
              label="Remove"
              variant="danger-outline"
              size="sm"
              accessibilityLabel={`Remove expense ${idx + 1}`}
              onPress={() => {
                setValues((prev) => ({ ...prev, expenses: prev.expenses.filter((_, i) => i !== idx) }));
                setErrors((prev) => ({ ...prev, expenses: undefined }));
              }}
            />
          </View>
        ))}
        {values.expenses.length < MAX_EXPENSES ? (
          <Button
            label="Add expense"
            variant="secondary"
            fullWidth
            onPress={() =>
              setValues((prev) => ({
                ...prev,
                expenses: [...prev.expenses, { amount: '', note: '', method: 'cash' }],
              }))
            }
          />
        ) : null}

        <Field
          label="Note"
          placeholder="Optional note"
          value={values.note}
          onChangeText={(text) => patch({ note: text }, 'note')}
          error={errors.note}
          multiline
          numberOfLines={2}
          maxLength={500}
        />

        <Text style={styles.figure} maxFontSizeMultiplier={1.3}>
          Total today: {formatINR(totalTodayPaise(values))}
        </Text>

        <Button
          label={saving ? 'Saving…' : 'Save entry'}
          variant="primary"
          fullWidth
          loading={saving}
          disabled={offline || saving}
          style={styles.saveBtn}
          onPress={() => void submit()}
        />
      </Card>
    );

  const list = listQuery.data;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching || vehiclesQuery.isRefetching}
            onRefresh={() => {
              void vehiclesQuery.refetch();
              void listQuery.refetch();
            }}
            tintColor={colors.red}
          />
        }
      >
        <Text style={styles.branch} maxFontSizeMultiplier={1.3}>
          {getCurrentBranchName()}
        </Text>

        {form}

        <Text style={styles.cardTitle} maxFontSizeMultiplier={1.3}>
          My entries
        </Text>
        <MonthStepper month={month} max={currentMonth} onChange={setMonth} />
        {list ? <LogTotals totals={list.totals} animateKey={`${branchSlug}:${month}`} /> : null}
        <Text style={styles.hint} maxFontSizeMultiplier={1.3}>
          {CORRECT_ENTRY_TEXT}
        </Text>

        {listQuery.isLoading ? (
          <View style={styles.stack}>
            <Skeleton height={96} />
            <Skeleton height={96} />
          </View>
        ) : listQuery.isError || !list ? (
          <EmptyState
            message={listQuery.error instanceof ApiError ? listQuery.error.message : 'Could not load the entries.'}
            actionLabel="Retry"
            onAction={() => void listQuery.refetch()}
          />
        ) : list.items.length === 0 ? (
          <EmptyState message={NO_ENTRIES_TEXT} />
        ) : (
          <View style={styles.list}>
            {list.items.map((log, idx) => (
              <ListStagger key={log.id} index={idx}>
                <LogRow log={log} />
              </ListStagger>
            ))}
          </View>
        )}
      </ScrollView>

      <Sheet
        visible={pendingConfirm !== null}
        onClose={() => setPendingConfirm(null)}
        title="Please confirm"
        footer={
          <>
            <Button
              label="Save anyway"
              variant="primary"
              fullWidth
              disabled={offline || saving}
              onPress={() => {
                if (!pendingConfirm) return;
                void submit(pendingConfirm.map((item) => item.code));
              }}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={() => setPendingConfirm(null)} />
          </>
        }
      >
        <View style={styles.section}>
          {(pendingConfirm ?? []).map((item) => (
            <Text key={item.code} style={styles.sheetText} maxFontSizeMultiplier={1.3}>
              {confirmText(item)}
            </Text>
          ))}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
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
    paddingBottom: space[10],
  },
  branch: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
  },
  stack: {
    gap: space[3],
  },
  section: {
    gap: space[2],
  },
  list: {
    gap: space[2],
  },
  cardTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  figure: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  switchRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  switchLabel: {
    flex: 1,
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  expense: {
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[3],
  },
  saveBtn: {
    minHeight: 56,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  savedLabel: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.successText,
  },
  hint: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
