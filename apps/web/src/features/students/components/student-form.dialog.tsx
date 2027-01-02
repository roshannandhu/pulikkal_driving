import {
  addDays,
  ApiError,
  enrolGroupOutcome,
  balanceAfter,
  categoryHasClasses,
  categoryHasLicence,
  cleanIndianPhone,
  DEFAULT_STUDENT_CATEGORY,
  exceedsPaise,
  feeAfterDiscount,
  formatDate,
  formatINR,
  isCategoryOffered,
  isValidIndianPhone,
  roadAndGround,
  STUDENT_CATEGORIES,
  standardFeePaise,
  studentCategoryLabel,
  studentMarkVariant,
  todayIST,
  type ConfirmItem,
  type CreateStudentRequest,
  type EpStu24Request,
  type GroupMismatch,
  type Method,
  type PendingStudent,
  type Student,
  type StudentCategory,
  type StudentGender,
  type StudentStage,
  type UpdateStudentRequest,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { Button, ButtonGroup } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { LPlate } from '../../../components/ui/LPlate';
import { MoneyField } from '../../../components/ui/MoneyField';
import { PhoneField } from '../../../components/ui/PhoneField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useQueryClient } from '@tanstack/react-query';
import { toastEnrolOutcome } from '../../groups/enrol-outcome';
import { formatEstimateFinishTime } from '../../whatsapp/labels';
import { queryKeys } from '../../../lib/query-keys';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useSettings } from '../../settings/api';
import { useApprovePendingStudent, useCreateStudent, useStudent, useUpdateStudent } from '../api';
import { DOB_MESSAGE, duplicatePhoneMessages, STUDENT_FORM_RULE_MESSAGES } from '../labels';
import { staysInGroupText } from './move-to-group.prompt';
import { ALREADY_DECIDED } from './reject-student.dialog';
import { TypeCards } from './type-cards';

interface StudentFormValues {
  name: string;
  whatsapp: string;
  gender: StudentGender | '';
  licence_class: string;
  enrol_date: string;
  alt_phone: string;
  dob: string;
  licence_app_no: string;
  address: string;
  notes: string;
  // Create-only: the discount (D-095) and the first payment
  discount_paise: number | null;
  discount_reason: string;
  first_amount_paise: number | null;
  first_method: Method;
  first_reference: string;
  // Edit-only fields
  total_fee_paise: number | null;
  fee_change_reason: string;
  // D-147: the form sends total_classes = road + ground and ground_total = ground.
  road_classes: string;
  ground_classes: string;
  classes_change_reason: string;
  stage: StudentStage;
  licence_no: string;
  licence_issued_on: string;
}

export interface StudentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  /** `approve` (D-136): the add form filled with a waiting student's details, sent to EP-STU-24. */
  mode: 'create' | 'edit' | 'approve';
  studentId?: number | null;
  /** The waiting student in the approve mode (EP-STU-23). */
  pending?: PendingStudent | null;
  /** "Reject" of the approve mode: the page opens its reject dialog. */
  onReject?: () => void;
  onSaved?: (student: Student) => void;
  /**
   * A gender edit left the student in a group of the other gender and a group of the new gender covers
   * their enrolment date: the page asks "Move {name} to {group}?" (D-129).
   */
  onGroupMismatch?: (student: Student, mismatch: GroupMismatch) => void;
  /** When true (e.g. opened via /students?new=1), replace the form entry so Back skips it (D-114). */
  replaceOnCreate?: boolean;
  /** The key map of the page that opens this dialog, so the create key survives closing (D-084). */
  keys: IdempotencyKeys;
}

const REASON_MESSAGE = 'Give a reason of at least 5 characters.';

function emptyValues(today: string): StudentFormValues {
  return {
    name: '',
    whatsapp: '',
    gender: '',
    licence_class: '',
    enrol_date: today,
    alt_phone: '',
    dob: '',
    licence_app_no: '',
    address: '',
    notes: '',
    discount_paise: null,
    discount_reason: '',
    first_amount_paise: null,
    first_method: 'cash',
    first_reference: '',
    total_fee_paise: null,
    fee_change_reason: '',
    road_classes: '',
    ground_classes: '',
    classes_change_reason: '',
    stage: 'enrolled',
    licence_no: '',
    licence_issued_on: '',
  };
}

