// Pure logic of the student form: the field checks, the request bodies and the form values
// (docs/10 MOB-STUDENT-FORM, docs/09 SCR-STUDENT-FORM texts, docs/04 BR-STU-02 to BR-STU-07, D-078,
// D-088). No React and no Expo imports, so Vitest runs it (D-079).
import {
  cleanIndianPhone,
  createStudentRequestSchema,
  exceedsPaise,
  isValidIndianPhone,
  toPaise,
  updateStudentRequestSchema,
  type ConfirmItem,
  type CreateStudentRequest,
  type Method,
  type Student,
  type UpdateStudentRequest,
} from '@pulikkal/shared';

// docs/09 SCR-STUDENT-FORM: the field texts, where docs/10 names none.
export const NAME_TEXT = "Enter the student's name (2 to 80 characters).";
export const PHONE_TEXT = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';
export const GENDER_TEXT = 'Choose Male or Female.';
export const CLASS_TEXT = 'Choose a licence class.';
export const ENROL_FUTURE_TEXT = 'The enrolment date cannot be after today.';
export const ENROL_PAST_TEXT = 'The enrolment date cannot be more than 365 days back.';
export const FEE_TEXT = 'Enter the total fee (0 or more).';
export const PAID_TEXT = 'Enter an amount from ₹1 up to the total fee.';
export const METHOD_TEXT = 'Choose how it was paid.';

export type Category = Student['category'];
export type Gender = NonNullable<Student['gender']>;
export type Stage = Student['stage'];

export interface FormValues {
  name: string;
  whatsapp: string;
  gender: Gender | null;
  licenceClass: string | null;
  enrolDate: string;
  fee: string;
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
}
export type FieldKey = keyof FormValues;
export type Errors = Partial<Record<FieldKey, string>>;
export type Built<T> = { body: T } | { errors: Errors; message?: string };

// The student fields the edit form reads. A Student from the API has all of them.
export type EditableStudent = Pick<
  Student,
  | 'name'
  | 'whatsapp'
  | 'alt_phone'
  | 'gender'
  | 'dob'
  | 'address'
  | 'licence_class'
  | 'licence_app_no'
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
    if (category !== 'learning' && category !== 'licence_only') continue;
    out.push({ code, name, category });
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
  instructor_staff_id: 'instructorId',
  notes: 'notes',
  enrol_date: 'enrolDate',
  total_fee_paise: 'fee',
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
      fee: '',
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
    };
  }
  return {
    name: student.name,
    whatsapp: student.whatsapp,
    gender: student.gender,
    licenceClass: student.licence_class,
    enrolDate: student.enrol_date,
    fee: '',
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
  };
}

export function sameValues(a: FormValues, b: FormValues): boolean {
  return (Object.keys(a) as FieldKey[]).every((key) => a[key] === b[key]);
}

// The one place where typed rupees become paise. A blank paid amount means no first payment.
export function amountsOf(values: FormValues): { feePaise: number | null; paidPaise: number | null } {
  return {
    feePaise: toPaise(values.fee),
    paidPaise: values.paid.trim() ? toPaise(values.paid) : null,
  };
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

export function buildAddBody(
  v: FormValues,
  category: Category,
  today: string,
  minEnrol: string,
): Built<CreateStudentRequest> {
  const errors: Errors = {};
  const name = v.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = NAME_TEXT;
  if (!isValidIndianPhone(v.whatsapp)) errors.whatsapp = PHONE_TEXT;
  if (v.altPhone.trim() && !isValidIndianPhone(v.altPhone)) errors.altPhone = PHONE_TEXT;
  if (!v.gender) errors.gender = GENDER_TEXT;
  if (!v.licenceClass) errors.licenceClass = CLASS_TEXT;
  if (v.enrolDate > today) errors.enrolDate = ENROL_FUTURE_TEXT;
  else if (v.enrolDate < minEnrol) errors.enrolDate = ENROL_PAST_TEXT;
  const { feePaise, paidPaise } = amountsOf(v);
  if (feePaise === null) errors.fee = FEE_TEXT;
  const paidPresent = v.paid.trim() !== '';
  // ponytail: a first payment below ₹1 is caught only by the server (the schema allows 1 paisa).
  if (paidPresent && paidPaise === null) errors.paid = PAID_TEXT;
  // D-088: the first payment may not exceed the total fee (exceedsPaise, D-078). The server's
  // AMOUNT_EXCEEDS_BALANCE stays the final check.
  if (paidPaise !== null && feePaise !== null && exceedsPaise(paidPaise, feePaise)) {
    errors.paid = PAID_TEXT;
  }
  if (paidPresent && !v.method) errors.method = METHOD_TEXT;
  if (
    Object.keys(errors).length > 0 ||
    !v.gender ||
    !v.licenceClass ||
    feePaise === null ||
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
    licence_class: v.licenceClass,
    enrol_date: v.enrolDate,
    total_fee_paise: feePaise,
  };
  if (v.altPhone.trim()) body.alt_phone = cleanIndianPhone(v.altPhone);
  if (v.dob) body.dob = v.dob;
  if (address) body.address = address;
  if (appNo) body.licence_app_no = appNo;
  if (category === 'learning' && v.instructorId !== null) body.instructor_staff_id = v.instructorId;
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
export function buildEditBody(v: FormValues, student: EditableStudent): Built<UpdateStudentRequest> {
  const errors: Errors = {};
  const name = v.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = NAME_TEXT;
  if (!isValidIndianPhone(v.whatsapp)) errors.whatsapp = PHONE_TEXT;
  if (v.altPhone.trim() && !isValidIndianPhone(v.altPhone)) errors.altPhone = PHONE_TEXT;
  if (!v.licenceClass) errors.licenceClass = CLASS_TEXT;
  if (Object.keys(errors).length > 0 || !v.licenceClass) return { errors };

  const body: UpdateStudentRequest = {};
  if (name !== student.name) body.name = name;
  const whatsapp = cleanIndianPhone(v.whatsapp);
  if (whatsapp !== student.whatsapp) body.whatsapp = whatsapp;
  const alt = v.altPhone.trim() ? cleanIndianPhone(v.altPhone) : null;
  if (alt !== (student.alt_phone ?? null)) body.alt_phone = alt;
  if (v.gender && v.gender !== student.gender) body.gender = v.gender;
  const dob = v.dob || null;
  if (dob !== (student.dob ?? null)) body.dob = dob;
  const address = v.address.trim() || null;
  if (address !== (student.address ?? null)) body.address = address;
  if (v.licenceClass !== student.licence_class) body.licence_class = v.licenceClass;
  const appNo = v.appNo.trim() || null;
  if (appNo !== (student.licence_app_no ?? null)) body.licence_app_no = appNo;
  if (v.stage !== student.stage) body.stage = v.stage;
  if (v.instructorId !== (student.instructor?.id ?? null)) body.instructor_staff_id = v.instructorId;
  const notes = v.notes.trim() || null;
  if (notes !== (student.notes ?? null)) body.notes = notes;

  const parsed = updateStudentRequestSchema.safeParse(body);
  if (!parsed.success) return issueResult(parsed.error.issues);
  return { body };
}
