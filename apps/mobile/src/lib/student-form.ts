// Pure logic of the student form: the field checks, the request bodies and the form values
// (docs/10 MOB-STUDENT-FORM, docs/09 SCR-STUDENT-FORM texts, docs/04 BR-STU-02 to BR-STU-07, BR-STU-12,
// BR-FEE-18, D-078, D-088, D-090, D-091, D-095). No React and no Expo imports, so Vitest runs it (D-079).
import {
  categoryHasClasses,
  categoryHasLicence,
  cleanIndianPhone,
  createStudentRequestSchema,
  exceedsPaise,
  discountRequestSchema,
  feeAfterDiscount,
  feeBeforeDiscount,
  isValidIndianPhone,
  needsAppNo,
  STUDENT_CATEGORIES,
  toPaise,
  updateStudentRequestSchema,
  type ConfirmItem,
  type CreateStudentRequest,
  type DiscountRequest,
  type Method,
  type Student,
  type UpdateStudentRequest,
} from '@pulikkal/shared';

// docs/09 SCR-STUDENT-FORM: the field texts, where docs/10 names none.
export const NAME_TEXT = "Enter the student's name (2 to 80 characters).";
export const PHONE_TEXT = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';
export const GENDER_TEXT = 'Choose Male or Female.';
export const DOB_TEXT = 'Enter the date of birth.';
export const CLASS_TEXT = 'Choose a licence class.';
export const ENROL_FUTURE_TEXT = 'The enrolment date cannot be after today.';
export const ENROL_PAST_TEXT = 'The enrolment date cannot be more than 365 days back.';
export const DISCOUNT_TEXT = 'Enter a discount from ₹0 up to the standard fee.';
export const REASON_TEXT = 'Give a reason of at least 5 characters.';
export const PAID_TEXT = 'Enter an amount from ₹1 up to the fee to pay.';
export const METHOD_TEXT = 'Choose how it was paid.';
export const LICENCE_NO_TEXT = 'Use up to 30 characters.';
export const LICENCE_DATE_TEXT = 'The date cannot be after today or before the enrolment date.';
export const FEE_BELOW_PAID_TEXT = 'The fee cannot be lower than the amount already paid. Record a refund first.';
// `APP_NO_REQUIRED` (BR-STU-20, D-105): under the application number, and the toast of "Change stage".
export const APP_NO_REQUIRED_TEXT =
  "Add the licence application number first. It is needed before the learner's test and the driving test.";

export type Category = Student['category'];
export type Gender = NonNullable<Student['gender']>;
export type Stage = Student['stage'];

export interface FormValues {
  name: string;
  whatsapp: string;
  gender: Gender | null;
  licenceClass: string | null;
  enrolDate: string;
  discount: string;
  discountReason: string;
  instructorId: number | null;
  paid: string;
  method: Method | null;
  reference: string;
  altPhone: string;
  dob: string;
  address: string;
  appNo: string;
  notes: string;
  stage: Stage;
  licenceNo: string;
  licenceIssuedOn: string;
}
export type FieldKey = keyof FormValues;
export type Errors = Partial<Record<FieldKey, string>>;
export type Built<T> = { body: T } | { errors: Errors; message?: string };

// The student fields the edit form reads. A Student from the API has all of them.
export type EditableStudent = Pick<
  Student,
  | 'category'
  | 'name'
  | 'whatsapp'
  | 'alt_phone'
  | 'gender'
  | 'dob'
  | 'address'
  | 'licence_class'
  | 'licence_app_no'
  | 'licence_no'
  | 'licence_issued_on'
  | 'enrol_date'
  | 'stage'
  | 'instructor'
  | 'notes'
>;

// ponytail: move to packages/shared when the error data is typed
export interface DuplicatePhoneStudent {
  code: string;
  name: string;
  category: Category;
}

// The students listed on a DUPLICATE_PHONE confirm item (docs/05 EP-STU-02, D-088). Any other item,
// and an entry without its code, name or category, gives no line.
export function duplicateStudentsOf(item: ConfirmItem): DuplicatePhoneStudent[] {
  const list = item.data?.students;
  if (item.code !== 'DUPLICATE_PHONE' || !Array.isArray(list)) return [];
  const out: DuplicatePhoneStudent[] = [];
  for (const entry of list as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { code, name, category } = entry as Record<string, unknown>;
    if (typeof code !== 'string' || typeof name !== 'string') continue;
    if (!STUDENT_CATEGORIES.includes(category as Category)) continue;
    out.push({ code, name, category: category as Category });
  }
  return out;
}

