import { describe, expect, it } from 'vitest';
import { isNetworkFailure, nonApiErrorText, OFFLINE_TEXT, SOMETHING_WRONG_TEXT } from './error-text';

describe('nonApiErrorText (docs/10 section 9)', () => {
  it('says "No internet connection" only when the request got no answer', () => {
    expect(nonApiErrorText(new TypeError('Network request failed'))).toBe(OFFLINE_TEXT);
    expect(nonApiErrorText(new TypeError('Network request timed out'))).toBe(OFFLINE_TEXT);
    expect(nonApiErrorText(new TypeError('Failed to fetch'))).toBe(OFFLINE_TEXT);
  });

  it('says "Something went wrong. Try again." for an unreadable answer or an error of the phone', () => {
    expect(nonApiErrorText(new SyntaxError('JSON Parse error: Unexpected character: <'))).toBe(SOMETHING_WRONG_TEXT);
    expect(nonApiErrorText(new Error('The schema did not match'))).toBe(SOMETHING_WRONG_TEXT);
    expect(nonApiErrorText(new TypeError("undefined is not a function"))).toBe(SOMETHING_WRONG_TEXT);
    expect(nonApiErrorText(new Error('Could not get a push token'))).toBe(SOMETHING_WRONG_TEXT);
    expect(nonApiErrorText('nope')).toBe(SOMETHING_WRONG_TEXT);
    expect(nonApiErrorText(null)).toBe(SOMETHING_WRONG_TEXT);
    expect(isNetworkFailure(new Error('Network request failed'))).toBe(false);
  });
});
