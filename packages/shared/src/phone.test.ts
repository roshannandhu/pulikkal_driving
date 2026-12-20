import { describe, expect, it } from 'vitest';
import { cleanIndianPhone, formatPhoneDisplay, isValidIndianPhone } from './phone';

describe('phone helpers (BR-STU-03)', () => {
  it('T-STU-03 cleans prefixes and validates 10-digit Indian mobile numbers', () => {
    expect(cleanIndianPhone('+91 98470 11201')).toBe('9847011201');
    expect(cleanIndianPhone('09847011201')).toBe('9847011201');
    expect(cleanIndianPhone('9847011201')).toBe('9847011201');

    expect(isValidIndianPhone('+91 98470 11201')).toBe(true);
    expect(isValidIndianPhone('09847011201')).toBe(true);
    expect(isValidIndianPhone('9847011201')).toBe(true);

    expect(isValidIndianPhone('5847011201')).toBe(false);
    expect(isValidIndianPhone('984701120')).toBe(false);
    expect(isValidIndianPhone('98470112011')).toBe(false);
    expect(isValidIndianPhone('')).toBe(false);
  });

  it('formats valid numbers with +91 grouping', () => {
    expect(formatPhoneDisplay('9847055000')).toBe('+91 98470 55000');
    expect(formatPhoneDisplay('+91 98470-55000')).toBe('+91 98470 55000');
    expect(formatPhoneDisplay('09847055000')).toBe('+91 98470 55000');
    expect(formatPhoneDisplay('')).toBe('—');
    expect(formatPhoneDisplay('12345')).toBe('12345');
  });
});