// Server field keys (docs/05 errors) to the form fields; a dotted key is matched on its last part.
const SERVER_FIELD: Partial<Record<string, FieldKey>> = {
  name: 'name',
  whatsapp: 'whatsapp',
  alt_phone: 'altPhone',
  gender: 'gender',
  dob: 'dob',
  address: 'address',
  licence_class: 'licenceClass',
  licence_app_no: 'appNo',
  stage: 'stage',
  licence_no: 'licenceNo',
  licence_issued_on: 'licenceIssuedOn',
  instructor_staff_id: 'instructorId',
  notes: 'notes',
  enrol_date: 'enrolDate',
  discount_paise: 'discount',
  discount_reason: 'discountReason',
  amount_paise: 'paid',
  method: 'method',
  reference: 'reference',
};

export function fieldOfServerKey(key: string): FieldKey | undefined {
  return SERVER_FIELD[key.split('.').pop() ?? key];
}

export function initialValues(student: EditableStudent | null, today: string): FormValues {
  if (!student) {
    return {
      name: '',
      whatsapp: '',
      gender: null,
      licenceClass: null,
      enrolDate: today,
      discount: '',
      discountReason: '',
      instructorId: null,
      paid: '',
      method: null,
      reference: '',
      altPhone: '',
      dob: '',
      address: '',
      appNo: '',
      notes: '',
      stage: 'enrolled',
      licenceNo: '',
      licenceIssuedOn: '',
    };
  }
  return {
    name: student.name,
    whatsapp: student.whatsapp,
    gender: student.gender,
    licenceClass: student.licence_class,
    enrolDate: student.enrol_date,
    discount: '',
    discountReason: '',
    instructorId: student.instructor?.id ?? null,
    paid: '',
    method: null,
    reference: '',
    altPhone: student.alt_phone ?? '',
    dob: student.dob ?? '',
    address: student.address ?? '',
    appNo: student.licence_app_no ?? '',
    notes: student.notes ?? '',
    stage: student.stage,
    licenceNo: student.licence_no ?? '',
    licenceIssuedOn: student.licence_issued_on ?? '',
  };
}

export function sameValues(a: FormValues, b: FormValues): boolean {
  return (Object.keys(a) as FieldKey[]).every((key) => a[key] === b[key]);
}

// The one place where typed rupees become paise (BR-FEE-18, D-095). The fee is the standard fee of the
// licence class and type, never typed. A blank discount is 0; a blank paid amount means no first
// payment. `feeToPay` is null while the discount is not a valid amount up to the standard fee.
export function amountsOf(
  values: FormValues,
  standardFee: number | null,
): { discountPaise: number | null; paidPaise: number | null; feeToPay: number | null } {
  const discountPaise = values.discount.trim() ? toPaise(values.discount) : 0;
  const paidPaise = values.paid.trim() ? toPaise(values.paid) : null;
  const feeToPay =
    standardFee !== null && discountPaise !== null && !exceedsPaise(discountPaise, standardFee)
      ? feeAfterDiscount(standardFee, discountPaise)
      : null;
  return { discountPaise, paidPaise, feeToPay };
}

export function serverErrors(fields: Record<string, string>): Errors {
  const out: Errors = {};
  for (const [key, message] of Object.entries(fields)) {
    const field = fieldOfServerKey(key);
    if (field) out[field] = message;
  }
  return out;
}

// Zod issues of the shared schema, placed on the same fields. A key with no field becomes a toast.
function issueResult(issues: { path: (string | number)[]; message: string }[]): {
  errors: Errors;
  message?: string;
} {
  const errors: Errors = {};
  let message: string | undefined;
  for (const issue of issues) {
    const field = fieldOfServerKey(String(issue.path[issue.path.length - 1] ?? ''));
    if (field) errors[field] = field === 'paid' ? PAID_TEXT : issue.message;
    else if (!message) message = issue.message;
  }
  return { errors, message };
}

