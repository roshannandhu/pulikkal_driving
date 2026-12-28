import { ApiError, enrolGroupOutcome, formatINR, studentCategoryLabel, todayIST, toPaise } from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { nonApiErrorText } from '../lib/error-text';
import { api, handleMobileApiError, refreshInstructorPermissions } from '../api';
import { sendWithActionKey, type ActionKeyMap } from '../lib/action-key';
import { useBackFallback, useGoBack } from '../lib/back-navigation';
import {
  buildEnrolBody,
  enrolClassesFor,
  enrolTypes,
  type EnrolErrors,
} from '../lib/enrol';
import { useIsOffline } from '../lib/online';
import type { Category, Gender } from '../lib/student-form';
import { duplicateStudentsOf } from '../lib/student-form';
import { hapticError, hapticSuccess } from '../motion/haptics';
import { getCurrentBranchSlug, useSession } from '../session';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { fontFamily } from '../ui/fonts';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { toast } from '../ui/Toast';
import { blobToDataUri } from './ClassTapScreen';
import { Chip, ErrorText, GroupLabel, TypeCard, typeHint } from './StudentFormScreen';

const NOT_ALLOWED = 'You are not allowed to do this. Ask the office.';
const LICENCE_ONLY_NOTE =
  'The office looks after Licence Only students. This student will not be in your list.';
const GENDERS: { value: Gender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];

// "Add student" for an instructor (docs/10 MOB-ENROL, BR-STU-19, D-094): a short form at the standard fee,
// with the money taken now, which stays "with the instructor" until handed in (BR-FEE-15).
export function EnrolScreen() {
  const goBack = useGoBack('/(instructor)/(tabs)');
  useBackFallback('/(instructor)/(tabs)');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const { instructor } = useSession();

  const settings = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });
  const allOptions = settings.data?.enrol_options ?? [];
  // The server lists only the types the owner switched on; the session's switches are checked too.
  const options = allOptions.filter((option) => instructor?.add_students.includes(option.category));
  const types = enrolTypes(options);
  const fileKey = settings.data?.payment_qr?.file_key ?? null;

  const stackTitle = <Stack.Screen options={{ headerTitle: 'Add student' }} />;

  if (settings.error) {
    const message = settings.error instanceof ApiError ? settings.error.message : nonApiErrorText(settings.error);
    return (
      <View style={styles.screen}>
        {stackTitle}
        <EmptyState message={message} actionLabel="Retry" onAction={() => void settings.refetch()} />
      </View>
    );
  }
  if (!settings.data) {
    return (
      <View style={styles.loading}>
        {stackTitle}
        <Skeleton height={64} />
        <Skeleton height={48} />
        <Skeleton height={48} />
      </View>
    );
  }
  if (types.length === 0) {
    return (
      <View style={styles.screen}>
        {stackTitle}
        <EmptyState message={NOT_ALLOWED} actionLabel="Back" onAction={goBack} />
      </View>
    );
  }

  return (
    <>
      {stackTitle}
      <EnrolForm
        options={options}
        types={types}
        fileKey={fileKey}
        onDone={() => {
          void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'instructor-dashboard'] });
          goBack();
        }}
        offline={offline}
      />
    </>
  );
}

