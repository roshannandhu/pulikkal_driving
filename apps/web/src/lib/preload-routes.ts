/**
 * D-135: every page's script is fetched in the background once the first screen is drawn, so opening a page
 * never waits for its file. The files are cached for a year (D-130), so this costs network only once after
 * each website update. Nothing is fetched when the device asks to save data.
 */
interface LazyRoute {
  lazy?: unknown;
  children?: LazyRoute[];
}

export function preloadRouteChunks(routes: readonly LazyRoute[]): number {
  let started = 0;
  for (const route of routes) {
    if (typeof route.lazy === 'function') {
      started += 1;
      // A failed fetch is harmless here: the router asks again when the page is opened.
      void Promise.resolve()
        .then(() => (route.lazy as () => Promise<unknown>)())
        .catch(() => undefined);
    }
    if (route.children) started += preloadRouteChunks(route.children);
  }
  return started;
}

export function preloadRoutesWhenIdle(routes: readonly LazyRoute[], delayMs = 1500): void {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData) return;
  window.setTimeout(() => preloadRouteChunks(routes), delayMs);
}
