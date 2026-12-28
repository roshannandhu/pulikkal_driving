// What to tell the person when a failure is not a server answer (docs/10 section 9).
export const OFFLINE_TEXT = 'No internet connection';
export const SOMETHING_WRONG_TEXT = 'Something went wrong. Try again.';

/** The request never got an answer: React Native's fetch throws a TypeError for that. */
export function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof TypeError)) return false;
  return /network request (failed|timed out)|failed to fetch|network error|load failed/i.test(err.message);
}

/** For any error that is not an `ApiError`: "No internet connection" only when there was no answer at all. */
export function nonApiErrorText(err: unknown): string {
  return isNetworkFailure(err) ? OFFLINE_TEXT : SOMETHING_WRONG_TEXT;
}
