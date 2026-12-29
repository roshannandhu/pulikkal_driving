import type { Role } from '@pulikkal/shared';

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Owner',
  staff: 'Branch staff',
  instructor: 'Instructor',
  vehicle_incharge: 'Vehicle In-charge',
};

/**
 * Exact validation/error messages from docs/09 SCR-LOGIN.
 */
export const LOGIN_ERROR_TEXT: Record<string, string> = {
  NOT_REGISTERED: 'This Google account is not registered. Ask the owner to add your Gmail address.',
  USER_INACTIVE: 'This account has been switched off. Contact the owner.',
  WRONG_BRANCH: "This account belongs to another branch. Use your own branch's login page.",
  WRONG_LOGIN_PAGE: "This page is for the owner. Use your branch's login page.",
  GOOGLE_TOKEN_INVALID: 'Google sign-in failed. Try again.',
  RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
  HANDOFF_INVALID: 'Sign-in from the desktop app did not complete. Try again.',
};

// D-115: the texts the password screens share.
export const LOGIN_REQUIRED_TEXT = 'Enter your Gmail address or user ID.';
export const PASSWORD_REQUIRED_TEXT = 'Enter your password.';
export const PASSWORDS_DIFFER_TEXT = 'The two passwords are not the same.';
export const USERNAME_RULE_TEXT =
  'Use 4 to 20 characters: small letters, numbers, dot or underscore.';

// D-131: the texts of the emailed-code steps of SCR-LOGIN.
export const CODE_EMAIL_REQUIRED_TEXT = 'Enter your Gmail address.';
export const CODE_DIGITS_REQUIRED_TEXT = 'Enter the 6 digits from the email.';
export const CODE_SENT_TEXT = 'If this address is listed, a code was sent. Check your Gmail.';
export const CODE_INVALID_TEXT = 'That code is wrong or has expired. Ask for a new one.';
export const CODE_RESEND_SECONDS = 30;

export const SESSION_ENDED_TEXT = 'Please sign in again.';
export const DESKTOP_ONLY_TEXT = 'This page must be opened from the desktop app.';
export const GOOGLE_LOAD_FAILED_TEXT =
  'Google sign-in could not load. Check the internet and reload.';
