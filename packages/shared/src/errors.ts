/**
 * Complete error table from docs/05-api-reference.md §2.
 * Messages are plain English, sentence case, and tell the user what to do next.
 */
export interface ErrorDefinition {
  readonly status: number;
  readonly message: string;
}

export const ERRORS = {
  VALIDATION: {
    status: 400,
    message: 'Some details are invalid. Check the highlighted fields and try again.',
  },
  BRANCH_REQUIRED: {
    status: 400,
    message: 'Choose a branch before opening this page.',
  },
  UNAUTHENTICATED: {
    status: 401,
    message: 'Please sign in again.',
  },
  GOOGLE_TOKEN_INVALID: {
    status: 401,
    message: 'Google sign-in could not be verified. Try signing in again.',
  },
  BAD_CREDENTIALS: {
    status: 401,
    message: 'The Gmail address, user ID or password is wrong.',
  },
  CODE_INVALID: {
    status: 401,
    message: 'That code is wrong or has expired. Ask for a new one.',
  },
  WRONG_PASSWORD: {
    status: 403,
    message: 'The current password is wrong.',
  },
  FORBIDDEN: {
    status: 403,
    message: 'You do not have access to this.',
  },
  BRANCH_FORBIDDEN: {
    status: 403,
    message: 'You can only access your own branch.',
  },
  NOT_REGISTERED: {
    status: 403,
    message: 'This Google account is not added to the school. Ask the owner to add your email.',
  },
  USER_INACTIVE: {
    status: 403,
    message: 'This account is switched off. Contact the owner.',
  },
  WRONG_BRANCH: {
    status: 403,
    message: 'This account belongs to another branch.',
  },
  WRONG_LOGIN_PAGE: {
    status: 403,
    message: 'Use your branch sign-in page to enter.',
  },
  CSRF: {
    status: 403,
    message: 'This request could not be verified. Reload the page and try again.',
  },
  NOT_FOUND: {
    status: 404,
    message: 'This record could not be found in this branch.',
  },
  CONFIRM_REQUIRED: {
    status: 409,
    message: 'Please confirm before continuing.',
  },
  IDEMPOTENCY_CONFLICT: {
    status: 409,
    message: 'This request is still being processed. Wait a moment and try again.',
  },
  ALREADY_VOIDED: {
    status: 409,
    message: 'This entry is already cancelled.',
  },
  STUDENT_ARCHIVED: {
    status: 409,
    message: 'This student is archived. Restore the student before making changes.',
  },
  GROUP_PERIOD_OVERLAP: {
    status: 409,
    message: 'These dates overlap an active batch period. Choose different dates.',
  },
  HAS_CLASSES: {
    status: 409,
    message: 'A student with completed classes cannot be changed to Licence Only.',
  },
  EXISTS: {
    status: 409,
    message: 'This value is already in use. Enter a different one.',
  },
  SENDER_IN_USE: {
    status: 409,
    message: 'This WhatsApp number is assigned to a branch. Unassign it before deleting.',
  },
  LAST_SUPER_ADMIN: {
    status: 409,
    message: 'The only active owner cannot be switched off or changed to another role.',
  },
  WRONG_STATUS: {
    status: 409,
    message: 'This action is not allowed for the current status.',
  },
  CASH_NOT_HANDED_OVER: {
    status: 409,
    message: 'An instructor still holds cash from this student. Record the hand-over first.',
  },
  // EP-STU-22 (BR-STU-22, D-133): a collection request of this student waits for approval.
  COLLECTION_PENDING: {
    status: 409,
    message: 'A collection for this student is waiting for approval. Approve or reject it first.',
  },
  VEHICLE_LOG_EXISTS: {
    status: 409,
    message:
      'This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong.',
  },
  GROUP_NAME_LOCKED: {
    status: 422,
    message: 'The group name cannot be changed after the WhatsApp group is created.',
  },
  CATEGORY_NOT_ALLOWED: {
    status: 422,
    message: 'Entries cannot be moved to or from the Salary category, and the Paperwork category is used only by paperwork jobs.',
  },
  LINKED_ENTRY: {
    status: 422,
    message: 'This entry belongs to the vehicle log or to a paperwork job. Change it there.',
  },
  AMOUNT_EXCEEDS_BALANCE: {
    status: 422,
    message: 'The amount is more than the remaining balance. Enter a lower amount.',
  },
  REFUND_EXCEEDS_PAID: {
    status: 422,
    message: 'The refund is more than the amount paid. Enter a lower amount.',
  },
  VOID_WOULD_GO_NEGATIVE: {
    status: 422,
    message: 'Cancelling this payment would make the paid total negative. Cancel the refund first.',
  },
  VOID_WOULD_EXCEED_FEE: {
    status: 422,
    message: 'Cancelling this refund would make the paid total higher than the fee.',
  },
  FEE_BELOW_PAID: {
    status: 422,
    message: 'The total fee cannot be lower than the amount already paid. Record a refund first.',
  },
  BACKDATE_NOTE_REQUIRED: {
    status: 422,
    message: 'Add a note when recording a date more than 3 days ago.',
  },
  NO_BALANCE: {
    status: 422,
    message: 'This student has no pending balance.',
  },
  CLASS_COUNT_OUT_OF_RANGE: {
    status: 422,
    message: 'The class count cannot go below 0 or above the total classes.',
  },
  NOT_A_LEARNING_STUDENT: {
    status: 422,
    message: 'Classes are only tracked for students who take classes.',
  },
  APP_NO_REQUIRED: {
    status: 422,
    message: 'Add the application number first.',
  },
  USE_SALARY_ENDPOINT: {
    status: 422,
    message: 'Record salary payments from the Staff and salary screen.',
  },
  WA_BLOCKED: {
    status: 422,
    message: 'WhatsApp messages are turned off for this student.',
  },
  WA_INVALID: {
    status: 422,
    message: 'This number is not on WhatsApp. Update the student number and try again.',
  },
  WA_NO_SENDER: {
    status: 422,
    message: 'No WhatsApp number is assigned to this branch. Ask the owner to link one.',
  },
  TEMPLATE_DISABLED: {
    status: 422,
    message: 'This WhatsApp message template is switched off.',
  },
  TEMPLATE_UNKNOWN_VARIABLE: {
    status: 422,
    message: 'This message contains an unknown variable. Use only the listed chips.',
  },
  GROUP_NOT_READY: {
    status: 422,
    message: 'This WhatsApp group is not ready yet. Wait or paste an invite link first.',
  },
  // The server's message names the students: `genderRequiredMessage` in group-rules.ts (BR-GRP-05, D-129).
  GENDER_REQUIRED: {
    status: 422,
    message: 'Set the gender of these students before adding them to a group.',
  },
  ATTENDANCE_TOO_EARLY: {
    status: 422,
    message: 'Attendance can be marked from the class date onward.',
  },
  CLASS_NOT_EDITABLE: {
    status: 422,
    message: 'A cancelled or finished Road Safety Class cannot be edited.',
  },
  INVITEE_MARKED: {
    status: 422,
    message: 'A student with marked attendance cannot be removed. Change their mark instead.',
  },
  UNKNOWN_BINDING: {
    status: 422,
    message: 'The selected database or file storage binding is not configured on the server.',
  },
  FILE_TOO_LARGE: {
    status: 422,
    message: 'This file is larger than 5 MB. Choose a smaller file.',
  },
  FILE_TYPE: {
    status: 422,
    message: 'Unsupported file type. Upload a JPG, PNG, WebP or PDF file.',
  },
  HANDOFF_INVALID: {
    status: 422,
    message: 'The sign-in code is wrong or expired. Start sign-in again from the desktop app.',
  },
  USERNAME_TAKEN: {
    status: 409,
    message: 'This user ID is taken. Choose another.',
  },
  RESET_LINK_INVALID: {
    status: 422,
    message: 'This link is wrong, used or expired. Ask for a new one.',
  },
  ACCOUNT_LOCKED: {
    status: 429,
    message: 'Too many wrong passwords. Wait 15 minutes, or sign in with Google.',
  },
  RATE_LIMITED: {
    status: 429,
    message: 'Too many sign-in attempts. Wait a minute and try again.',
  },
  INTERNAL: {
    status: 500,
    message: 'Something went wrong. Try again in a moment.',
  },
  SERVICE_LIMIT: {
    status: 503,
    message: "The system has reached today's free usage limit. Contact the owner.",
  },
} as const satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof ERRORS;

export function errorStatus(code: ErrorCode): number {
  return ERRORS[code].status;
}

export function errorMessage(code: ErrorCode): string {
  return ERRORS[code].message;
}

export function isErrorCode(value: string): value is ErrorCode {
  return Object.prototype.hasOwnProperty.call(ERRORS, value);
}
