/**
 * Normalizes `EXPO_PUBLIC_API_BASE_URL` so values configured as either `https://host`
 * or `https://host/api` (per docs/10 §2 & docs/15 §8) join cleanly with `@pulikkal/shared`
 * client paths that already start with `/api/...`.
 */
export function normalizeMobileApiBaseUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  let trimmed = raw.trim();
  while (trimmed.endsWith('/')) {
    trimmed = trimmed.slice(0, -1);
  }
  if (trimmed.endsWith('/api')) {
    trimmed = trimmed.slice(0, -4);
  }
  return trimmed;
}