function EnrolForm({
  options,
  types,
  fileKey,
  offline,
  onDone,
}: {
  options: ReturnType<typeof enrolClassesFor>;
  types: Category[];
  fileKey: string | null;
  offline: boolean;
  onDone: () => void;
}) {
  const goBack = useGoBack('/(instructor)/(tabs)');
  const branchSlug = getCurrentBranchSlug() ?? '';
  const [category, setCategory] = useState<Category>(types[0]!);
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [dob, setDob] = useState('');
  const [licenceClass, setLicenceClass] = useState<string | null>(
    () => enrolClassesFor(options, types[0]!)[0]?.licence_class ?? null,
  );
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi'>('cash');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<EnrolErrors>({});
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    { code: string; message: string; students: ReturnType<typeof duplicateStudentsOf> }[] | null
  >(null);
  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const classOptions = enrolClassesFor(options, category);
  const chosen = classOptions.find((option) => option.licence_class === licenceClass) ?? null;
  const fee = chosen?.standard_fee_paise ?? null;
  const amountPaise = amount.trim() ? toPaise(amount) : null;
  const dirty =
    name !== '' || whatsapp !== '' || gender !== null || dob !== '' || amount !== '' || reference !== '';
  const saveDisabled = offline || busy;

  const qrQuery = useQuery({
    queryKey: ['b', branchSlug, 'payment-qr', fileKey],
    queryFn: async () => blobToDataUri(await api.epSet03()),
    enabled: fileKey !== null && amount.trim() !== '' && method === 'upi',
  });

  const allowLeave = usePreventRemove(busy || dirty, ({ repeat }) => {
    if (busy) return;
    Alert.alert('Discard changes?', undefined, [
      { text: 'Go back', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          allowLeave();
          repeat();
        },
      },
    ]);
  });

  function chooseCategory(next: Category) {
    setCategory(next);
    const kept = enrolClassesFor(options, next).some((option) => option.licence_class === licenceClass);
    if (!kept) setLicenceClass(enrolClassesFor(options, next)[0]?.licence_class ?? null);
  }

  function patchError(key: keyof EnrolErrors) {
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  // EP-STU-19, Idem: one key for the same body (action-key.ts).
  async function save(confirm?: string[]) {
    if (inFlight.current || saveDisabled) return;
    const built = buildEnrolBody(
      { category, name, whatsapp, gender, dob, licenceClass, amount, method, reference },
      fee,
    );
    if ('errors' in built) {
      setErrors(built.errors);
      return;
    }
    setErrors({});
    const body = confirm ? { ...built.body, confirm } : built.body;
    inFlight.current = true;
    setBusy(true);
    try {
      const answer = await sendWithActionKey(keys.current, 'enrol', body, (opts) =>
        api.epStu19(body, opts),
      );
      hapticSuccess();
      toast.success(
        `${answer.student.name} added (${answer.student.code}). Balance ${formatINR(answer.balance_paise)}.`,
      );
      if (answer.receipt) toast.info(`Receipt ${answer.receipt.receipt_no}`);
      // D-113: the group the student was placed in. A step that needs the office is read in an alert.
      const group = enrolGroupOutcome(answer, answer.student.name, 'instructor', todayIST());
      if (group?.warn) Alert.alert('WhatsApp group', group.text);
      else if (group) toast.info(group.text);
      allowLeave();
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.code !== 'CONFIRM_REQUIRED') hapticError();
      if (err instanceof ApiError && err.code === 'FORBIDDEN') {
        // The switch was turned off: say so, read EP-AUTH-04 again and go back; the button is gone.
        toast.error(NOT_ALLOWED);
        void refreshInstructorPermissions();
        allowLeave();
        goBack();
        return;
      }
      handleMobileApiError(err, {
        onFieldErrors: (fields) =>
          setErrors({
            name: fields.name,
            whatsapp: fields.whatsapp,
            gender: fields.gender,
            dob: fields.dob,
            licenceClass: fields.licence_class,
            amount: fields.amount_paise,
          }),
        onConfirmRequired: (items) =>
          setPendingConfirm(
            items.map((item) => ({
              code: item.code,
              message: item.message,
              students: duplicateStudentsOf(item),
            })),
          ),
        onRuleError: (message) => toast.error(message),
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function continueAnyway() {
    const codes = pendingConfirm?.map((item) => item.code) ?? [];
    setPendingConfirm(null);
    void save(codes);
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.stack}>
          <View style={styles.group} accessibilityRole="radiogroup">
            <GroupLabel label="Type" />
            {types.map((cat) => (
              <TypeCard
                key={cat}
                label={studentCategoryLabel(cat)}
                hint={typeHint(cat, true)}
                selected={category === cat}
                disabled={false}
                onPress={() => chooseCategory(cat)}
              />
            ))}
          </View>
          {category === 'licence_only' ? (
            <Text style={styles.note} maxFontSizeMultiplier={1.3}>
              {LICENCE_ONLY_NOTE}
            </Text>
          ) : null}
          <Field
            label="Name"
            required
            value={name}
            onChangeText={(text) => {
              setName(text);
              patchError('name');
            }}
            error={errors.name}
            maxLength={80}
            autoCapitalize="words"
          />
          <Field
            label="WhatsApp number"
            required
            value={whatsapp}
            onChangeText={(text) => {
              setWhatsapp(text);
              patchError('whatsapp');
            }}
            error={errors.whatsapp}
            keyboardType="number-pad"
            maxLength={20}
          />
          <View style={styles.group}>
            <GroupLabel label="Gender" required />
            <View style={styles.chipRow}>
              {GENDERS.map((item) => (
                <Chip
                  key={item.value}
                  label={item.label}
                  selected={gender === item.value}
                  onPress={() => {
                    setGender(item.value);
                    patchError('gender');
                  }}
                />
              ))}
            </View>
            {errors.gender ? <ErrorText message={errors.gender} /> : null}
          </View>
          <DateField
            label="Date of birth"
            required
            value={dob}
            onChange={(iso) => {
              setDob(iso);
              patchError('dob');
            }}
            error={errors.dob}
          />
          <View style={styles.group}>
            <GroupLabel label="Licence class" required />
            <View style={styles.chipRow}>
              {classOptions.map((option) => (
                <Chip
                  key={option.licence_class}
                  label={option.label}
                  selected={licenceClass === option.licence_class}
                  onPress={() => {
                    setLicenceClass(option.licence_class);
                    patchError('licenceClass');
                  }}
                />
              ))}
            </View>
            {errors.licenceClass ? <ErrorText message={errors.licenceClass} /> : null}
          </View>
          <Text style={styles.fee} maxFontSizeMultiplier={1.3}>
            {fee === null ? 'Fee: choose a licence class' : `Fee ${formatINR(fee)}`}
          </Text>
          <Field
            label="Amount taken now"
            prefix="₹"
            value={amount}
            onChangeText={(text) => {
              setAmount(text);
              patchError('amount');
            }}
            error={errors.amount}
            keyboardType="decimal-pad"
            help="Optional. From ₹1 up to the fee."
          />
          {amountPaise !== null ? (
            <View style={styles.group}>
              <GroupLabel label="Method" />
              <View style={styles.chipRow}>
                <Chip label="Cash" selected={method === 'cash'} onPress={() => setMethod('cash')} />
                <Chip label="UPI" selected={method === 'upi'} onPress={() => setMethod('upi')} />
              </View>
              {method === 'upi' && qrQuery.data ? (
                <View style={styles.qr}>
                  <Image
                    source={{ uri: qrQuery.data }}
                    style={styles.qrImage}
                    resizeMode="contain"
                    accessibilityLabel="UPI QR code"
                  />
                  <Text style={styles.qrText} maxFontSizeMultiplier={1.3}>
                    Scan to pay
                  </Text>
                </View>
              ) : null}
              {method === 'upi' ? (
                <Field
                  label="UPI reference"
                  value={reference}
                  onChangeText={setReference}
                  maxLength={60}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label="Add student"
          size="xl"
          fullWidth
          disabled={saveDisabled}
          loading={busy}
          onPress={() => void save()}
        />
      </View>

      <Sheet
        visible={pendingConfirm !== null}
        onClose={() => setPendingConfirm(null)}
        title="Please confirm"
        footer={
          <>
            <Button
              label="Continue anyway"
              fullWidth
              disabled={saveDisabled}
              loading={busy}
              onPress={continueAnyway}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={() => setPendingConfirm(null)} />
          </>
        }
      >
        {pendingConfirm?.map((item) => (
          <View key={item.code} style={styles.confirmItem}>
            <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
              {item.message}
            </Text>
            {item.students.map((entry) => (
              <Text key={entry.code} style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                {`${entry.code} ${entry.name} (${studentCategoryLabel(entry.category)})`}
              </Text>
            ))}
          </View>
        ))}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, padding: space[4], gap: space[3] },
  scroll: { flex: 1 },
  content: { padding: space[4], paddingBottom: space[8] },
  stack: { gap: space[4] },
  group: { gap: space[2] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  note: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
    borderRadius: radius.md,
    backgroundColor: colors.subtle,
    padding: space[3],
  },
  fee: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  qr: { alignItems: 'center', gap: space[2] },
  qrImage: { width: 240, height: 240 },
  qrText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[4],
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  confirmItem: { gap: space[1] },
});
