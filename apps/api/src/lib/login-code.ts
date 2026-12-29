import { generateRandomToken, sha256Hex } from './session';

// D-131, docs/02 section 6.8: the emailed sign-in code.
export const LOGIN_CODE_TTL_MS = 10 * 60 * 1000;
export const LOGIN_CODE_RESEND_MS = 30 * 1000;
export const LOGIN_CODE_WINDOW_MS = 60 * 60 * 1000;
export const LOGIN_CODE_MAX_PER_WINDOW = 5;
export const LOGIN_CODE_MAX_TRIES = 5;

/** Six digits, every value equally likely (values above the last whole multiple of 10^6 are redrawn). */
export function generateLoginCode(): string {
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

export function newLoginCodeSalt(): string {
  return generateRandomToken(16);
}

export function hashLoginCode(salt: string, code: string): Promise<string> {
  return sha256Hex(`${salt}:${code}`);
}

/** Equal-length hex strings, compared without stopping at the first difference. */
export function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
