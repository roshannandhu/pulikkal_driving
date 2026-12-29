import { describe, expect, it } from 'vitest';
import { formatEstimateLine } from './labels';

// BR-GEN-01: a date shown to staff is the IST date. 20:00 UTC is 01:30 the next day in India.
describe('formatEstimateLine', () => {
  it('names the IST day when sending runs into the next day, not the UTC day', () => {
    const line = formatEstimateLine({
      count: 40,
      minutes: 300,
      finishes_at: '2026-12-21T20:00:00.000Z',
      spills_to_next_day: true,
    });
    expect(line).toBe('Finishes on 22 Dec 2026 around 1:30 am.');
  });
});
