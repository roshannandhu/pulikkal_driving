import { ApiError } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { GOOGLE_NOT_SET_UP_TEXT, googleSignInErrorText } from './google-signin-error';

describe('Google sign-in error text (D-117)', () => {
  it.each([
    ['code 10 as text', { code: '10', message: 'DEVELOPER_ERROR: Follow troubleshooting' }],
    ['code 10 as a number', { code: 10 }],
    ['the DEVELOPER_ERROR name', { code: 'DEVELOPER_ERROR' }],
    ['a DEVELOPER_ERROR message with another code', { code: 'x', message: 'DEVELOPER_ERROR: bad' }],
    ['missing Play Services', { code: 'PLAY_SERVICES_NOT_AVAILABLE', message: 'Play services not available' }],
  ])('%s says the build is not set up', (_name, err) => {
    expect(googleSignInErrorText(err)).toBe(GOOGLE_NOT_SET_UP_TEXT);
  });

  it.each([
    ['a network error', new TypeError('Network request failed')],
    ['an API error', new ApiError({ status: 401, code: 'NOT_REGISTERED', message: 'Not registered' })],
    ['a cancelled sign-in', { code: '12501' }],
    ['another library error', { code: 'IN_PROGRESS' }],
    ['nothing', null],
    ['a string', 'DEVELOPER_ERROR'],
  ])('%s keeps the usual handling', (_name, err) => {
    expect(googleSignInErrorText(err)).toBeNull();
  });
});
