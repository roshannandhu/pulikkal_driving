import {
  ApiError,
  addDays,
  balanceAfterNotBelowZero,
  categoryHasClasses,
  categoryHasLicence,
  DEFAULT_STUDENT_CATEGORY,
  enrolGroupOutcome,
  formatDate,
  formatINR,
  isCategoryOffered,
  standardFeePaise,
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  todayIST,
  type ConfirmItem,
  type CreateStudentRequest,
  type LicenceClassItem,
  type Method,
  type StaffListItem,
  type Student,
  type UpdateStudentRequest,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';
import { api, handleMobileApiError } from '../api';
import { sendWithActionKey, type ActionKeyMap } from '../lib/action-key';
import { useIsOffline } from '../lib/online';
import {
  APP_NO_REQUIRED_TEXT,
  amountsOf,
  buildAddBody,
  buildEditBody,
  duplicateStudentsOf,
  fieldOfServerKey,
  initialValues,
  sameValues,
  serverErrors,
  type Category,
  type Errors,
  type FieldKey,
  type FormValues,
  type Gender,
  type Stage,
} from '../lib/student-form';
import { getCurrentBranchSlug } from '../session';
import { hapticError } from '../motion/haptics';
import { PressScale } from '../motion/PressScale';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { fontFamily } from '../ui/fonts';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { toast } from '../ui/Toast';

// docs/09 SCR-STUDENT-FORM: labels and toasts where docs/10 names none. The field texts are in
// src/lib/student-form.ts.
// docs/10 MOB-STUDENT-FORM: "Student added", "Saved", "Discard changes?", "Edit details", the form order.
const NO_CLASS_TEXT = 'Add a licence class in Settings first.';
const STUDENT_ADDED = 'Student added';
const SAVED = 'Saved';
const CONFIRM_TITLE = 'Please confirm';
const NOT_FOUND = 'Student not found';
const NO_CONNECTION = 'No internet connection';
const GENDER_LABEL: Record<Gender, string> = { male: 'Male', female: 'Female' };
const METHOD_LABEL: Record<Method, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank', other: 'Other' };
const METHODS: Method[] = ['cash', 'upi', 'bank', 'other'];
const GENDERS: Gender[] = ['male', 'female'];
// docs/07 section 8 stage labels, in the order of the stage diagram in docs/04.
const STAGES: Stage[] = [
  'enrolled',
  'learners_applied',
  'learners_passed',
  'test_scheduled',
  'test_passed',
  'test_failed',
  'licence_issued',
];
const STAGE_LABEL: Record<Exclude<Stage, 'test_scheduled'>, string> = {
  enrolled: 'Enrolled',
  learners_applied: "Learner's applied",
  learners_passed: "Learner's passed",
  test_passed: 'Test passed',
  test_failed: 'Test failed',
  licence_issued: 'Licence issued',
};
export type StudentFormScreenProps = { mode: 'add' } | { mode: 'edit'; studentId: number };

// docs/09 SCR-STUDENT-FORM: the welcome message result shown after "Student added".
function welcomeText(message: string): string | null {
  switch (message) {
    case 'queued':
      return 'Welcome message queued.';
    case 'no_sender':
      return 'No WhatsApp number is linked to this branch, so no message was sent.';
    default:
      return null;
  }
}

// docs/09 SCR-STUDENT-PROFILE stage badge: "Test on 27 Dec" (the year is left out).
function stageLabel(stage: Stage, testDate: string | null): string {
  if (stage === 'test_scheduled') {
    const day = testDate ? formatDate(testDate).replace(/ \d{4}$/, '') : '—';
    return `Test on ${day}`;
  }
  return STAGE_LABEL[stage];
}

function instructorChoices(
  instructors: StaffListItem[],
  current: { id: number; name: string } | null,
): { id: number; name: string }[] {
  const list = instructors.map((item) => ({ id: item.id, name: item.name }));
  if (current && !list.some((item) => item.id === current.id)) list.push(current);
  return list;
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : NO_CONNECTION;
}

function confirmDiscard(onDiscard: () => void) {
  Alert.alert('Discard changes?', undefined, [
    { text: 'Go back', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onDiscard },
  ]);
}

// Add (docs/10 MOB-STUDENT-FORM, docs/09 SCR-STUDENT-FORM) and edit of basic details. Step 1 is the
// two category cards; step 2 is the form. Save is fixed at the bottom, above the keyboard.
export function StudentFormScreen(props: StudentFormScreenProps) {
  const router = useRouter();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const editId = props.mode === 'edit' ? props.studentId : null;
  const today = todayIST();

  const settings = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });
  const instructors = useQuery({
    queryKey: ['b', branchSlug, 'staff', 'instructors'],
    queryFn: () => api.epStf01({ instructors: '1' }),
    enabled: Boolean(branchSlug),
  });
  const student = useQuery({
    queryKey: ['b', branchSlug, 'student', editId],
    queryFn: () => api.epStu03(editId as number),
    enabled: Boolean(branchSlug) && editId !== null,
  });

  const stack = (
    <Stack.Screen options={{ headerTitle: props.mode === 'add' ? 'Add student' : 'Edit details' }} />
  );

  if (student.error instanceof ApiError && student.error.code === 'NOT_FOUND') {
    return (
      <View style={styles.screen}>
        {stack}
        <EmptyState message={NOT_FOUND} actionLabel="Back" onAction={() => router.back()} />
      </View>
    );
  }
  const failed = settings.error ?? instructors.error ?? student.error;
  if (failed) {
    return (
      <View style={styles.screen}>
        {stack}
        <EmptyState
          message={errorText(failed)}
          actionLabel="Retry"
          onAction={() => {
            void settings.refetch();
            void instructors.refetch();
            if (editId !== null) void student.refetch();
          }}
        />
      </View>
    );
  }

  const studentData = student.data?.student;
  const full = studentData && 'money' in studentData ? studentData : null;
  if (!settings.data || !instructors.data || (editId !== null && !student.data)) {
    return (
      <View style={styles.loading}>
        {stack}
        <Skeleton height={48} />
        <Skeleton height={48} />
        <Skeleton height={96} />
      </View>
    );
  }
  if (editId !== null && !full) {
    return (
      <View style={styles.screen}>
        {stack}
        <EmptyState message={NOT_FOUND} actionLabel="Back" onAction={() => router.back()} />
      </View>
    );
  }

  return (
    <>
      {stack}
      <StudentForm
        student={full}
        licenceClasses={settings.data.licence_classes ?? []}
        instructors={instructors.data.items}
        today={today}
      />
    </>
  );
}

