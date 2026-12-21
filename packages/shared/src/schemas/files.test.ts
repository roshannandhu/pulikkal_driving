import { describe, expect, it } from 'vitest';
import { fileUploadResponseSchema } from './files';

describe('file schemas (P2-T01)', () => {
  it('accepts valid upload response and rejects unknown keys or negative bytes', () => {
    expect(
      fileUploadResponseSchema.safeParse({
        key: 'document/2026/12/a.jpg',
        mime: 'image/jpeg',
        size_bytes: 2048,
      }).success,
    ).toBe(true);
    expect(
      fileUploadResponseSchema.safeParse({
        key: 'document/2026/12/a.jpg',
        mime: 'image/jpeg',
        size_bytes: -1,
      }).success,
    ).toBe(false);
    expect(
      fileUploadResponseSchema.safeParse({
        key: 'document/2026/12/a.jpg',
        mime: 'image/jpeg',
        size_bytes: 100,
        extra: true,
      }).success,
    ).toBe(false);
  });
});