function isStaffStudent(val: unknown): val is Student {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

/**
 * SCR-STUDENT-FORM (docs/09 §5): Add or edit a student in one dialog (bottom sheet on phones).
 * The fee of a new student is the standard fee of the licence class and type, less a discount (D-095).
 */
export function StudentFormDialog({
  open,
  onOpenChange,
  slug,
  mode,
  studentId = null,
  pending = null,
  onReject,
  onSaved,
  onGroupMismatch,
  replaceOnCreate = true,
  keys,
}: StudentFormDialogProps) {
  const navigate = useNavigate();
  const isOffline = useIsOffline();

  const queryClient = useQueryClient();
  const settingsQuery = useSettings(slug);
  const studentQuery = useStudent(slug, mode === 'edit' && open ? studentId : null);
  const createMutation = useCreateStudent(slug);
  const updateMutation = useUpdateStudent(slug, studentId ?? 0);
  const approveMutation = useApprovePendingStudent(slug);
  // Adding and approving share the add form (D-136).
  const isAdd = mode !== 'edit';

  // A new student starts as Learning + Licence, the usual choice (D-090).
  const [category, setCategory] = useState<StudentCategory | null>(
    mode === 'create'
      ? DEFAULT_STUDENT_CATEGORY
      : mode === 'approve'
        ? (pending?.form.category ?? null)
        : null,
  );
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [confirmItems, setConfirmItems] = useState<ConfirmItem[] | null>(null);
  const [pendingCreatePayload, setPendingCreatePayload] = useState<CreateStudentRequest | null>(
    null,
  );
  const submittingRef = useRef(false);

  const today = todayIST();
  const minEnrolDate = addDays(today, -365);

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<StudentFormValues>({ defaultValues: emptyValues(today) });

  const existingStudent =
    mode === 'edit' && studentQuery.data && isStaffStudent(studentQuery.data.student)
      ? studentQuery.data.student
      : null;

  const settings = settingsQuery.data;
  const activeClasses = (settings?.licence_classes ?? []).filter((c) => c.active);
  const classDefaults = settings?.class_defaults;
  // D-147: the road and ground parts of an edited student's classes.
  const existingKinds = existingStudent?.classes ? roadAndGround(existingStudent.classes) : null;
  // A type with classes is offered for a licence class only where its fee is above 0 (BR-STU-02).
  const classOptions = activeClasses.filter((c) =>
    category ? isCategoryOffered(c, category) : true,
  );
  const typeOffered = (c: StudentCategory) =>
    activeClasses.some((item) => isCategoryOffered(item, c));

  // Reset form state whenever dialog opens or switches mode
  useEffect(() => {
    if (!open) return;
    setRuleError(null);
    setConfirmItems(null);
    setPendingCreatePayload(null);
    submittingRef.current = false;
    if (mode === 'create') {
      setCategory(DEFAULT_STUDENT_CATEGORY);
      reset(emptyValues(today));
    }
    if (mode === 'approve' && pending) {
      const form = pending.form;
      setCategory(form.category);
      reset({
        ...emptyValues(today),
        name: form.name,
        whatsapp: form.whatsapp,
        gender: form.gender,
        dob: form.dob,
        licence_class: form.licence_class,
        enrol_date: form.enrol_date,
        alt_phone: form.alt_phone ?? '',
        address: form.address ?? '',
        licence_app_no: form.licence_app_no ?? '',
        notes: form.notes ?? '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, studentId, pending?.id]);

  // Populate fields when editing
  useEffect(() => {
    if (!open || mode !== 'edit' || !existingStudent) return;
    setCategory(existingStudent.category);
    const kinds = existingStudent.classes ? roadAndGround(existingStudent.classes) : null;
    reset({
      ...emptyValues(today),
      name: existingStudent.name,
      whatsapp: existingStudent.whatsapp,
      gender: existingStudent.gender ?? '',
      licence_class: existingStudent.licence_class,
      enrol_date: existingStudent.enrol_date,
      total_fee_paise: existingStudent.money.total_fee_paise,
      alt_phone: existingStudent.alt_phone ?? '',
      dob: existingStudent.dob ?? '',
      licence_app_no: existingStudent.licence_app_no ?? '',
      address: existingStudent.address ?? '',
      notes: existingStudent.notes ?? '',
      road_classes: kinds ? String(kinds.road.total) : '',
      ground_classes: kinds ? String(kinds.ground.total) : '',
      stage: existingStudent.stage,
      licence_no: existingStudent.licence_no ?? '',
      licence_issued_on: existingStudent.licence_issued_on ?? '',
    });
  }, [open, mode, existingStudent, reset, today]);

  const watchedClass = watch('licence_class');
  const watchedTotalFee = watch('total_fee_paise');
  const watchedDiscount = watch('discount_paise');
  const watchedFirstAmount = watch('first_amount_paise');
  const watchedRoadClasses = watch('road_classes');
  const watchedGroundClasses = watch('ground_classes');
  const watchedStage = watch('stage');

  // The standard fee of the chosen class for the chosen type (BR-STU-05); the fee is not typed.
  const selectedClass = activeClasses.find((c) => c.code === watchedClass);
  const standardFee = selectedClass && category ? standardFeePaise(selectedClass, category) : 0;
  const discount = watchedDiscount ?? 0;
  const feeToPay = feeAfterDiscount(standardFee, Math.min(discount, standardFee));

  // Pick a default licence class once settings load, and again when the type no longer offers it
  useEffect(() => {
    if (!isAdd || !category || classOptions.length === 0) return;
    if (!classOptions.some((c) => c.code === watchedClass)) {
      setValue('licence_class', classOptions[0].code, { shouldDirty: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, category, watchedClass, settings]);

  const feeChangedInEdit =
    mode === 'edit' &&
    existingStudent !== null &&
    watchedTotalFee !== null &&
    watchedTotalFee !== existingStudent.money.total_fee_paise;

  const classesChangedInEdit =
    mode === 'edit' &&
    existingKinds !== null &&
    category !== null &&
    categoryHasClasses(category) &&
    (Number(watchedRoadClasses) !== existingKinds.road.total ||
      Number(watchedGroundClasses) !== existingKinds.ground.total);

  function handleSelectCategory(next: StudentCategory) {
    setCategory(next);
    setRuleError(null);
  }

  async function executeCreate(payload: CreateStudentRequest) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setRuleError(null);
    try {
      const result = await sendWithKey(keys, 'createStudent', payload, (key) =>
        createMutation.mutateAsync({
          body: payload,
          idempotencyKey: key,
        }),
      );
      const msgLine =
        result.message === 'queued'
          ? 'Welcome message queued.'
          : result.message === 'no_sender'
            ? 'No WhatsApp number is linked to this branch, so no message was sent.'
            : undefined;
      toast.success(
        msgLine
          ? `Student ${result.student.code} saved. ${msgLine}`
          : `Student ${result.student.code} saved.`,
      );
      // D-113: the group the student went to; nothing was asked.
      toastEnrolOutcome(result, result.student.name, 'staff', payload.enrol_date);
      setConfirmItems(null);
      setPendingCreatePayload(null);
      if (onSaved) {
        onOpenChange(false);
        onSaved(result.student);
      } else {
        if (!replaceOnCreate) {
          onOpenChange(false);
        }
        navigate(`/b/${slug}/students/${result.student.id}`, { replace: replaceOnCreate });
      }
    } catch (err) {
      handleApiError(err, {
        ruleMessages: STUDENT_FORM_RULE_MESSAGES,
        onFieldErrors: (fields) => {
          for (const [k, msg] of Object.entries(fields)) {
            setError(k as keyof StudentFormValues, { message: msg });
          }
        },
        onConfirmRequired: (items) => {
          setPendingCreatePayload(payload);
          setConfirmItems(items);
        },
        onRuleError: (msg) => {
          setRuleError(msg);
        },
      });
    } finally {
      submittingRef.current = false;
    }
  }

  /** EP-STU-24 (D-136, docs/09 SCR-STUDENT-FORM, approve mode). */
  async function executeApprove(payload: EpStu24Request) {
    if (!pending || submittingRef.current) return;
    submittingRef.current = true;
    setRuleError(null);
    const instructor = pending.instructor.name;
    const taken = pending.form.payment?.amount_paise ?? 0;
    try {
      const result = await sendWithKey(keys, `approve:${pending.id}`, payload, (key) =>
        approveMutation.mutateAsync({ id: pending.id, body: payload, idempotencyKey: key }),
      );
      const msgLine =
        result.message === 'queued'
          ? ' Welcome message queued.'
          : result.message === 'no_sender'
            ? ' No WhatsApp number is linked to this branch, so no message was sent.'
            : '';
      const collectionLine = result.collection
        ? ` ${formatINR(result.collection.amount_paise)} from ${instructor} now waits in To approve.`
        : '';
      // D-139: one toast, not two stacked ones: saved, the group sentence, then the money that waits. A
      // group step that needs office staff keeps it on screen until dismissed, as its own toast did.
      const group = enrolGroupOutcome(result, result.student.name, 'staff', payload.enrol_date);
      const text = `Student ${result.student.code} saved.${msgLine}${group ? ` ${group.text}` : ''}${collectionLine}`;
      if (group?.warn) toast.error(text);
      else toast.success(text);
      setConfirmItems(null);
      setPendingCreatePayload(null);
      onOpenChange(false);
      onSaved?.(result.student);
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'WRONG_STATUS' || err.code === 'NOT_FOUND')) {
        toast.error(ALREADY_DECIDED);
        void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).pendingStudents });
        setConfirmItems(null);
        onOpenChange(false);
        return;
      }
      handleApiError(err, {
        ruleMessages: {
          ...STUDENT_FORM_RULE_MESSAGES,
          AMOUNT_EXCEEDS_BALANCE: `The fee after the discount is less than the ${formatINR(taken)} ${instructor} took. Lower the discount, or reject.`,
        },
        onFieldErrors: (fields) => {
          for (const [k, msg] of Object.entries(fields)) {
            setError(k as keyof StudentFormValues, { message: msg });
          }
        },
        onConfirmRequired: (items) => {
          setPendingCreatePayload(payload);
          setConfirmItems(items);
        },
        onRuleError: (msg) => {
          setConfirmItems(null);
          setRuleError(msg);
        },
      });
    } finally {
      submittingRef.current = false;
    }
  }

  async function onSubmit(values: StudentFormValues) {
    if (!category || submittingRef.current) return;
    setRuleError(null);

    const name = values.name.trim();
    const cleanedPhone = cleanIndianPhone(values.whatsapp);
    const cleanedAlt = values.alt_phone.trim() ? cleanIndianPhone(values.alt_phone) : '';

    let hasClientError = false;
    if (name.length < 2 || name.length > 80) {
      setError('name', { message: "Enter the student's name (2 to 80 characters)." });
      hasClientError = true;
    }
    if (!isValidIndianPhone(cleanedPhone)) {
      setError('whatsapp', {
        message: 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.',
      });
      hasClientError = true;
    }
    if (cleanedAlt && !isValidIndianPhone(cleanedAlt)) {
      setError('alt_phone', {
        message: 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.',
      });
      hasClientError = true;
    }
    if (values.gender !== 'male' && values.gender !== 'female') {
      setError('gender', { message: 'Choose Male or Female.' });
      hasClientError = true;
    }
    if (!values.licence_class) {
      setError('licence_class', { message: 'Choose a licence class.' });
      hasClientError = true;
    }
    // D-105: asked for when a student is added; an old student without one is saved, and a date of
    // birth that is set cannot be emptied.
    if (!values.dob && (isAdd || existingStudent?.dob)) {
      setError('dob', { message: DOB_MESSAGE });
      hasClientError = true;
    }
    if (mode === 'edit' && (values.total_fee_paise === null || values.total_fee_paise < 0)) {
      setError('total_fee_paise', { message: 'Enter the total fee (0 or more).' });
      hasClientError = true;
    }

    if (isAdd) {
      if (values.enrol_date > today) {
        setError('enrol_date', { message: 'The enrolment date cannot be after today.' });
        hasClientError = true;
      } else if (values.enrol_date < minEnrolDate) {
        setError('enrol_date', {
          message: 'The enrolment date cannot be more than 365 days back.',
        });
        hasClientError = true;
      }
      const discountPaise = values.discount_paise ?? 0;
      if (exceedsPaise(discountPaise, standardFee)) {
        setError('discount_paise', {
          message: `Enter a discount from ₹0 up to the standard fee of ${formatINR(standardFee)}.`,
        });
        hasClientError = true;
      } else if (discountPaise > 0 && values.discount_reason.trim().length < 5) {
        setError('discount_reason', { message: REASON_MESSAGE });
        hasClientError = true;
      }
      if (mode === 'create' && values.first_amount_paise !== null) {
        if (values.first_amount_paise < 100 || exceedsPaise(values.first_amount_paise, feeToPay)) {
          setError('first_amount_paise', {
            message: 'Enter an amount from ₹1 up to the fee to pay.',
          });
          hasClientError = true;
        }
        if (!values.first_method) {
          setError('first_method', { message: 'Choose how it was paid.' });
          hasClientError = true;
        }
      }
      if (hasClientError) return;

      const payload: CreateStudentRequest = {
        category,
        name,
        whatsapp: cleanedPhone,
        gender: values.gender as StudentGender,
        licence_class: values.licence_class,
        enrol_date: values.enrol_date,
        dob: values.dob,
        ...(discountPaise > 0
          ? { discount_paise: discountPaise, discount_reason: values.discount_reason.trim() }
          : {}),
        ...(cleanedAlt ? { alt_phone: cleanedAlt } : {}),
        ...(values.address.trim() ? { address: values.address.trim() } : {}),
        ...(values.licence_app_no.trim() ? { licence_app_no: values.licence_app_no.trim() } : {}),
        ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
        ...(mode === 'create' &&
        values.first_amount_paise !== null &&
        values.first_amount_paise >= 100
          ? {
              initial_payment: {
                amount_paise: values.first_amount_paise,
                method: values.first_method,
                ...(values.first_reference.trim()
                  ? { reference: values.first_reference.trim() }
                  : {}),
              },
            }
          : {}),
      };

      if (mode === 'approve') {
        // No fee and no payment are sent: the money the instructor took is on the waiting record.
        const { initial_payment: _none, ...approveBody } = payload;
        await executeApprove(approveBody);
      } else {
        await executeCreate(payload);
      }
      return;
    }

    // Edit mode: validate reasons & send only changed fields
    if (!existingStudent) return;
    if (feeChangedInEdit && values.fee_change_reason.trim().length < 5) {
      setError('fee_change_reason', { message: REASON_MESSAGE });
      hasClientError = true;
    }
    if (classesChangedInEdit && existingKinds) {
      // Neither kind below what is done of it; both together from 1 to 100 (BR-CLS-06, D-147).
      const road = Number(values.road_classes);
      const ground = Number(values.ground_classes);
      const roadOk = Number.isInteger(road) && road >= existingKinds.road.done;
      const groundOk = Number.isInteger(ground) && ground >= existingKinds.ground.done;
      const sumOk = road + ground >= 1 && road + ground <= 100;
      if (!roadOk) {
        setError('road_classes', { message: STUDENT_FORM_RULE_MESSAGES.CLASS_COUNT_OUT_OF_RANGE });
      }
      if (!groundOk || (roadOk && !sumOk)) {
        setError('ground_classes', {
          message: STUDENT_FORM_RULE_MESSAGES.CLASS_COUNT_OUT_OF_RANGE,
        });
      }
      if (!roadOk || !groundOk || !sumOk) hasClientError = true;
      if (values.classes_change_reason.trim().length < 5) {
        setError('classes_change_reason', { message: REASON_MESSAGE });
        hasClientError = true;
      }
    }
    const licenceNo = values.licence_no.trim();
    if (licenceNo.length > 30) {
      setError('licence_no', { message: 'Use up to 30 characters.' });
      hasClientError = true;
    }
    if (
      values.licence_issued_on &&
      (values.licence_issued_on > today || values.licence_issued_on < existingStudent.enrol_date)
    ) {
      setError('licence_issued_on', {
        message: 'The date cannot be after today or before the enrolment date.',
      });
      hasClientError = true;
    }
    if (hasClientError) return;

    const patch: UpdateStudentRequest = {};
    if (name !== existingStudent.name) patch.name = name;
    if (cleanedPhone !== existingStudent.whatsapp) patch.whatsapp = cleanedPhone;
    const prevAlt = existingStudent.alt_phone ?? '';
    if (cleanedAlt !== prevAlt) patch.alt_phone = cleanedAlt || null;
    if (values.gender !== (existingStudent.gender ?? '')) {
      patch.gender = values.gender === '' ? null : values.gender;
    }
    if (values.licence_class !== existingStudent.licence_class) {
      patch.licence_class = values.licence_class;
    }
    const prevDob = existingStudent.dob ?? '';
    if (values.dob !== prevDob) patch.dob = values.dob;
    const prevAddr = existingStudent.address ?? '';
    if (values.address.trim() !== prevAddr) patch.address = values.address.trim() || null;
    const prevAppNo = existingStudent.licence_app_no ?? '';
    if (values.licence_app_no.trim() !== prevAppNo) {
      patch.licence_app_no = values.licence_app_no.trim() || null;
    }
    const prevNotes = existingStudent.notes ?? '';
    if (values.notes.trim() !== prevNotes) patch.notes = values.notes.trim() || null;
    if (category !== existingStudent.category) patch.category = category;
    if (categoryHasLicence(category)) {
      if (licenceNo !== (existingStudent.licence_no ?? '')) patch.licence_no = licenceNo || null;
      if (values.licence_issued_on !== (existingStudent.licence_issued_on ?? '')) {
        patch.licence_issued_on = values.licence_issued_on || null;
      }
    }
    if (feeChangedInEdit && values.total_fee_paise !== null) {
      patch.total_fee_paise = values.total_fee_paise;
      patch.fee_change_reason = values.fee_change_reason.trim();
    }
    if (classesChangedInEdit) {
      patch.total_classes = Number(values.road_classes) + Number(values.ground_classes);
      patch.ground_total = Number(values.ground_classes);
      patch.classes_change_reason = values.classes_change_reason.trim();
    }

    if (Object.keys(patch).length === 0) {
      onOpenChange(false);
      return;
    }

    submittingRef.current = true;
    try {
      const result = await updateMutation.mutateAsync(patch);
      // D-129: a gender edit that left the student in a group of the other gender. With a group of the new
      // gender to go to the page asks; with none the toast says why the red mark stays.
      const mismatch = result.group_mismatch;
      // With a group to move to, the "Move {name} to {group}?" prompt follows at once; a "Saved." toast would
      // cover its primary button at 360 px (D-129 responsive check, M1), so none is shown then.
      if (!mismatch?.suggested) {
        toast.success(
          mismatch
            ? staysInGroupText(
                result.student.name,
                mismatch.current.name,
                result.student.enrol_date,
              )
            : 'Saved.',
        );
      }
      onOpenChange(false);
      onSaved?.(result.student);
      if (mismatch) onGroupMismatch?.(result.student, mismatch);
    } catch (err) {
      handleApiError(err, {
        ruleMessages: STUDENT_FORM_RULE_MESSAGES,
        onFieldErrors: (fields) => {
          // D-147: the two class fields are sent as total_classes and ground_total.
          const onScreen: Record<string, keyof StudentFormValues> = {
            total_classes: 'road_classes',
            ground_total: 'ground_classes',
          };
          for (const [k, msg] of Object.entries(fields)) {
            setError(onScreen[k] ?? (k as keyof StudentFormValues), { message: msg });
          }
        },
        onRuleError: (msg, code) => {
          // BR-STU-20: the text stands under the field that is missing.
          if (code === 'APP_NO_REQUIRED') setError('licence_app_no', { message: msg });
          else setRuleError(msg);
        },
      });
    } finally {
      submittingRef.current = false;
    }
  }

  const isBusy =
    isSubmitting ||
    createMutation.isPending ||
    updateMutation.isPending ||
    approveMutation.isPending;
  const dialogTitle =
    mode === 'create'
      ? 'Add student'
      : mode === 'approve'
        ? `Approve ${pending?.form.name ?? ''}`
        : 'Edit student';
  const dialogDescription =
    mode === 'approve' && pending
      ? `Added by ${pending.instructor.name} on ${formatDate(pending.requested_at)}, ${formatEstimateFinishTime(pending.requested_at)}`
      : undefined;
  const showFooterForm = category !== null && (isAdd || existingStudent !== null);
  const taken = mode === 'approve' ? (pending?.form.payment ?? null) : null;
  const balancePreview = balanceAfter(feeToPay, watchedFirstAmount ?? 0);
  const takesClasses = category !== null && categoryHasClasses(category);
  const hasLicence = category !== null && categoryHasLicence(category);

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={dialogTitle}
        description={dialogDescription}
        size="lg"
        dirty={isDirty}
        footer={
          showFooterForm ? (
            <ButtonGroup className="flex-col-reverse items-stretch md:flex-row md:items-center md:justify-end">
              {mode === 'approve' && (
                <Button
                  variant="danger-outline"
                  disabled={isBusy || isOffline}
                  onClick={() => onReject?.()}
                >
                  Reject
                </Button>
              )}
              <Button variant="ghost" disabled={isBusy} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="student-form"
                variant="primary"
                loading={isBusy}
                disabled={isOffline || (isAdd && activeClasses.length === 0)}
              >
                {mode === 'create'
                  ? 'Save student'
                  : mode === 'approve'
                    ? 'Approve student'
                    : 'Save changes'}
              </Button>
            </ButtonGroup>
          ) : undefined
        }
      >
        {mode === 'edit' && studentQuery.isLoading ? (
          <Skeleton shape="text" />
        ) : isAdd && settings && activeClasses.length === 0 ? (
          <div className="space-y-3 py-4 text-center">
            <p className="text-[14px] text-text-secondary">
              Add a licence class in Settings first.
            </p>
            <Link
              to={`/b/${slug}/settings`}
              className="inline-flex min-h-[44px] items-center justify-center rounded-sm bg-black px-4 text-[14px] font-semibold text-white"
              onClick={() => onOpenChange(false)}
            >
              Open Settings
            </Link>
          </div>
        ) : category === null || !settings ? (
          <Skeleton shape="text" />
        ) : (
          <form
            id="student-form"
            noValidate
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
          >
            {isAdd ? (
              <TypeCards
                value={category}
                onChange={handleSelectCategory}
                offered={typeOffered}
                roadClasses={classDefaults?.road_classes}
                groundClasses={classDefaults?.ground_classes}
                hours={classDefaults?.hours_per_class}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-subtle px-3 py-2">
                <div className="flex items-center gap-2">
                  <LPlate size={20} variant={studentMarkVariant(category)} />
                  <span className="text-[14px] font-semibold text-text">
                    {studentCategoryLabel(category)} student
                  </span>
                </div>
                <Select
                  label="Change type"
                  value={category}
                  onChange={(v) => handleSelectCategory(v as StudentCategory)}
                  options={STUDENT_CATEGORIES.map((c) => ({
                    value: c,
                    label: studentCategoryLabel(c),
                  }))}
                  wrapperClassName="w-full sm:w-[200px]"
                />
              </div>
            )}

            {ruleError && (
              <div
                role="alert"
                className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
              >
                {ruleError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    label="Name"
                    required
                    placeholder="Full name"
                    error={errors.name?.message}
                  />
                )}
              />

              <Controller
                name="whatsapp"
                control={control}
                render={({ field }) => (
                  <PhoneField
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    label="WhatsApp number"
                    required
                    error={errors.whatsapp?.message}
                  />
                )}
              />

              <Controller
                name="gender"
                control={control}
                render={({ field }) => (
                  <div className="space-y-1.5">
                    <span className="block text-[13px] font-semibold text-text">
                      Gender <span className="text-red">*</span>
                    </span>
                    <SegmentedControl
                      aria-label="Gender"
                      value={field.value}
                      onChange={(v) => field.onChange(v as StudentGender)}
                      options={[
                        { value: 'male', label: 'Male' },
                        { value: 'female', label: 'Female' },
                      ]}
                      fullWidth
                    />
                    {errors.gender?.message && (
                      <p role="alert" className="text-[12px] text-danger-text">
                        {errors.gender.message}
                      </p>
                    )}
                  </div>
                )}
              />

              <Controller
                name="dob"
                control={control}
                render={({ field }) => (
                  <DateField
                    label="Date of birth"
                    required={isAdd}
                    value={field.value}
                    onChange={field.onChange}
                    max={today}
                    error={errors.dob?.message}
                  />
                )}
              />

              <Controller
                name="licence_class"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Licence class"
                    required
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Choose class"
                    options={classOptions.map((c) => ({
                      value: c.code,
                      label: c.label,
                    }))}
                    error={errors.licence_class?.message}
                  />
                )}
              />

              <Controller
                name="enrol_date"
                control={control}
                render={({ field }) => (
                  <DateField
                    label="Enrolment date"
                    required
                    value={field.value}
                    onChange={field.onChange}
                    min={minEnrolDate}
                    max={today}
                    disabled={mode === 'edit'}
                    error={errors.enrol_date?.message}
                  />
                )}
              />

              {isAdd ? (
                <div className="space-y-4 md:col-span-2">
                  <p className="tabular text-[14px] font-medium text-text-secondary">
                    Standard fee{' '}
                    <span className="font-semibold text-text" data-testid="standard-fee">
                      {formatINR(standardFee)}
                    </span>
                  </p>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Controller
                      name="discount_paise"
                      control={control}
                      render={({ field }) => (
                        <MoneyField
                          label="Discount"
                          value={field.value}
                          onChange={field.onChange}
                          error={errors.discount_paise?.message}
                        />
                      )}
                    />
                    {discount > 0 && (
                      <Controller
                        name="discount_reason"
                        control={control}
                        render={({ field }) => (
                          <Input
                            {...field}
                            label="Reason for the discount"
                            required
                            placeholder="Give a reason (at least 5 characters)"
                            error={errors.discount_reason?.message}
                          />
                        )}
                      />
                    )}
                  </div>
                  <p className="tabular text-[14px] font-medium text-text-secondary">
                    Fee to pay{' '}
                    <span className="font-semibold text-text" data-testid="fee-to-pay">
                      {formatINR(feeToPay)}
                    </span>
                  </p>
                </div>
              ) : (
                <Controller
                  name="total_fee_paise"
                  control={control}
                  render={({ field }) => (
                    <MoneyField
                      label="Total fee"
                      required
                      value={field.value}
                      onChange={field.onChange}
                      error={errors.total_fee_paise?.message}
                    />
                  )}
                />
              )}

              {feeChangedInEdit && (
                <div className="md:col-span-2">
                  <Controller
                    name="fee_change_reason"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        label="Reason for changing the fee"
                        required
                        placeholder="Give a reason (at least 5 characters)"
                        error={errors.fee_change_reason?.message}
                      />
                    )}
                  />
                </div>
              )}

              {mode === 'edit' && existingStudent && existingStudent.discount_paise > 0 && (
                <p className="text-[12px] text-text-muted md:col-span-2">
                  A discount of {formatINR(existingStudent.discount_paise)} was given
                  {existingStudent.discount_reason ? ` (${existingStudent.discount_reason})` : ''}.
                  Change it from the profile.
                </p>
              )}

              {mode === 'edit' && takesClasses && existingKinds && (
                <>
                  <Controller
                    name="road_classes"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        type="number"
                        min={existingKinds.road.done}
                        max={100}
                        label="Road classes"
                        error={errors.road_classes?.message}
                      />
                    )}
                  />
                  <Controller
                    name="ground_classes"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        type="number"
                        min={existingKinds.ground.done}
                        max={100}
                        label="Ground classes"
                        error={errors.ground_classes?.message}
                      />
                    )}
                  />
                </>
              )}

              {classesChangedInEdit && (
                <div className="md:col-span-2">
                  <Controller
                    name="classes_change_reason"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        label="Reason for changing the classes"
                        required
                        placeholder="Give a reason (at least 5 characters)"
                        error={errors.classes_change_reason?.message}
                      />
                    )}
                  />
                </div>
              )}

              {mode === 'edit' && hasLicence && watchedStage === 'licence_issued' && (
                <>
                  <Controller
                    name="licence_no"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        label="Licence number"
                        placeholder="Optional"
                        maxLength={30}
                        error={errors.licence_no?.message}
                      />
                    )}
                  />
                  <Controller
                    name="licence_issued_on"
                    control={control}
                    render={({ field }) => (
                      <DateField
                        label="Licence issued on"
                        value={field.value}
                        onChange={field.onChange}
                        max={today}
                        error={errors.licence_issued_on?.message}
                      />
                    )}
                  />
                </>
              )}

              <Controller
                name="alt_phone"
                control={control}
                render={({ field }) => (
                  <PhoneField
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    label="Alternative phone"
                    error={errors.alt_phone?.message}
                  />
                )}
              />

              <Controller
                name="licence_app_no"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    label="Licence application number"
                    placeholder="Optional"
                    help="Needed before the learner's test and the driving test"
                    error={errors.licence_app_no?.message}
                  />
                )}
              />

              <div className="md:col-span-2">
                <Controller
                  name="address"
                  control={control}
                  render={({ field }) => (
                    <Textarea {...field} label="Address" rows={2} placeholder="Optional" />
                  )}
                />
              </div>

              <div className="md:col-span-2">
                <Controller
                  name="notes"
                  control={control}
                  render={({ field }) => (
                    <Textarea
                      {...field}
                      label="Notes"
                      rows={2}
                      placeholder="Office notes (never shown to instructors)"
                    />
                  )}
                />
              </div>
            </div>

            {/* D-136: the money the instructor took replaces the first payment in the approve mode. */}
            {taken && pending && (
              <p
                className="rounded-md border border-border bg-subtle p-4 text-[14px] text-text"
                data-testid="taken-line"
              >
                {pending.instructor.name} took {formatINR(taken.amount_paise)}{' '}
                {taken.method === 'cash' ? 'in cash' : 'by UPI'}. After you approve, it waits in To
                approve like any collection.
              </p>
            )}

            {/* First payment section (create only) */}
            {mode === 'create' && (
              <div className="space-y-4 rounded-md border border-border bg-subtle p-4">
                <h3 className="text-[14px] font-semibold text-text">First payment (optional)</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Controller
                    name="first_amount_paise"
                    control={control}
                    render={({ field }) => (
                      <MoneyField
                        label="Amount"
                        value={field.value}
                        onChange={field.onChange}
                        balancePaise={feeToPay > 0 ? feeToPay : undefined}
                        showFullBalanceChip={feeToPay > 0}
                        error={errors.first_amount_paise?.message}
                      />
                    )}
                  />
                  <Controller
                    name="first_method"
                    control={control}
                    render={({ field }) => (
                      <div className="space-y-1.5">
                        <span className="block text-[13px] font-semibold text-text">Method</span>
                        <SegmentedControl
                          aria-label="First payment method"
                          value={field.value}
                          onChange={(v) => field.onChange(v as Method)}
                          options={[
                            { value: 'cash', label: 'Cash' },
                            { value: 'upi', label: 'UPI' },
                            { value: 'bank', label: 'Bank' },
                            { value: 'other', label: 'Other' },
                          ]}
                          fullWidth
                        />
                      </div>
                    )}
                  />
                  <div className="md:col-span-2">
                    <Controller
                      name="first_reference"
                      control={control}
                      render={({ field }) => (
                        <Input
                          {...field}
                          label="Reference"
                          placeholder="UPI reference or cheque number"
                        />
                      )}
                    />
                  </div>
                </div>
                <p className="tabular text-[13px] font-medium text-text-secondary">
                  Balance after this payment:{' '}
                  <span className="font-semibold text-text">{formatINR(balancePreview)}</span>
                </p>
              </div>
            )}
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmItems !== null}
        onOpenChange={(next) => {
          if (!next) {
            setConfirmItems(null);
            setPendingCreatePayload(null);
          }
        }}
        softRules={confirmItems ? duplicatePhoneMessages(confirmItems) : undefined}
        loading={isBusy}
        onConfirm={() => {
          if (!pendingCreatePayload || !confirmItems) return;
          const codes = confirmItems.map((i) => i.code);
          if (mode === 'approve') {
            const { initial_payment: _none, ...approveBody } = pendingCreatePayload;
            void executeApprove({ ...approveBody, confirm: codes });
            return;
          }
          void executeCreate({
            ...pendingCreatePayload,
            confirm: codes,
          });
        }}
      />
    </>
  );
}
