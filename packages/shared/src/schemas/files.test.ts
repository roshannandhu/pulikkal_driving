import { describe, expect, it } from 'vitest';
import { filePurposeSchema, fileUploadResponseSchema } from './files';

describe('file purposes (EP-FILE-01, D-073)', () => {
  it('accepts the payment QR purpose, the documents and the bills, and refuses any other purpose', () => {
    expect(filePurposeSchema.safeParse('payment_qr').success).toBe(true);
    expect(filePurposeSchema.safeParse('document').success).toBe(true);
    expect(filePurposeSchema.safeParse('bill').success).toBe(true);
    expect(filePurposeSchema.safeParse('avatar').success).toBe(false);
  });
});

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
