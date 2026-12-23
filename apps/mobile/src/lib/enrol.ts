// Pure logic of "Add student" for an instructor (docs/10 MOB-ENROL, BR-STU-19, D-094): the types and classes
// the owner allows, the field checks and the body of EP-STU-19. No React and no Expo imports, so Vitest runs
// it (D-079).
import {
  cleanIndianPhone,
  enrolRequestSchema,
  exceedsPaise,
  isValidIndianPhone,
  STUDENT_CATEGORIES,
  toPaise,
  type EnrolOption,
  type EnrolRequest,
  type Method,
} from '@pulikkal/shared';
import {
  CLASS_TEXT,
  GENDER_TEXT,
  NAME_TEXT,
  PHONE_TEXT,
  type Category,
  type Gender,
} from './student-form';

export const ENROL_AMOUNT_TEXT = 'Enter an amount from ₹1 up to the fee.';

export interface EnrolInput {
  category: Category | null;
  name: string;
  whatsapp: string;
  gender: Gender | null;
  licenceClass: string | null;
  amount: string;
  method: Extract<Method, 'cash' | 'upi'>;
  reference: string;
}
export type EnrolErrors = Partial<
  Record<'name' | 'whatsapp' | 'gender' | 'licenceClass' | 'amount', string>
>;

// The types of `enrol_options`, each once, in the order of docs/07 section 8 (Learning + Licence first).
export function enrolTypes(options: readonly EnrolOption[]): Category[] {
  const present = new Set(options.map((option) => option.category));
  return STUDENT_CATEGORIES.filter((category) => present.has(category));
}

// The classes offered for a type, with their standard fee.
export function enrolClassesFor(options: readonly EnrolOption[], category: Category): EnrolOption[] {
  return options.filter((option) => option.category === category);
}

// `fee` is the standard fee of the chosen class (null while none is chosen). The first payment is from ₹1 up
// to the fee (exceedsPaise, D-078); the server's AMOUNT_EXCEEDS_BALANCE stays the final check.
export function buildEnrolBody(
  input: EnrolInput,
  fee: number | null,
): { body: EnrolRequest } | { errors: EnrolErrors } {
  const errors: EnrolErrors = {};
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = NAME_TEXT;
  if (!isValidIndianPhone(input.whatsapp)) errors.whatsapp = PHONE_TEXT;
  if (!input.gender) errors.gender = GENDER_TEXT;
  if (!input.licenceClass || fee === null) errors.licenceClass = CLASS_TEXT;

  const amountPresent = input.amount.trim() !== '';
  const amountPaise = amountPresent ? toPaise(input.amount) : null;
  if (amountPresent) {
    if (amountPaise === null || amountPaise < 100 || (fee !== null && exceedsPaise(amountPaise, fee))) {
      errors.amount = ENROL_AMOUNT_TEXT;
    }
  }
  if (Object.keys(errors).length > 0 || !input.category || !input.gender || !input.licenceClass) {
    return { errors };
  }

  const reference = input.reference.trim();
  const body: EnrolRequest = {
    category: input.category,
    name,
    whatsapp: cleanIndianPhone(input.whatsapp),
    gender: input.gender,
    // D-105: required. The field is built in the Android screens step; until then this body does
    // not pass the shared schema below.
    dob: '',
    licence_class: input.licenceClass,
  };
  if (amountPaise !== null) {
    body.payment = {
      amount_paise: amountPaise,
      method: input.method,
      ...(input.method === 'upi' && reference ? { reference } : {}),
    };
  }
  const parsed = enrolRequestSchema.safeParse(body);
  return parsed.success ? { body } : { errors: { name: NAME_TEXT } };
}
