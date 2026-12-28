// Password hashing and verification using Web Crypto PBKDF2-SHA-256 (docs/02 §6.7, D-115).

export const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

// Valid format dummy hash used when a login is unknown or has no password set,
// so verification work matches a wrong password. Constructed from zero bytes to avoid literal base64 strings.
export const DUMMY_PASSWORD_HASH = `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64(new Uint8Array(SALT_BYTES))}$${toBase64(new Uint8Array(HASH_BYTES))}`;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(encoded: string): Uint8Array | null {
  if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
    return null;
  }
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function derivePbkdf2Bits(
  password: string,
  salt: Uint8Array,
  iterations: number,
  byteLength: number,
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltCopy,
      iterations,
    },
    keyMaterial,
    byteLength * 8,
  );
  return new Uint8Array(derived);
}

/**
 * Hashes a password with PBKDF2-SHA-256 (100,000 iterations, 16-byte random salt, 32-byte key).
 * Output format: `pbkdf2$100000$<salt_b64>$<hash_b64>`.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const hash = await derivePbkdf2Bits(password, salt, PBKDF2_ITERATIONS, HASH_BYTES);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`;
}

/**
 * Verifies a password against a stored `pbkdf2$<iterations>$<salt_b64>$<hash_b64>` string
 * in constant time. Unparseable stored strings return false and never throw.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof stored !== 'string') {
    return false;
  }
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') {
    return false;
  }
  if (!/^\d+$/.test(parts[1])) {
    return false;
  }
  const iterations = Number(parts[1]);
  // Cloudflare Workers Web Crypto enforces an upper bound of 100,000 iterations.
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) {
    return false;
  }
  const salt = fromBase64(parts[2]);
  const expectedHash = fromBase64(parts[3]);
  if (!salt || salt.length === 0 || !expectedHash || expectedHash.length === 0) {
    return false;
  }

  try {
    const actualHash = await derivePbkdf2Bits(password, salt, iterations, expectedHash.length);
    return constantTimeEqual(actualHash, expectedHash);
  } catch {
    return false;
  }
}
