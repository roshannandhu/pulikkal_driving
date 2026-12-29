const KEY = 'pm.stale-chunk-reload';
const MIN_GAP_MS = 30_000;

type StaleChunkTarget = Pick<Window, 'addEventListener' | 'removeEventListener'> & {
  sessionStorage: Pick<Storage, 'getItem' | 'setItem'>;
  location: Pick<Location, 'reload'>;
};

/**
 * A page opened before an update asks for a file the new version no longer has (the server answers the
 * missing file with the home page). Reload once, at most once in 30 seconds, to get the new version.
 * Returns the function that removes the listener.
 */
export function reloadOnStaleChunk(target: StaleChunkTarget = window): () => void {
  const onPreloadError = (event: Event) => {
    let last = 0;
    try {
      last = Number(target.sessionStorage.getItem(KEY) ?? 0);
    } catch {
      // storage can be unavailable: reload anyway, the gap rule is then not enforced
    }
    if (Date.now() - last < MIN_GAP_MS) return; // just reloaded: let the error show instead of looping
    event.preventDefault();
    try {
      target.sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      // see above
    }
    target.location.reload();
  };
  target.addEventListener('vite:preloadError', onPreloadError);
  return () => target.removeEventListener('vite:preloadError', onPreloadError);
}
