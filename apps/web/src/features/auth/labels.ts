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
  NOT_REGISTERED:
    'This Google account is not registered. Ask the owner to add your Gmail address.',
  USER_INACTIVE: 'This account has been switched off. Contact the owner.',
  WRONG_BRANCH: "This account belongs to another branch. Use your own branch's login page.",
  WRONG_LOGIN_PAGE: "This page is for the owner. Use your branch's login page.",
  GOOGLE_TOKEN_INVALID: 'Google sign-in failed. Try again.',
  RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
  HANDOFF_INVALID: 'Sign-in from the desktop app did not complete. Try again.',
};

export const SESSION_ENDED_TEXT = 'Please sign in again.';
export const DESKTOP_ONLY_TEXT = 'This page must be opened from the desktop app.';
export const GOOGLE_LOAD_FAILED_TEXT =
  'Google sign-in could not load. Check the internet and reload.';
