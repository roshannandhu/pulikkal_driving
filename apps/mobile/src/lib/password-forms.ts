// Pure checks of the password and user ID forms (D-115): MOB-LOGIN, the forgot-password screen and the
// "Password" and "User ID" sheets of MOB-MORE. The rules themselves come from packages/shared.
// No React and no Expo imports, so Vitest runs it (D-079).
import { ApiError, newPasswordSchema, USERNAME_PATTERN } from '@pulikkal/shared';
import { nonApiErrorText } from './error-text';

export const LOGIN_EMPTY_TEXT = 'Enter your Gmail address or user ID.';
export const PASSWORD_EMPTY_TEXT = 'Enter your password.';
export const PASSWORDS_DIFFER_TEXT = 'The two passwords are not the same.';
export const USERNAME_INVALID_TEXT =
  'Use 4 to 20 characters: small letters, numbers, dot or underscore.';

/** The login field of MOB-LOGIN and of the forgot-password screen. */
export function loginError(login: string): string | undefined {
  return login.trim() ? undefined : LOGIN_EMPTY_TEXT;
}

export interface SignInErrors {
  login?: string;
  password?: string;
}

export function signInErrors(login: string, password: string): SignInErrors {
  const errors: SignInErrors = {};
  const loginText = loginError(login);
  if (loginText) errors.login = loginText;
  if (!password) errors.password = PASSWORD_EMPTY_TEXT;
  return errors;
}

export interface PasswordFormValues {
  /** Asked only when a password is already set (EP-AUTH-10). */
  hasPassword: boolean;
  current: string;
  next: string;
  repeat: string;
}

export interface PasswordFormErrors {
  current?: string;
  next?: string;
  repeat?: string;
}

export function passwordFormErrors(values: PasswordFormValues): PasswordFormErrors {
  const errors: PasswordFormErrors = {};
  if (values.hasPassword && !values.current) errors.current = PASSWORD_EMPTY_TEXT;
  const parsed = newPasswordSchema.safeParse(values.next);
  if (!parsed.success) errors.next = parsed.error.issues[0]?.message;
  if (values.repeat !== values.next) errors.repeat = PASSWORDS_DIFFER_TEXT;
  return errors;
}

/** The server trims and lower-cases a user ID (usernameSchema); the form sends it the same way. */
export function cleanUsername(text: string): string {
  return text.trim().toLowerCase();
}

export function usernameError(text: string): string | undefined {
  return USERNAME_PATTERN.test(cleanUsername(text)) ? undefined : USERNAME_INVALID_TEXT;
}

/**
 * Why saving the forced new password failed (D-121). The sheet is a Modal that covers the toast layer,
 * so the text is shown under the "New password" field and never as a toast.
 */
export function forcedPasswordFailureText(err: unknown): string {
  if (err instanceof ApiError) return err.fields?.new_password ?? err.message;
  return nonApiErrorText(err);
}
