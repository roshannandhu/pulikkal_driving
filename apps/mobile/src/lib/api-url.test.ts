import { describe, expect, it } from 'vitest';
import { normalizeMobileApiBaseUrl } from './api-url';

describe('normalizeMobileApiBaseUrl', () => {
  it('returns empty string for unset values', () => {
    expect(normalizeMobileApiBaseUrl(undefined)).toBe('');
    expect(normalizeMobileApiBaseUrl('')).toBe('');
    expect(normalizeMobileApiBaseUrl('   ')).toBe('');
  });

  it('strips trailing slashes and /api suffix without altering origin', () => {
    expect(normalizeMobileApiBaseUrl('https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev')).toBe(
      'https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev',
    );
    expect(normalizeMobileApiBaseUrl('https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev/api')).toBe(
      'https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev',
    );
    expect(normalizeMobileApiBaseUrl('https://pulikkal-erp.pulikkalmotors-458.workers.dev/api/')).toBe(
      'https://pulikkal-erp.pulikkalmotors-458.workers.dev',
    );
  });
});
