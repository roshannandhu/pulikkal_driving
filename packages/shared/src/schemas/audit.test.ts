import { describe, expect, it } from 'vitest';
import { epAud01QuerySchema, epAud01ResponseSchema } from './audit';

describe('audit schemas (P6-T01)', () => {
  it('validates EP-AUD-01 query and response strictly', () => {
    expect(epAud01QuerySchema.safeParse({ from: '2026-12-01', entity: 'payments' }).success).toBe(
      true,
    );
    expect(epAud01QuerySchema.safeParse({ extra: '1' }).success).toBe(false);
    expect(epAud01ResponseSchema.safeParse({ items: [], next_cursor: null }).success).toBe(true);
    expect(
      epAud01ResponseSchema.safeParse({ items: [], next_cursor: null, extra: true }).success,
    ).toBe(false);
  });
});
