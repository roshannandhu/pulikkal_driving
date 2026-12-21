import type {
  DocumentKind,
  LicenceClassItem,
  Method,
  StudentCategory,
  StudentGender,
  StudentStage,
} from '@pulikkal/shared';

export const CATEGORY_LABELS: Record<StudentCategory, string> = {
  licence_only: 'Licence Only',
  learning: 'Learning',
};

export const GENDER_LABELS: Record<StudentGender, string> = {
  male: 'Male',
  female: 'Female',
};

export const METHOD_LABELS: Record<Method, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  other: 'Other',
};

export const STAGE_ORDER: readonly StudentStage[] = [
  'enrolled',
  'learners_applied',
  'learners_passed',
  'test_scheduled',
  'test_failed',
  'test_passed',
  'licence_issued',
] as const;

export const STAGE_LABELS: Record<StudentStage, string> = {
  enrolled: 'Enrolled',
  learners_applied: "Learner's applied",
  learners_passed: "Learner's passed",
  test_scheduled: 'Test scheduled',
  test_failed: 'Test failed',
  test_passed: 'Test passed',
  licence_issued: 'Licence issued',
};

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  photo: 'Photo',
  id_proof: 'ID proof',
  address_proof: 'Address proof',
  learners_licence: "Learner's licence",
  medical: 'Medical certificate',
  other: 'Other',
};

export const DOCUMENT_KIND_OPTIONS: { value: DocumentKind; label: string }[] = [
  { value: 'photo', label: DOCUMENT_KIND_LABELS.photo },
  { value: 'id_proof', label: DOCUMENT_KIND_LABELS.id_proof },
  { value: 'address_proof', label: DOCUMENT_KIND_LABELS.address_proof },
  { value: 'learners_licence', label: DOCUMENT_KIND_LABELS.learners_licence },
  { value: 'medical', label: DOCUMENT_KIND_LABELS.medical },
  { value: 'other', label: DOCUMENT_KIND_LABELS.other },
];

export const STUDENT_FORM_RULE_MESSAGES: Record<string, string> = {
  FEE_BELOW_PAID: 'The fee cannot be lower than the amount already paid. Record a refund first.',
  HAS_CLASSES: 'This student has completed classes, so the category cannot be changed to Licence Only.',
  CLASS_COUNT_OUT_OF_RANGE:
    'Total classes cannot be lower than the classes already completed, or more than 100.',
  STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
};

export const DOCUMENT_RULE_MESSAGES: Record<string, string> = {
  FILE_TOO_LARGE: 'The file is larger than 5 MB.',
  FILE_TYPE: 'Use a photo (JPG, PNG, WebP) or a PDF.',
};

export function licenceClassLabel(code: string, classes?: LicenceClassItem[]): string {
  const match = classes?.find((c) => c.code === code);
  return match?.label ?? code;
}