// `standardFee` is the standard fee of the chosen class for this type (BR-STU-05), or null while no
// class is chosen.
export function buildAddBody(
  v: FormValues,
  category: Category,
  today: string,
  minEnrol: string,
  standardFee: number | null,
): Built<CreateStudentRequest> {
  const errors: Errors = {};
  const name = v.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = NAME_TEXT;
  if (!isValidIndianPhone(v.whatsapp)) errors.whatsapp = PHONE_TEXT;
  if (v.altPhone.trim() && !isValidIndianPhone(v.altPhone)) errors.altPhone = PHONE_TEXT;
  if (!v.gender) errors.gender = GENDER_TEXT;
  // D-105: the date of birth is taken when a student is added.
  if (!v.dob) errors.dob = DOB_TEXT;
  if (!v.licenceClass) errors.licenceClass = CLASS_TEXT;
  if (v.enrolDate > today) errors.enrolDate = ENROL_FUTURE_TEXT;
  else if (v.enrolDate < minEnrol) errors.enrolDate = ENROL_PAST_TEXT;

  const { discountPaise, paidPaise, feeToPay } = amountsOf(v, standardFee);
  // BR-FEE-18: the discount is from ₹0 up to the standard fee, with a reason once it is above 0.
  if (standardFee !== null && (discountPaise === null || feeToPay === null)) {
    errors.discount = DISCOUNT_TEXT;
  } else if (discountPaise !== null && discountPaise > 0 && v.discountReason.trim().length < 5) {
    errors.discountReason = REASON_TEXT;
  }
  const paidPresent = v.paid.trim() !== '';
  // ponytail: a first payment below ₹1 is caught only by the server (the schema allows 1 paisa).
  if (paidPresent && paidPaise === null) errors.paid = PAID_TEXT;
  // D-088: the first payment may not exceed the fee to pay (exceedsPaise, D-078). The server's
  // AMOUNT_EXCEEDS_BALANCE stays the final check.
  if (paidPaise !== null && feeToPay !== null && exceedsPaise(paidPaise, feeToPay)) {
    errors.paid = PAID_TEXT;
  }
  if (paidPresent && !v.method) errors.method = METHOD_TEXT;
  if (
    Object.keys(errors).length > 0 ||
    !v.gender ||
    !v.licenceClass ||
    discountPaise === null ||
    (paidPresent && paidPaise === null)
  ) {
    return { errors };
  }

  const address = v.address.trim();
  const appNo = v.appNo.trim();
  const notes = v.notes.trim();
  const reference = v.reference.trim();
  const body: CreateStudentRequest = {
    category,
    name,
    whatsapp: cleanIndianPhone(v.whatsapp),
    gender: v.gender,
    dob: v.dob,
    licence_class: v.licenceClass,
    enrol_date: v.enrolDate,
  };
  if (discountPaise > 0) {
    body.discount_paise = discountPaise;
    body.discount_reason = v.discountReason.trim();
  }
  if (v.altPhone.trim()) body.alt_phone = cleanIndianPhone(v.altPhone);
  if (address) body.address = address;
  if (appNo) body.licence_app_no = appNo;
  if (categoryHasClasses(category) && v.instructorId !== null) body.instructor_staff_id = v.instructorId;
  if (notes) body.notes = notes;
  if (paidPresent && paidPaise !== null && v.method) {
    body.initial_payment = {
      amount_paise: paidPaise,
      method: v.method,
      ...(reference ? { reference } : {}),
    };
  }

  // The shared schema of the endpoint has the last word on the body that is sent.
  const parsed = createStudentRequestSchema.safeParse(body);
  if (!parsed.success) return issueResult(parsed.error.issues);
  return { body };
}

// EP-STU-04 sends only the fields that changed (docs/05), so an unchanged number does not ask again.
// The stage and the licence fields belong to the types with a licence (D-090); with the stage
// Licence issued the licence number (up to 30 characters) and the date it was issued are asked (D-091).
export function buildEditBody(
  v: FormValues,
  student: EditableStudent,
  today: string,
): Built<UpdateStudentRequest> {
  const errors: Errors = {};
  const name = v.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = NAME_TEXT;
  if (!isValidIndianPhone(v.whatsapp)) errors.whatsapp = PHONE_TEXT;
  if (v.altPhone.trim() && !isValidIndianPhone(v.altPhone)) errors.altPhone = PHONE_TEXT;
  if (!v.licenceClass) errors.licenceClass = CLASS_TEXT;
  const hasLicence = categoryHasLicence(student.category);
  const issued = hasLicence && v.stage === 'licence_issued';
  if (issued) {
    if (v.licenceNo.trim().length > 30) errors.licenceNo = LICENCE_NO_TEXT;
    if (!v.licenceIssuedOn || v.licenceIssuedOn > today || v.licenceIssuedOn < student.enrol_date) {
      errors.licenceIssuedOn = LICENCE_DATE_TEXT;
    }
  }
  if (Object.keys(errors).length > 0 || !v.licenceClass) return { errors };

  const body: UpdateStudentRequest = {};
  if (name !== student.name) body.name = name;
  const whatsapp = cleanIndianPhone(v.whatsapp);
  if (whatsapp !== student.whatsapp) body.whatsapp = whatsapp;
  const alt = v.altPhone.trim() ? cleanIndianPhone(v.altPhone) : null;
  if (alt !== (student.alt_phone ?? null)) body.alt_phone = alt;
  if (v.gender && v.gender !== student.gender) body.gender = v.gender;
  // D-105: not asked for here, and a date of birth that is set is corrected, never removed.
  if (v.dob && v.dob !== student.dob) body.dob = v.dob;
  const address = v.address.trim() || null;
  if (address !== (student.address ?? null)) body.address = address;
  if (v.licenceClass !== student.licence_class) body.licence_class = v.licenceClass;
  const appNo = v.appNo.trim() || null;
  if (appNo !== (student.licence_app_no ?? null)) body.licence_app_no = appNo;
  if (hasLicence && v.stage !== student.stage) body.stage = v.stage;
  if (issued) {
    const licenceNo = v.licenceNo.trim() || null;
    if (licenceNo !== (student.licence_no ?? null)) body.licence_no = licenceNo;
    if (v.licenceIssuedOn !== (student.licence_issued_on ?? null)) {
      body.licence_issued_on = v.licenceIssuedOn;
    }
  }
  if (categoryHasClasses(student.category) && v.instructorId !== (student.instructor?.id ?? null)) {
    body.instructor_staff_id = v.instructorId;
  }
  const notes = v.notes.trim() || null;
  if (notes !== (student.notes ?? null)) body.notes = notes;

  // BR-STU-20: a stage of Learner's passed or later needs the application number; typing it in the same
  // save is enough. The server's APP_NO_REQUIRED stays the final check.
  if (needsAppNo(student, body)) return { errors: { appNo: APP_NO_REQUIRED_TEXT } };

  const parsed = updateStudentRequestSchema.safeParse(body);
  if (!parsed.success) return issueResult(parsed.error.issues);
  return { body };
}

