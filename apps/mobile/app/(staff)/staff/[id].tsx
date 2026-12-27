import {
  ApiError,
  epStf07RequestSchema,
  formatDate,
  formatINR,
  formatPhoneDisplay,
  monthOf,
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  todayIST,
  toPaise,
  type ConfirmItem,
  type EpStf07Request,
  type InstructorPermissions,
  type Method,
  type SalaryKind,
  type SalaryMonth,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../src/lib/action-key';
import { useBackFallback, useGoBack } from '../../../src/lib/back-navigation';
import { formatMonthLabel, shiftMonth } from '../../../src/lib/month';
import { useIsOffline } from '../../../src/lib/online';
import { permissionNotice, permissionPatch, type PermissionChange } from '../../../src/lib/permissions';
import { METHOD_LABEL } from '../../../src/lib/receipt';
import { hapticError, hapticSuccess } from '../../../src/motion/haptics';
import { PressScale } from '../../../src/motion/PressScale';
import { SuccessCheck } from '../../../src/motion/SuccessCheck';
import { getCurrentBranchSlug, useSession } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { DateField } from '../../../src/ui/DateField';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

const KINDS: { key: SalaryKind; label: string }[] = [
  { key: 'salary', label: 'Salary' },
  { key: 'advance', label: 'Advance' },
  { key: 'bonus', label: 'Bonus' },
];

const KIND_LABEL: Record<SalaryKind, string> = {
  salary: 'Salary',
  advance: 'Advance',
  bonus: 'Bonus',
};

const METHODS: Method[] = ['cash', 'upi', 'bank', 'other'];
const MAX_AMOUNT_PAISE = 100_000_000;

interface PayErrors {
  amount?: string;
  month?: string;
  date?: string;
  note?: string;
}

// MOB-STAFF detail: staff member's salary by year and Pay sheet (docs/10 §6, EP-STF-05, EP-STF-07).
export default function StaffSalaryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const staffId = Number(id);
  const goBack = useGoBack('/(staff)/staff');
  useBackFallback('/(staff)/staff');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();
  const currentMonth = monthOf(today);
  const currentYear = Number(today.slice(0, 4));
  const maxPayMonth = shiftMonth(currentMonth, 1);

  const [year, setYear] = useState(currentYear);
  const [payOpen, setPayOpen] = useState(false);
  const [kind, setKind] = useState<SalaryKind>('salary');
  const [payMonth, setPayMonth] = useState(currentMonth);
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<Method>('cash');
  const [txnDate, setTxnDate] = useState(today);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<PayErrors>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmItem[] | null>(null);
  const [savingSwitch, setSavingSwitch] = useState(false);
  // Only the Super Admin changes the five switches (BR-STU-18); staff read them.
  const isOwner = useSession().user?.role === 'super_admin';

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const detailQuery = useQuery({
    queryKey: ['b', branchSlug, 'salary', 'staff', staffId, year],
    queryFn: () => api.epStf05(staffId, { year: String(year) }),
    enabled: Boolean(branchSlug) && Number.isFinite(staffId) && staffId > 0,
  });

  const staff = detailQuery.data?.staff ?? null;
  const months = detailQuery.data?.months ?? [];
  const joiningMonth = staff?.join_date ? monthOf(staff.join_date) : '2020-01';

  function defaultAmountFor(targetMonth: string, targetKind: SalaryKind): string {
    if (targetKind !== 'salary') return '';
    const found = months.find((m) => m.month === targetMonth);
    if (found && found.pending_paise > 0) {
      return formatINR(found.pending_paise, { showSymbol: false });
    }
    return '';
  }

  function openPaySheet(initialMonth = currentMonth) {
    const clampedMonth = initialMonth > maxPayMonth ? maxPayMonth : initialMonth;
    setKind('salary');
    setPayMonth(clampedMonth);
    setAmountText(defaultAmountFor(clampedMonth, 'salary'));
    setMethod('cash');
    setTxnDate(today);
    setNote('');
    setErrors({});
    setSavedNotice(false);
    setPendingConfirm(null);
    setPayOpen(true);
  }

  function closePaySheet() {
    if (saving) return;
    const isDirty = note.trim() !== '' || txnDate !== today || amountText.trim() !== defaultAmountFor(payMonth, kind);
    if (isDirty) {
      Alert.alert('Discard changes?', undefined, [
        { text: 'Go back', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            setPayOpen(false);
            setPendingConfirm(null);
          },
        },
      ]);
      return;
    }
    setPayOpen(false);
    setPendingConfirm(null);
  }

  function handleKindChange(nextKind: SalaryKind) {
    setKind(nextKind);
    if (nextKind === 'salary' && amountText.trim() === '') {
      setAmountText(defaultAmountFor(payMonth, 'salary'));
    }
  }

  function stepPayMonth(delta: number) {
    const next = shiftMonth(payMonth, delta);
    if (next < joiningMonth || next > maxPayMonth) return;
    setPayMonth(next);
    setErrors((prev) => ({ ...prev, month: undefined }));
    if (kind === 'salary') {
      setAmountText(defaultAmountFor(next, 'salary'));
    }
  }

  async function submitPay(confirm?: string[]) {
    if (inFlight.current || saving || offline || !staff) return;

    const nextErrors: PayErrors = {};
    const parsedPaise = toPaise(amountText.trim());
    if (parsedPaise === null || parsedPaise <= 0) {
      nextErrors.amount = 'Enter a valid amount above ₹0.';
    } else if (parsedPaise > MAX_AMOUNT_PAISE) {
      nextErrors.amount = 'Amount is too large.';
    }
    if (!txnDate || txnDate > today) {
      nextErrors.date = 'Date cannot be in the future.';
    }
    if (payMonth < joiningMonth || payMonth > maxPayMonth) {
      nextErrors.month = 'Choose a month from joining month to next month.';
    }

    if (Object.keys(nextErrors).length > 0 || parsedPaise === null) {
      setErrors(nextErrors);
      hapticError();
      return;
    }

    const candidate: EpStf07Request = {
      salary_kind: kind,
      salary_month: payMonth,
      amount_paise: parsedPaise,
      method,
      txn_date: txnDate,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(confirm && confirm.length > 0 ? { confirm } : {}),
    };

    const parsed = epStf07RequestSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'amount_paise') nextErrors.amount = issue.message;
        else if (key === 'salary_month') nextErrors.month = issue.message;
        else if (key === 'txn_date') nextErrors.date = issue.message;
        else if (key === 'note') nextErrors.note = issue.message;
      }
      setErrors(nextErrors);
      hapticError();
      return;
    }

    const body = parsed.data;
    inFlight.current = true;
    setSaving(true);
    setErrors({});
    setPendingConfirm(null);

    try {
      await sendWithActionKey(keys.current, 'salary-pay', body, (key) =>
        api.epStf07(staff.id, body, { idempotencyKey: key }),
      );
      hapticSuccess();
      setPayOpen(false);
      setSavedNotice(true);
      toast.success(`${KIND_LABEL[kind]} payment saved.`);
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'salary'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onFieldErrors: (fields) =>
          setErrors({
            amount: fields.amount_paise,
            month: fields.salary_month,
            date: fields.txn_date,
            note: fields.note,
          }),
        onConfirmRequired: (items) => {
          setPayOpen(false);
          setPendingConfirm(items);
        },
        onForbidden: goBack,
      });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  // EP-STF-04 (not Idem), permissions only: one switch at a time.
  async function changePermission(change: PermissionChange) {
    if (!staff || savingSwitch || offline) return;
    setSavingSwitch(true);
    try {
      await api.epStf04(staff.id, { permissions: permissionPatch(staff.permissions, change) });
      toast.success(permissionNotice(change, staff.name));
      await queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'salary', 'staff', staffId] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err);
    } finally {
      setSavingSwitch(false);
    }
  }

  const stackTitle = <Stack.Screen options={{ headerTitle: staff?.name ?? 'Staff salary' }} />;

  if (detailQuery.isLoading) {
    return (
      <View style={styles.screen}>
        {stackTitle}
        <View style={styles.content}>
          <Skeleton height={110} />
          <Skeleton height={96} />
          <Skeleton height={96} />
        </View>
      </View>
    );
  }

  if (detailQuery.isError || !staff) {
    return (
      <View style={styles.screen}>
        {stackTitle}
        <View style={styles.content}>
          <EmptyState
            message={
              detailQuery.error instanceof ApiError
                ? detailQuery.error.message
                : 'Could not load salary details.'
            }
            actionLabel="Retry"
            onAction={() => void detailQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {stackTitle}
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => void detailQuery.refetch()}
            tintColor={colors.red}
          />
        }
      >
        {savedNotice ? (
          <Card style={styles.savedCard}>
            <SuccessCheck size={24} />
            <Text style={styles.savedText} maxFontSizeMultiplier={1.3}>
              Payment saved
            </Text>
          </Card>
        ) : null}

        <Card style={styles.headerCard}>
          <View style={styles.headerTop}>
            <View style={styles.headerInfo}>
              <Text style={styles.staffName} maxFontSizeMultiplier={1.3}>
                {staff.name}
              </Text>
              <Text style={styles.staffMeta} maxFontSizeMultiplier={1.3}>
                {staff.designation} · {formatPhoneDisplay(staff.phone)}
              </Text>
              <Text style={styles.staffMeta} maxFontSizeMultiplier={1.3}>
                Monthly salary: {formatINR(staff.monthly_salary_paise)}
              </Text>
            </View>
            {!staff.active ? <Badge label="Inactive" tone="neutral" /> : null}
          </View>
          <Button
            label="Pay"
            variant="primary"
            fullWidth
            disabled={offline}
            onPress={() => openPaySheet(currentMonth)}
          />
        </Card>

        {staff.is_instructor ? (
          <PermissionsCard
            name={staff.name}
            permissions={staff.permissions}
            canEdit={isOwner}
            disabled={offline || savingSwitch}
            onChange={(change) => void changePermission(change)}
          />
        ) : null}

        <View style={styles.yearBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous year"
            onPress={() => setYear((y) => y - 1)}
            style={styles.stepBtn}
          >
            <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
              ‹
            </Text>
          </Pressable>
          <Text style={styles.yearTitle} maxFontSizeMultiplier={1.3}>
            {year}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next year"
            disabled={year >= currentYear + 1}
            onPress={() => setYear((y) => y + 1)}
            style={[styles.stepBtn, year >= currentYear + 1 && styles.stepDisabled]}
          >
            <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
              ›
            </Text>
          </Pressable>
        </View>

        {months.length === 0 ? (
          <EmptyState message={`No salary months for ${year}`} />
        ) : (
          months.map((m: SalaryMonth) => (
            <Card key={m.month} style={styles.monthCard}>
              <View style={styles.monthHeader}>
                <View style={styles.monthTitleRow}>
                  <Text style={styles.monthName} maxFontSizeMultiplier={1.3}>
                    {formatMonthLabel(m.month)}
                  </Text>
                  {m.month === currentMonth ? <Badge label="This month" tone="info" /> : null}
                </View>
                <Button
                  label="Pay"
                  variant="secondary"
                  size="sm"
                  disabled={offline || m.month < joiningMonth || m.month > maxPayMonth}
                  onPress={() => openPaySheet(m.month)}
                />
              </View>

              <View style={styles.figureGrid}>
                <View style={styles.figureCell}>
                  <Text style={styles.figureLabel} maxFontSizeMultiplier={1.3}>
                    Payable
                  </Text>
                  <Text style={styles.figureValue} maxFontSizeMultiplier={1.3}>
                    {formatINR(m.payable_paise)}
                  </Text>
                </View>
                <View style={styles.figureCell}>
                  <Text style={styles.figureLabel} maxFontSizeMultiplier={1.3}>
                    Paid
                  </Text>
                  <Text style={[styles.figureValue, styles.paidVal]} maxFontSizeMultiplier={1.3}>
                    {formatINR(m.paid_paise)}
                  </Text>
                </View>
                <View style={styles.figureCell}>
                  <Text style={styles.figureLabel} maxFontSizeMultiplier={1.3}>
                    Pending
                  </Text>
                  <Text
                    style={[styles.figureValue, m.pending_paise > 0 && styles.pendingVal]}
                    maxFontSizeMultiplier={1.3}
                  >
                    {formatINR(m.pending_paise)}
                  </Text>
                </View>
                {m.bonus_paise > 0 ? (
                  <View style={styles.figureCell}>
                    <Text style={styles.figureLabel} maxFontSizeMultiplier={1.3}>
                      Bonus
                    </Text>
                    <Text style={styles.figureValue} maxFontSizeMultiplier={1.3}>
                      {formatINR(m.bonus_paise)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {m.note ? (
                <Text style={styles.monthNote} maxFontSizeMultiplier={1.3}>
                  {m.note}
                </Text>
              ) : null}

              {m.payments.length > 0 ? (
                <View style={styles.paymentsList}>
                  {m.payments.map((p) => {
                    const voided = p.voided_at !== null;
                    return (
                      <View key={p.id} style={styles.payRow}>
                        <View style={styles.payRowInfo}>
                          <Text style={styles.payRowTitle} maxFontSizeMultiplier={1.3}>
                            {p.salary_kind ? KIND_LABEL[p.salary_kind] : 'Salary'} ·{' '}
                            {formatDate(p.txn_date)}
                          </Text>
                          <Text style={styles.payRowMeta} maxFontSizeMultiplier={1.3}>
                            {METHOD_LABEL[p.method]}
                            {p.note ? ` · ${p.note}` : ''}
                            {voided ? ' · Cancelled' : ''}
                          </Text>
                        </View>
                        <Text
                          style={[styles.payRowAmt, voided && styles.struck]}
                          maxFontSizeMultiplier={1.3}
                        >
                          {formatINR(p.amount_paise)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>

      <Sheet
        visible={payOpen}
        onClose={closePaySheet}
        title={`Pay ${staff.name}`}
        footer={
          <>
            <Button
              label={`Save ${KIND_LABEL[kind].toLowerCase()}`}
              variant="primary"
              fullWidth
              loading={saving}
              disabled={offline || saving}
              onPress={() => void submitPay()}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              disabled={saving}
              onPress={closePaySheet}
            />
          </>
        }
      >
        <View style={styles.sheetStack}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label} maxFontSizeMultiplier={1.3}>
              Kind
            </Text>
            <View style={styles.chipRow}>
              {KINDS.map((opt) => {
                const active = kind === opt.key;
                return (
                  <PressScale
                    key={opt.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => handleKindChange(opt.key)}
                    style={[styles.choiceChip, active && styles.choiceChipOn]}
                  >
                    <Text
                      style={[styles.choiceText, active && styles.choiceTextOn]}
                      maxFontSizeMultiplier={1.3}
                    >
                      {opt.label}
                    </Text>
                  </PressScale>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label} maxFontSizeMultiplier={1.3}>
              For month
            </Text>
            <View style={styles.monthBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous salary month"
                disabled={payMonth <= joiningMonth}
                onPress={() => stepPayMonth(-1)}
                style={[styles.stepBtn, payMonth <= joiningMonth && styles.stepDisabled]}
              >
                <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
                  ‹
                </Text>
              </Pressable>
              <Text style={styles.sheetMonthTitle} maxFontSizeMultiplier={1.3}>
                {formatMonthLabel(payMonth)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next salary month"
                disabled={payMonth >= maxPayMonth}
                onPress={() => stepPayMonth(1)}
                style={[styles.stepBtn, payMonth >= maxPayMonth && styles.stepDisabled]}
              >
                <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
                  ›
                </Text>
              </Pressable>
            </View>
            {errors.month ? (
              <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
                {errors.month}
              </Text>
            ) : null}
          </View>

          <Field
            label="Amount"
            required
            prefix="₹"
            keyboardType="decimal-pad"
            placeholder="0"
            value={amountText}
            onChangeText={(text) => {
              setAmountText(text);
              setErrors((prev) => ({ ...prev, amount: undefined }));
            }}
            error={errors.amount}
          />

          <View style={styles.fieldGroup}>
            <Text style={styles.label} maxFontSizeMultiplier={1.3}>
              Method
            </Text>
            <View style={styles.chipRow}>
              {METHODS.map((m) => {
                const active = method === m;
                return (
                  <PressScale
                    key={m}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setMethod(m)}
                    style={[styles.choiceChip, active && styles.choiceChipOn]}
                  >
                    <Text
                      style={[styles.choiceText, active && styles.choiceTextOn]}
                      maxFontSizeMultiplier={1.3}
                    >
                      {METHOD_LABEL[m]}
                    </Text>
                  </PressScale>
                );
              })}
            </View>
          </View>

          <DateField
            label="Payment date"
            required
            value={txnDate}
            maximumDate={today}
            onChange={(next) => {
              setTxnDate(next);
              setErrors((prev) => ({ ...prev, date: undefined }));
            }}
            error={errors.date}
          />

          <Field
            label="Note"
            placeholder="Optional note"
            value={note}
            onChangeText={(text) => {
              setNote(text);
              setErrors((prev) => ({ ...prev, note: undefined }));
            }}
            error={errors.note}
            multiline
            numberOfLines={2}
            maxLength={500}
          />
        </View>
      </Sheet>

      <Sheet
        visible={pendingConfirm !== null}
        onClose={() => {
          setPendingConfirm(null);
          setPayOpen(true);
        }}
        title="Please confirm"
        footer={
          <>
            <Button
              label="Continue anyway"
              variant="primary"
              fullWidth
              loading={saving}
              disabled={offline || saving}
              onPress={() => {
                if (!pendingConfirm) return;
                void submitPay(pendingConfirm.map((c) => c.code));
              }}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              disabled={saving}
              onPress={() => {
                setPendingConfirm(null);
                setPayOpen(true);
              }}
            />
          </>
        }
      >
        <View style={styles.sheetStack}>
          {(pendingConfirm ?? []).map((item) => (
            <Text key={item.code} style={styles.confirmText} maxFontSizeMultiplier={1.3}>
              {item.message}
            </Text>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function SwitchRow({
  label,
  value,
  disabled,
  indent = false,
  onValueChange,
}: {
  label: string;
  value: boolean;
  disabled: boolean;
  indent?: boolean;
  onValueChange: (next: boolean) => void;
}) {
  return (
    <View style={[styles.switchRow, indent && styles.switchIndent]}>
      <Text style={styles.switchLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <View style={styles.switchValue}>
        <Text style={styles.onOff} maxFontSizeMultiplier={1.3}>
          {value ? 'On' : 'Off'}
        </Text>
        <Switch
          accessibilityLabel={label}
          value={value}
          disabled={disabled}
          onValueChange={onValueChange}
          trackColor={{ false: colors.borderStrong, true: colors.black }}
          thumbColor={colors.white}
        />
      </View>
    </View>
  );
}

function OnOffRow({ label, on, indent = false }: { label: string; on: boolean; indent?: boolean }) {
  return (
    <View style={[styles.switchRow, indent && styles.switchIndent]}>
      <Text style={styles.switchLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <Text style={styles.onOff} maxFontSizeMultiplier={1.3}>
        {on ? 'On' : 'Off'}
      </Text>
    </View>
  );
}

// "What {name} may do" (docs/10 MOB-STAFF, D-093): the owner changes five switches, staff read On or Off.
function PermissionsCard({
  name,
  permissions,
  canEdit,
  disabled,
  onChange,
}: {
  name: string;
  permissions: InstructorPermissions;
  canEdit: boolean;
  disabled: boolean;
  onChange: (change: PermissionChange) => void;
}) {
  return (
    <Card style={styles.permissionCard}>
      <Text style={styles.permissionTitle} maxFontSizeMultiplier={1.3}>
        {`What ${name} may do`}
      </Text>
      {canEdit ? (
        <>
          <SwitchRow
            label="Take fees from own students"
            value={permissions.collect_fees}
            disabled={disabled}
            onValueChange={(on) => onChange({ kind: 'collect_fees', on })}
          />
          <SwitchRow
            label="Add extra classes"
            value={permissions.add_extra_classes}
            disabled={disabled}
            onValueChange={(on) => onChange({ kind: 'add_extra_classes', on })}
          />
          <Text style={styles.permissionGroup} maxFontSizeMultiplier={1.3}>
            Add students
          </Text>
          {STUDENT_CATEGORIES.map((category) => (
            <SwitchRow
              key={category}
              indent
              label={studentCategoryLabel(category)}
              value={permissions.add_students.includes(category)}
              disabled={disabled}
              onValueChange={(on) => onChange({ kind: 'type', category, on })}
            />
          ))}
        </>
      ) : (
        <>
          <OnOffRow label="Take fees from own students" on={permissions.collect_fees} />
          <OnOffRow label="Add extra classes" on={permissions.add_extra_classes} />
          <Text style={styles.permissionGroup} maxFontSizeMultiplier={1.3}>
            Add students
          </Text>
          {STUDENT_CATEGORIES.map((category) => (
            <OnOffRow
              key={category}
              indent
              label={studentCategoryLabel(category)}
              on={permissions.add_students.includes(category)}
            />
          ))}
          <Text style={styles.permissionNote} maxFontSizeMultiplier={1.3}>
            Only the owner changes these.
          </Text>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  permissionCard: {
    gap: space[2],
  },
  permissionTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  permissionGroup: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
    marginTop: space[1],
  },
  permissionNote: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  switchRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  switchIndent: {
    paddingLeft: space[3],
  },
  switchValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  switchLabel: {
    flex: 1,
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.text,
  },
  onOff: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: space[4],
    gap: space[3],
    paddingBottom: space[8],
  },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  savedText: {
    fontFamily: fontFamily.sansBold,
    fontSize: 15,
    fontWeight: '700',
    color: colors.successText,
  },
  headerCard: {
    gap: space[3],
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space[2],
  },
  headerInfo: {
    flex: 1,
    gap: 2,
  },
  staffName: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.pageTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  staffMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  yearBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[2],
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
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
  yearTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  sheetMonthTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  monthCard: {
    gap: space[3],
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  monthTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
    flex: 1,
  },
  monthName: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  figureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  figureCell: {
    minWidth: 76,
    gap: 2,
  },
  figureLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  figureValue: {
    fontFamily: fontFamily.sansBold,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  paidVal: {
    color: colors.successText,
  },
  pendingVal: {
    color: colors.red,
  },
  monthNote: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
  paymentsList: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[2],
    gap: space[2],
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  payRowInfo: {
    flex: 1,
    gap: 1,
  },
  payRowTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  payRowMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  payRowAmt: {
    fontFamily: fontFamily.sansBold,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  struck: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  sheetStack: {
    gap: space[3],
  },
  fieldGroup: {
    gap: space[2],
  },
  label: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  choiceChip: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceChipOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  choiceText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  choiceTextOn: {
    color: colors.white,
  },
  errorText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.dangerText,
  },
  confirmText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
