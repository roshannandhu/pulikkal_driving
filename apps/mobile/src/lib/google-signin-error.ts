// D-117: what MOB-LOGIN shows when the Google sign-in library itself fails.
export const GOOGLE_NOT_SET_UP_TEXT =
  'Google sign-in is not set up for this build. Sign in with your Gmail and password.';

/**
 * A wrong SHA-1 setup rejects with code "10" (message "DEVELOPER_ERROR: ..."); missing Play Services
 * rejects with code "PLAY_SERVICES_NOT_AVAILABLE". Both give the text above. Anything else gives null:
 * the screen keeps its usual handling. A cancelled sign-in never reaches here (google-signin.ts).
 */
export function googleSignInErrorText(err: unknown): string | null {
  if (typeof err !== 'object' || err === null) return null;
  const { code, message } = err as { code?: unknown; message?: unknown };
  const codeText = code === undefined || code === null ? '' : String(code);
  if (
    codeText === '10' ||
    codeText === 'DEVELOPER_ERROR' ||
    codeText === 'PLAY_SERVICES_NOT_AVAILABLE' ||
    (typeof message === 'string' && message.startsWith('DEVELOPER_ERROR'))
  ) {
    return GOOGLE_NOT_SET_UP_TEXT;
  }
  return null;
}
