import { describe, expect, it } from 'vitest';
import {
  classifyNavigationRequest,
  DEFAULT_LOCAL_MOCK_ORIGIN,
  DEFAULT_STAGING_ORIGIN,
  isAllowedBridgeOrigin,
  isApiSubresourceUrl,
  originOf,
  resolveAppOrigin,
} from './web-origin';

const STAGING = 'https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev';
const PROD = 'https://pulikkal-erp.pulikkalmotors-458.workers.dev';

describe('web-origin (D-127)', () => {
  it('extracts http(s) origin, enforces https when allowHttp is false, and rejects non-http schemes', () => {
    expect(originOf(`${STAGING}/b/pulikkal/students?x=1`)).toBe(STAGING);
    expect(originOf('http://10.0.2.2:5173/app/login', true)).toBe('http://10.0.2.2:5173');
    expect(originOf('http://10.0.2.2:5173/app/login', false)).toBeNull();
    expect(originOf('javascript:alert(1)')).toBeNull();
    expect(originOf('file:///etc/passwd')).toBeNull();
    expect(originOf('tel:+919876543210')).toBeNull();
    expect(originOf('')).toBeNull();
    expect(originOf(undefined)).toBeNull();
  });

  it('resolves app origin with HTTPS-only release enforcement and dev/mock HTTP support', () => {
    expect(
      resolveAppOrigin({ webUrl: 'http://192.168.1.5:5173/app', apiBaseUrl: `${PROD}/api`, allowHttp: true }),
    ).toBe('http://192.168.1.5:5173');
    // Release build refuses cleartext http:// webUrl and falls back to HTTPS apiBaseUrl
    expect(
      resolveAppOrigin({ webUrl: 'http://192.168.1.5:5173/app', apiBaseUrl: `${PROD}/api`, allowHttp: false }),
    ).toBe(PROD);
    // Release build refuses cleartext http:// apiBaseUrl too and falls back to staging HTTPS
    expect(
      resolveAppOrigin({ apiBaseUrl: 'http://evil.example/api', allowHttp: false }),
    ).toBe(DEFAULT_STAGING_ORIGIN);
    expect(resolveAppOrigin({ apiBaseUrl: `${STAGING}/api` })).toBe(STAGING);
    expect(resolveAppOrigin({ apiBaseUrl: `${PROD}/api/` })).toBe(PROD);
    expect(resolveAppOrigin({ apiMode: 'mock' })).toBe(DEFAULT_LOCAL_MOCK_ORIGIN);
    expect(resolveAppOrigin({})).toBe(DEFAULT_STAGING_ORIGIN);
  });

  it('strictly verifies bridge sender origin and detects /api/ subresources', () => {
    expect(isAllowedBridgeOrigin(`${STAGING}/app/login`, STAGING)).toBe(true);
    expect(isAllowedBridgeOrigin(`${STAGING}/b/pulikkal/payments`, STAGING)).toBe(true);
    expect(isAllowedBridgeOrigin(`${PROD}/b/pulikkal`, STAGING)).toBe(false);
    expect(isAllowedBridgeOrigin('https://evil.example/app/login', STAGING)).toBe(false);
    expect(isAllowedBridgeOrigin('https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev.evil.com/', STAGING)).toBe(
      false,
    );
    expect(isAllowedBridgeOrigin('about:blank', STAGING)).toBe(false);
    expect(isAllowedBridgeOrigin(null, STAGING)).toBe(false);

    expect(isApiSubresourceUrl(`${STAGING}/api/students`, STAGING)).toBe(true);
    expect(isApiSubresourceUrl(`${STAGING}/b/pulikkal/api-notes`, STAGING)).toBe(false);
    expect(isApiSubresourceUrl(`${PROD}/api/students`, STAGING)).toBe(false);
  });

  it('allows same-origin and about:blank, opens safe external links externally, and blocks dangerous schemes', () => {
    expect(classifyNavigationRequest(`${STAGING}/b/pulikkal/students`, STAGING)).toBe('allow');
    expect(classifyNavigationRequest('about:blank', STAGING)).toBe('allow');

    expect(classifyNavigationRequest('https://wa.me/919876543210?text=hi', STAGING)).toBe('external');
    expect(classifyNavigationRequest('https://chat.whatsapp.com/ABC123', STAGING)).toBe('external');
    expect(classifyNavigationRequest('tel:+919876543210', STAGING)).toBe('external');
    expect(classifyNavigationRequest('mailto:pulikkalmotors@gmail.com', STAGING)).toBe('external');
    expect(classifyNavigationRequest('https://other.example/page', STAGING)).toBe('external');

    expect(classifyNavigationRequest('javascript:alert(1)', STAGING)).toBe('block');
    expect(classifyNavigationRequest('file:///sdcard/Download/a.pdf', STAGING)).toBe('block');
    expect(classifyNavigationRequest('intent://scan/#Intent;end', STAGING)).toBe('block');
    expect(classifyNavigationRequest('data:text/html,<h1>hi</h1>', STAGING)).toBe('block');
    expect(classifyNavigationRequest('blob:https://pulikkal/123', STAGING)).toBe('block');
    expect(classifyNavigationRequest('', STAGING)).toBe('block');
  });
});
