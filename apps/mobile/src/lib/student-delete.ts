// EP-STU-22 failure handling (D-120, docs/10 MOB-STUDENT-PROFILE).
export const DELETE_FAILED_TEXT = 'Could not delete. Try again later.';

/**
 * EP-STU-22 answered NOT_FOUND. A server before stage B15 has no such route and answers NOT_FOUND too,
 * with nothing deleted, so the student is read again (EP-STU-03): the profile is left only when the
 * student is gone as well. Any other failure of that read leaves the profile open.
 */
export async function studentIsGone(readStudent: () => Promise<unknown>): Promise<boolean> {
  try {
    await readStudent();
    return false;
  } catch (err) {
    return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'NOT_FOUND';
  }
}
