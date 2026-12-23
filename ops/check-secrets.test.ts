import { describe, expect, it } from 'vitest';
import { findSecretViolations } from './check-secrets.mjs';

describe('pre-commit secret check (P0-T03, docs/12 §9)', () => {
  it('refuses a 32-byte base64 GATEWAY_SECRET string', () => {
    const fakeBase64Secret = ['K7gNU3sdo+OL0wNhqoVWhr', '3g6s1xYv72ol/pe/Unols='].join('');
    const findings = findSecretViolations(
      `GATEWAY_SECRET=${fakeBase64Secret}\n`,
      'apps/api/src/index.ts',
    );
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.some((f) => f.kind === 'gateway_secret_base64')).toBe(true);
  });

  it('refuses a standalone 32-byte base64 token anywhere in code', () => {
    const fakeToken = ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdef0123456789+='].join('');
    const findings = findSecretViolations(
      `const secret = "${fakeToken}";\n`,
      'apps/api/src/lib/test.ts',
    );
    expect(findings.some((f) => f.kind === 'gateway_secret_base64')).toBe(true);
  });

  it('allows normal code and documented local-dev-secret in docs/', () => {
    expect(
      findSecretViolations('export const ok = true;\n', 'apps/api/src/index.ts'),
    ).toEqual([]);
    expect(
      findSecretViolations('GATEWAY_SECRET=local-dev-secret\n', 'docs/15-setup-deploy-operations.md'),
    ).toEqual([]);
  });
});