interface StudentFormProps {
  student: Student | null;
  licenceClasses: LicenceClassItem[];
  instructors: StaffListItem[];
  today: string;
}

function StudentForm({ student, licenceClasses, instructors, today }: StudentFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const editing = student !== null;
  const minEnrol = addDays(today, -365);

  const [initial] = useState(() => initialValues(student, today));
  const [values, setValues] = useState<FormValues>(initial);
  // A new student starts as Learning + Licence, the usual choice (D-090, docs/10 MOB-STUDENT-FORM).
  const [initialCategory] = useState<Category>(student?.category ?? DEFAULT_STUDENT_CATEGORY);
  const [category, setCategory] = useState<Category>(initialCategory);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmItem[] | null>(null);
  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());
  const scrollRef = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<HostInstance>(null);
  const fieldRefs = useRef<Partial<Record<FieldKey, HostInstance | null>>>({});

  const dirty = !sameValues(values, initial) || category !== initialCategory;
  const saveDisabled = offline || busy;

  // Back leaves the screen only when nothing is unsaved and nothing is being saved (docs/10 section 9).
  const allowLeave = usePreventRemove(busy || dirty, ({ repeat }) => {
    if (busy) return;
    confirmDiscard(() => {
      allowLeave();
      repeat();
    });
  });

  function patch(changes: Partial<FormValues>) {
    setValues((current) => ({ ...current, ...changes }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(changes) as FieldKey[]) delete next[key];
      return next;
    });
  }

  // Classes offered for a type: active, and with a fee for that type, because a class whose fee for the
  // type is 0 is not offered (D-090, docs/10). In edit, the student's own class stays selectable even
  // when it is no longer offered.
  function offeredClasses(cat: Category): LicenceClassItem[] {
    return licenceClasses.filter(
      (item) =>
        (item.active && isCategoryOffered(item, cat)) || (editing && item.code === student?.licence_class),
    );
  }

  // The standard fee of a class for the chosen type (BR-STU-05); null while no class is chosen.
  function standardFeeOf(code: string | null): number | null {
    const item = licenceClasses.find((candidate) => candidate.code === code);
    return item ? standardFeePaise(item, category) : null;
  }

  function chooseCategory(next: Category) {
    const kept = values.licenceClass !== null && offeredClasses(next).some((c) => c.code === values.licenceClass);
    setCategory(next);
    patch({ licenceClass: kept ? values.licenceClass : null, ...(categoryHasClasses(next) ? {} : { instructorId: null }) });
  }

  function chooseLicenceClass(code: string) {
    patch({ licenceClass: code });
  }

  function focusField(key: FieldKey) {
    const node = fieldRefs.current[key];
    const content = contentRef.current;
    if (!node || !content) return;
    node.measureLayout(
      content,
      (_left, top) => scrollRef.current?.scrollTo({ y: Math.max(0, top - space[4]), animated: true }),
      () => undefined,
    );
  }

  function fieldRef(key: FieldKey) {
    return (node: HostInstance | null) => {
      fieldRefs.current[key] = node;
    };
  }

  function wrap(key: FieldKey, child: ReactNode) {
    return (
      <View ref={fieldRef(key)} collapsable={false}>
        {child}
      </View>
    );
  }

  function showErrors(built: { errors: Errors; message?: string }) {
    setErrors(built.errors);
    if (built.message) toast.error(built.message);
  }

  function onSaveFailure(err: unknown) {
    if (err instanceof ApiError && err.code !== 'CONFIRM_REQUIRED') hapticError();
    handleMobileApiError(err, {
      onFieldErrors: (fields) => {
        setErrors(serverErrors(fields));
        for (const [key, message] of Object.entries(fields)) {
          if (!fieldOfServerKey(key)) toast.error(message);
        }
      },
      onConfirmRequired: (items) => setPendingConfirm(items),
      onRuleError: (message, code) => {
        // BR-STU-20, D-105: the text stands under the application number, where it is typed.
        if (code === 'APP_NO_REQUIRED') showErrors({ errors: { appNo: APP_NO_REQUIRED_TEXT } });
        else toast.error(message);
      },
      onForbidden: () => {
        allowLeave();
        router.back();
      },
    });
  }

  // EP-STU-02 (Idem): one key per unanswered body (action-key.ts). EP-STU-04 is not Idem: no key.
  async function saveAdd(body: CreateStudentRequest) {
    inFlight.current = true;
    setBusy(true);
    try {
      const answer = await sendWithActionKey(keys.current, 'add', body, (key) =>
        api.epStu02(body, { idempotencyKey: key }),
      );
      allowLeave();
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'students'] });
      toast.success(STUDENT_ADDED);
      const line = welcomeText(answer.message);
      if (line) toast.info(line);
      // D-113: the group the student was placed in. A step that needs office staff, or no group at all, is
      // read on the profile in a banner, because a toast would be gone before it is read.
      const group = enrolGroupOutcome(answer, answer.student.name, 'staff', body.enrol_date);
      if (group && !group.warn) toast.info(group.text);
      router.replace({
        pathname: '/(staff)/students/[id]',
        params: { id: String(answer.student.id), ...(group?.warn ? { groupNote: group.text } : {}) },
      });
    } catch (err) {
      onSaveFailure(err);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function saveEdit(id: number, body: UpdateStudentRequest) {
    inFlight.current = true;
    setBusy(true);
    try {
      await api.epStu04(id, body);
      allowLeave();
      toast.success(SAVED);
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'student', id] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'students'] });
      router.back();
    } catch (err) {
      onSaveFailure(err);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function save(confirm?: string[]) {
    if (inFlight.current || saveDisabled) return;
    if (student) {
      const built = buildEditBody(values, student, today);
      if ('errors' in built) {
        showErrors(built);
        return;
      }
      if (Object.keys(built.body).length === 0) {
        allowLeave();
        router.back();
        return;
      }
      void saveEdit(student.id, confirm ? { ...built.body, confirm } : built.body);
      return;
    }
    const built = buildAddBody(values, category, today, minEnrol, standardFeeOf(values.licenceClass));
    if ('errors' in built) {
      showErrors(built);
      return;
    }
    void saveAdd(confirm ? { ...built.body, confirm } : built.body);
  }

  function continueAnyway() {
    const codes = pendingConfirm?.map((item) => item.code) ?? [];
    setPendingConfirm(null);
    save(codes);
  }

  const withClasses = categoryHasClasses(category);
  const withLicence = categoryHasLicence(category);
  const offered = offeredClasses(category);
  const standardFee = standardFeeOf(values.licenceClass);
  const { discountPaise, paidPaise, feeToPay } = amountsOf(values, standardFee);
  const paidPresent = values.paid.trim() !== '';
  const preview =
    paidPresent && feeToPay !== null && paidPaise !== null
      ? formatINR(balanceAfterNotBelowZero(feeToPay, paidPaise))
      : null;
  const options = instructorChoices(
    instructors,
    student?.instructor ? { id: student.instructor.id, name: student.instructor.name } : null,
  );

  const nameBlock = wrap(
    'name',
    <Field
      label="Name"
      required
      value={values.name}
      onChangeText={(text) => patch({ name: text })}
      error={errors.name}
      maxLength={80}
      autoCapitalize="words"
      onFocus={() => focusField('name')}
    />,
  );
  const whatsappBlock = wrap(
    'whatsapp',
    <Field
      label="WhatsApp number"
      required
      value={values.whatsapp}
      onChangeText={(text) => patch({ whatsapp: text })}
      error={errors.whatsapp}
      keyboardType="number-pad"
      maxLength={20}
      onFocus={() => focusField('whatsapp')}
    />,
  );
  const altBlock = wrap(
    'altPhone',
    <Field
      label="Alternative phone"
      value={values.altPhone}
      onChangeText={(text) => patch({ altPhone: text })}
      error={errors.altPhone}
      keyboardType="number-pad"
      maxLength={20}
      onFocus={() => focusField('altPhone')}
    />,
  );
  const genderBlock = wrap(
    'gender',
    <View style={styles.group}>
      <GroupLabel label="Gender" required />
      <View style={styles.chipRow}>
        {GENDERS.map((g) => (
          <Chip
            key={g}
            label={GENDER_LABEL[g]}
            selected={values.gender === g}
            onPress={() => patch({ gender: g })}
          />
        ))}
      </View>
      {errors.gender ? <ErrorText message={errors.gender} /> : null}
    </View>,
  );
  const dobBlock = wrap(
    'dob',
    // D-105: asked when a student is added. Not in edit, where a date that is set cannot be emptied: the
    // field has no way to clear it.
    <DateField
      label="Date of birth"
      required={!editing}
      value={values.dob}
      onChange={(iso) => patch({ dob: iso })}
      error={errors.dob}
    />,
  );
  const addressBlock = wrap(
    'address',
    <Field
      label="Address"
      value={values.address}
      onChangeText={(text) => patch({ address: text })}
      error={errors.address}
      multiline
      numberOfLines={2}
      maxLength={300}
      onFocus={() => focusField('address')}
    />,
  );
  const classBlock = wrap(
    'licenceClass',
    <View style={styles.group}>
      <GroupLabel label="Licence class" required />
      {offered.length === 0 ? (
        <Text style={styles.body} maxFontSizeMultiplier={1.3}>
          {NO_CLASS_TEXT}
        </Text>
      ) : (
        <View style={styles.chipRow}>
          {offered.map((item) => (
            <Chip
              key={item.code}
              label={item.label}
              selected={values.licenceClass === item.code}
              onPress={() => chooseLicenceClass(item.code)}
            />
          ))}
        </View>
      )}
      {errors.licenceClass ? <ErrorText message={errors.licenceClass} /> : null}
    </View>,
  );
  const appNoBlock = wrap(
    'appNo',
    <Field
      label="Licence application number"
      value={values.appNo}
      onChangeText={(text) => patch({ appNo: text })}
      error={errors.appNo}
      maxLength={60}
      onFocus={() => focusField('appNo')}
    />,
  );
  const stageBlock = withLicence
    ? wrap(
        'stage',
        <View style={styles.group}>
          <GroupLabel label="Stage" />
          <View style={styles.chipRow}>
            {STAGES.map((stage) => (
              <Chip
                key={stage}
                label={stageLabel(stage, student?.test_date ?? null)}
                selected={values.stage === stage}
                onPress={() => patch({ stage })}
              />
            ))}
          </View>
        </View>,
      )
    : null;
  // D-091: with the stage Licence issued, the licence number (optional) and the date it was issued.
  const licenceBlock =
    withLicence && values.stage === 'licence_issued' ? (
      <>
        {wrap(
          'licenceNo',
          <Field
            label="Licence number"
            value={values.licenceNo}
            onChangeText={(text) => patch({ licenceNo: text })}
            error={errors.licenceNo}
            maxLength={30}
            autoCapitalize="characters"
            onFocus={() => focusField('licenceNo')}
          />,
        )}
        {wrap(
          'licenceIssuedOn',
          <DateField
            label="Licence issued on"
            required
            value={values.licenceIssuedOn}
            onChange={(iso) => patch({ licenceIssuedOn: iso })}
            minimumDate={student?.enrol_date}
            maximumDate={today}
            error={errors.licenceIssuedOn}
          />,
        )}
      </>
    ) : null;
  const instructorBlock = withClasses
    ? wrap(
        'instructorId',
        <View style={styles.group}>
          <GroupLabel label="Instructor" />
          <View style={styles.chipRow}>
            <Chip
              label="Not assigned"
              selected={values.instructorId === null}
              onPress={() => patch({ instructorId: null })}
            />
            {options.map((item) => (
              <Chip
                key={item.id}
                label={item.name}
                selected={values.instructorId === item.id}
                onPress={() => patch({ instructorId: item.id })}
              />
            ))}
          </View>
        </View>,
      )
    : null;
  const notesBlock = wrap(
    'notes',
    <Field
      label="Notes"
      value={values.notes}
      onChangeText={(text) => patch({ notes: text })}
      error={errors.notes}
      multiline
      numberOfLines={3}
      maxLength={1000}
      onFocus={() => focusField('notes')}
    />,
  );
  const enrolBlock = wrap(
    'enrolDate',
    <DateField
      label="Enrolment date"
      required
      value={values.enrolDate}
      onChange={(iso) => patch({ enrolDate: iso })}
      minimumDate={minEnrol}
      maximumDate={today}
      error={errors.enrolDate}
    />,
  );
  // BR-STU-05, BR-FEE-18, D-095: the fee is the standard fee of the class for the type, never typed; the
  // discount is optional and needs a reason.
  const feeLines = (
    <View style={styles.group}>
      <Text style={styles.feeLine} maxFontSizeMultiplier={1.3}>
        {standardFee === null ? 'Standard fee: choose a licence class' : `Standard fee ${formatINR(standardFee)}`}
      </Text>
      {wrap(
        'discount',
        <Field
          label="Discount"
          prefix="₹"
          value={values.discount}
          onChangeText={(text) => patch({ discount: text })}
          error={errors.discount}
          keyboardType="decimal-pad"
          onFocus={() => focusField('discount')}
        />,
      )}
      {discountPaise !== null && discountPaise > 0
        ? wrap(
            'discountReason',
            <Field
              label="Reason for the discount"
              required
              value={values.discountReason}
              onChangeText={(text) => patch({ discountReason: text })}
              error={errors.discountReason}
              maxLength={200}
              onFocus={() => focusField('discountReason')}
            />,
          )
        : null}
      {feeToPay !== null ? (
        <Text style={styles.feeToPay} maxFontSizeMultiplier={1.3}>
          {`Fee to pay ${formatINR(feeToPay)}`}
        </Text>
      ) : null}
    </View>
  );
  const paidBlock = wrap(
    'paid',
    <View style={styles.group}>
      <Field
        label="Amount paid now"
        prefix="₹"
        value={values.paid}
        onChangeText={(text) => patch({ paid: text })}
        error={errors.paid}
        keyboardType="decimal-pad"
        onFocus={() => focusField('paid')}
      />
      <View style={styles.group}>
        <GroupLabel label="Method" />
        <View style={styles.chipRow}>
          {METHODS.map((m) => (
            <Chip
              key={m}
              label={METHOD_LABEL[m]}
              selected={values.method === m}
              onPress={() => patch({ method: m })}
            />
          ))}
        </View>
        {errors.method ? <ErrorText message={errors.method} /> : null}
      </View>
      {wrap(
        'reference',
        <Field
          label="Reference"
          value={values.reference}
          onChangeText={(text) => patch({ reference: text })}
          maxLength={120}
          onFocus={() => focusField('reference')}
        />,
      )}
      {preview ? (
        <Text style={styles.preview} maxFontSizeMultiplier={1.3}>
          {`Balance after this payment: ${preview}`}
        </Text>
      ) : null}
    </View>,
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View ref={contentRef} collapsable={false} style={styles.stack}>
          {editing ? (
            <>
              {nameBlock}
              {whatsappBlock}
              {altBlock}
              {genderBlock}
              {dobBlock}
              {addressBlock}
              {classBlock}
              {appNoBlock}
              {stageBlock}
              {licenceBlock}
              {instructorBlock}
              {notesBlock}
            </>
          ) : (
            <>
              <View style={styles.group} accessibilityRole="radiogroup">
                <GroupLabel label="Type" />
                {STUDENT_CATEGORIES.map((cat) => (
                  <TypeCard
                    key={cat}
                    label={studentCategoryLabel(cat)}
                    hint={typeHint(cat, offeredClasses(cat).length > 0)}
                    selected={category === cat}
                    disabled={offeredClasses(cat).length === 0}
                    onPress={() => chooseCategory(cat)}
                  />
                ))}
              </View>
              {nameBlock}
              {whatsappBlock}
              {genderBlock}
              {dobBlock}
              {classBlock}
              {enrolBlock}
              {feeLines}
              {instructorBlock}
              {paidBlock}
              <Text style={styles.sectionHeading} maxFontSizeMultiplier={1.3}>
                More details
              </Text>
              {altBlock}
              {addressBlock}
              {appNoBlock}
              {notesBlock}
            </>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={editing ? 'Save changes' : 'Save student'}
          size="md"
          fullWidth
          disabled={saveDisabled}
          loading={busy}
          onPress={() => save()}
        />
      </View>

      <Sheet
        visible={pendingConfirm !== null}
        onClose={() => setPendingConfirm(null)}
        title={CONFIRM_TITLE}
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
            {duplicateStudentsOf(item).map((entry) => (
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

// D-090: the words under a type; a type no active class offers is disabled and says where to set its fee.
export function typeHint(category: Category, available: boolean): string {
  if (!available) return 'Set its fee in Settings';
  if (category === 'licence_only') return 'Test and licence only, no classes';
  return category === 'learning_licence' ? 'Classes and the licence' : 'Classes only';
}

export function TypeCard({
  label,
  hint,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  hint: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.typeCard, selected && styles.typeCardOn, disabled && styles.typeCardOff]}
    >
      <Text style={styles.typeLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <Text style={styles.typeHint} maxFontSizeMultiplier={1.3}>
        {hint}
      </Text>
    </PressScale>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </PressScale>
  );
}

export function GroupLabel({ label, required = false }: { label: string; required?: boolean }) {
  return (
    <Text style={styles.label} maxFontSizeMultiplier={1.3}>
      {label}
      {required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );
}

export function ErrorText({ message }: { message: string }) {
  return (
    <Text style={styles.error} accessibilityRole="alert" maxFontSizeMultiplier={1.3}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loading: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: space[4],
    gap: space[3],
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: space[4],
    paddingBottom: space[8],
  },
  stack: {
    gap: space[4],
  },
  typeCard: {
    minHeight: 64,
    justifyContent: 'center',
    gap: space[1],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[4],
  },
  typeCardOn: {
    borderColor: colors.black,
    borderWidth: 2,
  },
  typeCardOff: {
    opacity: 0.55,
  },
  typeLabel: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  typeHint: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
  feeLine: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  feeToPay: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  sectionHeading: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  group: {
    gap: space[2],
  },
  label: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  required: {
    color: colors.red,
  },
  body: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  chipOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  chipText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextOn: {
    color: colors.white,
  },
  preview: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  error: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '500',
    color: colors.dangerText,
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
  confirmItem: {
    gap: space[1],
  },
});
