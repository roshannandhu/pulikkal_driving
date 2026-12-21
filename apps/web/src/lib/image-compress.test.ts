import { describe, expect, it } from 'vitest';
import { compressImage } from './image-compress';

describe('compressImage (docs/12 §8)', () => {
  it('passes non-image files (PDF) through unchanged', async () => {
    const pdf = new File(['%PDF-1.4 sample'], 'licence.pdf', { type: 'application/pdf' });
    const result = await compressImage(pdf);
    expect(result).toBe(pdf);
    expect(result.type).toBe('application/pdf');
    expect(result.size).toBe(pdf.size);
  });
});
