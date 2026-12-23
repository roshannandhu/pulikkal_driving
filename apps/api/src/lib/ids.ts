/**
 * Generates a unique identifier using Web Crypto UUID v4.
 */
export function uid(): string {
  return crypto.randomUUID();
}
