import { describe, expect, it } from 'vitest';
import { studentIsGone } from './student-delete';

describe('studentIsGone (D-120, a delete that answered NOT_FOUND)', () => {
  it('is false when the student can still be read: an old server without EP-STU-22 deleted nothing', async () => {
    expect(await studentIsGone(async () => ({ id: 7 }))).toBe(false);
  });

  it('is true only when reading the student answers NOT_FOUND as well', async () => {
    expect(await studentIsGone(() => Promise.reject({ code: 'NOT_FOUND', status: 404 }))).toBe(true);
  });

  it('is false for any other failure of the read (offline, server error)', async () => {
    expect(await studentIsGone(() => Promise.reject(new TypeError('Network request failed')))).toBe(false);
    expect(await studentIsGone(() => Promise.reject({ code: 'INTERNAL', status: 500 }))).toBe(false);
    expect(await studentIsGone(() => Promise.reject(undefined))).toBe(false);
  });
});
