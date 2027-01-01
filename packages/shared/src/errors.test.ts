import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ERRORS, errorMessage, errorStatus } from './errors';

function parseErrorCodesFromDocs(): Map<string, number> {
  const docPath = resolve(import.meta.dirname, '../../../docs/05-api-reference.md');
  const content = readFileSync(docPath, 'utf8');
  const sectionMatch = content.match(/## 2\. Error codes([\s\S]*?)## 3\. Shared data shapes/);
  if (!sectionMatch) {
    throw new Error('Could not locate section 2 in docs/05-api-reference.md');
  }

  const map = new Map<string, number>();
  for (const line of sectionMatch[1].split(/\r?\n/)) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 4) continue;
    const status = Number(cells[1]);
    if (!Number.isInteger(status) || status < 400) continue;
    const codes = [...cells[2].matchAll(/`([A-Z0-9_]+)`/g)].map((m) => m[1]);
    for (const code of codes) {
      map.set(code, status);
    }
  }
  return map;
}

describe('errors.ts contract with docs/05 §2', () => {
  it('contains every error code from docs/05 §2 with matching status and non-empty message', () => {
    const docCodes = parseErrorCodesFromDocs();
    expect(docCodes.size).toBe(60);

    for (const [code, status] of docCodes.entries()) {
      expect(ERRORS).toHaveProperty(code);
      expect(errorStatus(code as keyof typeof ERRORS)).toBe(status);
      expect(errorMessage(code as keyof typeof ERRORS).trim().length).toBeGreaterThan(0);
    }

    const codeKeys = Object.keys(ERRORS);
    expect(codeKeys.length).toBe(docCodes.size);
    for (const key of codeKeys) {
      expect(docCodes.has(key)).toBe(true);
    }
  });

  it('answers GENDER_REQUIRED with 422 (BR-GRP-05, D-129)', () => {
    expect(errorStatus('GENDER_REQUIRED')).toBe(422);
    expect(errorMessage('GENDER_REQUIRED')).toContain('gender');
  });

  it('matches required wording for SERVICE_LIMIT', () => {
    expect(ERRORS.SERVICE_LIMIT.message).toBe(
      "The system has reached today's free usage limit. Contact the owner.",
    );
  });

  it('has no code that refuses a person for the login page they used (D-145)', () => {
    expect(ERRORS).not.toHaveProperty('WRONG_LOGIN_PAGE');
    expect(ERRORS).not.toHaveProperty('WRONG_BRANCH');
  });
});
