/**
 * The start-up cover of the WebView shell (D-130, APK 0.2.1). Pure, so Vitest runs every rule in Node.
 *
 * The cover goes away when the website says its first screen is drawn (`web_ready`), with `onLoadEnd` as the
 * fallback. If neither comes within START_WATCHDOG_MS the cover turns into the error cover with "Try again"; if
 * the page does finish later the cover goes away by itself. A real load error stays until "Try again".
 */
export const START_WATCHDOG_MS = 25_000;
export const SLOW_START_TEXT = 'This is taking too long. Check your connection and try again.';

export type LoadPhase = 'booting' | 'loading' | 'ready' | 'error';
export type ErrorKind = 'timeout' | 'failed' | null;
export interface CoverState {
  phase: LoadPhase;
  error: ErrorKind;
}
export type CoverEvent = 'web_ready' | 'load_end' | 'load_failed' | 'timeout' | 'retry' | 'token_read';

export function nextCover(state: CoverState, event: CoverEvent): CoverState {
  switch (event) {
    case 'token_read':
      return state.phase === 'booting' ? { phase: 'loading', error: null } : state;
    case 'retry':
      return { phase: 'loading', error: null };
    case 'web_ready':
      return { phase: 'ready', error: null };
    case 'load_end':
      // onLoadEnd also fires after a failed load: only a slow start is forgiven by it.
      return state.phase === 'error' && state.error === 'failed' ? state : { phase: 'ready', error: null };
    case 'load_failed':
      return { phase: 'error', error: 'failed' };
    case 'timeout':
      return state.phase === 'loading' ? { phase: 'error', error: 'timeout' } : state;
  }
}
