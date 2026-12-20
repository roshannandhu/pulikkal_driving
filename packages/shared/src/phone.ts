/**
 * Indian phone number helpers (BR-STU-03).
 * Ported from driving-school-demo/app.js lines 42 to 57.
 */

const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;

/**
 * Strip non-digits and remove leading country code "91" (12 digits) or trunk "0" (11 digits).
 */
export function cleanIndianPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

/**
 * True when the cleaned phone number is a valid 10-digit Indian mobile number (starts with 6-9).
 */
export function isValidIndianPhone(raw: string): boolean {
  return INDIAN_MOBILE_RE.test(cleanIndianPhone(raw));
}

/**
 * Format a phone number for display as "+91 98470 55000".
 */
export function formatPhoneDisplay(num: string): string {
  const clean = cleanIndianPhone(num);
  if (clean.length === 10) return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  return num || '—';
}