export type StageInput = { stage: Stage; licenceNo: string; licenceIssuedOn: string };
export type StageErrors = Partial<Record<'licenceNo' | 'licenceIssuedOn', string>>;

// The profile's "Change stage" sheet (docs/10 MOB-STUDENT-PROFILE, D-091): EP-STU-04 with the stage, and
// with Licence issued the licence number (optional, up to 30 characters) and the date it was issued.
// An unchanged stage with no licence change gives an empty body.
export function buildStageBody(
  input: StageInput,
  student: Pick<EditableStudent, 'stage' | 'licence_no' | 'licence_issued_on' | 'enrol_date'>,
  today: string,
): { body: UpdateStudentRequest } | { errors: StageErrors } {
  const body: UpdateStudentRequest = {};
  if (input.stage !== student.stage) body.stage = input.stage;
  if (input.stage === 'licence_issued') {
    const errors: StageErrors = {};
    if (input.licenceNo.trim().length > 30) errors.licenceNo = LICENCE_NO_TEXT;
    if (!input.licenceIssuedOn || input.licenceIssuedOn > today || input.licenceIssuedOn < student.enrol_date) {
      errors.licenceIssuedOn = LICENCE_DATE_TEXT;
    }
    if (Object.keys(errors).length > 0) return { errors };
    const licenceNo = input.licenceNo.trim() || null;
    if (licenceNo !== (student.licence_no ?? null)) body.licence_no = licenceNo;
    if (input.licenceIssuedOn !== (student.licence_issued_on ?? null)) {
      body.licence_issued_on = input.licenceIssuedOn;
    }
  }
  return { body };
}

export type DiscountErrors = Partial<Record<'discount' | 'discountReason', string>>;

// The profile's "Give discount" sheet (docs/10 MOB-STUDENT-PROFILE, BR-FEE-18, D-095): the whole discount
// of the student, from ₹0 up to the fee before discount; the fee to pay never falls below what is paid.
export function buildDiscountBody(
  input: { discount: string; reason: string },
  money: { total_fee_paise: number; paid_paise: number },
  currentDiscountPaise: number,
): { body: DiscountRequest } | { errors: DiscountErrors } {
  const before = feeBeforeDiscount(money.total_fee_paise, currentDiscountPaise);
  const discount = input.discount.trim() ? toPaise(input.discount) : 0;
  const errors: DiscountErrors = {};
  if (discount === null || exceedsPaise(discount, before)) errors.discount = DISCOUNT_TEXT;
  else if (exceedsPaise(money.paid_paise, feeAfterDiscount(before, discount))) {
    errors.discount = FEE_BELOW_PAID_TEXT;
  }
  if (discount !== null && discount > 0 && input.reason.trim().length < 5) errors.discountReason = REASON_TEXT;
  if (discount === null || Object.keys(errors).length > 0) return { errors };
  const body: DiscountRequest = discount > 0
    ? { discount_paise: discount, reason: input.reason.trim() }
    : { discount_paise: 0 };
  const parsed = discountRequestSchema.safeParse(body);
  return parsed.success ? { body } : { errors: { discount: DISCOUNT_TEXT } };
}
