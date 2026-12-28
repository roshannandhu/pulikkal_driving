import { ApiError, meUsernameRequestSchema } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import {
  cleanUsername,
  forcedPasswordFailureText,
  LOGIN_EMPTY_TEXT,
  loginError,
  PASSWORD_EMPTY_TEXT,
  passwordFormErrors,
  PASSWORDS_DIFFER_TEXT,
  signInErrors,
  USERNAME_INVALID_TEXT,
  usernameError,
} from './password-forms';

describe('the password form of MOB-LOGIN (D-115)', () => {
  it('names each empty field', () => {
    expect(signInErrors('', '')).toEqual({ login: LOGIN_EMPTY_TEXT, password: PASSWORD_EMPTY_TEXT });
    expect(signInErrors('   ', 'x')).toEqual({ login: LOGIN_EMPTY_TEXT });
    expect(signInErrors('staff.a', '')).toEqual({ password: PASSWORD_EMPTY_TEXT });
    expect(LOGIN_EMPTY_TEXT).toBe('Enter your Gmail address or user ID.');
    expect(PASSWORD_EMPTY_TEXT).toBe('Enter your password.');
  });

  it('passes a filled form, and does not judge the password length at sign-in', () => {
    expect(signInErrors('staff.a@test', 'short')).toEqual({});
  });

  it('checks the one field of the forgot-password screen', () => {
    expect(loginError('')).toBe(LOGIN_EMPTY_TEXT);
    expect(loginError('owner')).toBeUndefined();
  });
});

describe('the "Password" sheet (EP-AUTH-10)', () => {
  const ok = { hasPassword: true, current: 'old-password', next: 'new-password', repeat: 'new-password' };

  it('passes a complete form', () => {
    expect(passwordFormErrors(ok)).toEqual({});
  });

  it('asks for the current password only when one is set', () => {
    expect(passwordFormErrors({ ...ok, current: '' })).toEqual({ current: PASSWORD_EMPTY_TEXT });
    expect(passwordFormErrors({ ...ok, hasPassword: false, current: '' })).toEqual({});
  });

  it('holds the new password to 8 to 72 characters', () => {
    const seven = 'a'.repeat(7);
    const long = 'a'.repeat(73);
    expect(passwordFormErrors({ ...ok, next: seven, repeat: seven }).next).toBe(
      'Use at least 8 characters.',
    );
    expect(passwordFormErrors({ ...ok, next: long, repeat: long }).next).toBe(
      'Use at most 72 characters.',
    );
    expect(passwordFormErrors({ ...ok, next: 'a'.repeat(8), repeat: 'a'.repeat(8) })).toEqual({});
    expect(passwordFormErrors({ ...ok, next: 'a'.repeat(72), repeat: 'a'.repeat(72) })).toEqual({});
  });

  it('wants the two passwords equal', () => {
    expect(passwordFormErrors({ ...ok, repeat: 'new-passwore' })).toEqual({
      repeat: PASSWORDS_DIFFER_TEXT,
    });
    expect(PASSWORDS_DIFFER_TEXT).toBe('The two passwords are not the same.');
  });
});

describe('the "User ID" sheet (EP-AUTH-11)', () => {
  it('accepts 4 to 20 of a-z 0-9 . _', () => {
    for (const id of ['arun', 'staff.a', 'a_b.c9', 'a'.repeat(20)]) {
      expect(usernameError(id)).toBeUndefined();
      expect(meUsernameRequestSchema.safeParse({ username: cleanUsername(id) }).success).toBe(true);
    }
  });

  it('refuses what the pattern refuses, so it can never look like an email', () => {
    for (const id of ['', 'abc', 'a'.repeat(21), 'arun@gmail.com', 'arun raj', 'arun-raj']) {
      expect(usernameError(id)).toBe(USERNAME_INVALID_TEXT);
    }
    expect(USERNAME_INVALID_TEXT).toBe(
      'Use 4 to 20 characters: small letters, numbers, dot or underscore.',
    );
  });

  it('sends it trimmed and in small letters, as the server stores it', () => {
    expect(cleanUsername('  Arun.Raj ')).toBe('arun.raj');
    expect(usernameError('  Arun.Raj ')).toBeUndefined();
  });
});

describe('the forced "Choose your own password" sheet (D-121)', () => {
  it('shows a refused password under the field, and never as a toast under the sheet', () => {
    const fields = new ApiError({
      status: 400,
      code: 'VALIDATION',
      message: 'Check the form.',
      fields: { new_password: 'Use at least 8 characters.' },
    });
    expect(forcedPasswordFailureText(fields)).toBe('Use at least 8 characters.');
    const rule = new ApiError({ status: 409, code: 'WRONG_STATUS', message: 'Not allowed now.' });
    expect(forcedPasswordFailureText(rule)).toBe('Not allowed now.');
  });

  it('says "No internet connection" only when there was no answer, else "Something went wrong. Try again."', () => {
    expect(forcedPasswordFailureText(new TypeError('Network request failed'))).toBe('No internet connection');
    expect(forcedPasswordFailureText(new Error('boom'))).toBe('Something went wrong. Try again.');
  });
});
