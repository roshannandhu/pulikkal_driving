import { describe, expect, it } from 'vitest';
import { JPEG_QUALITY, MAX_LONG_SIDE, MAX_UPLOAD_BYTES, fitWithin, isTooLarge } from './image';

describe('picture size rule (docs/10 section 7)', () => {
  it('saves at JPEG quality 80 with a 1600 px long side', () => {
    expect(JPEG_QUALITY).toBe(80);
    expect(MAX_LONG_SIDE).toBe(1600);
  });

  it('shrinks a landscape photo to 1600 wide and keeps the ratio', () => {
    expect(fitWithin({ width: 4000, height: 3000 })).toEqual({ width: 1600, height: 1200 });
  });

  it('shrinks a portrait photo to 1600 high and keeps the ratio', () => {
    expect(fitWithin({ width: 3000, height: 4000 })).toEqual({ width: 1200, height: 1600 });
  });

  it('keeps a photo whose longer side is already 1600 or less', () => {
    expect(fitWithin({ width: 1600, height: 900 })).toEqual({ width: 1600, height: 900 });
    expect(fitWithin({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
  });

  it('keeps every side at least 1 px', () => {
    expect(fitWithin({ width: 10000, height: 1 })).toEqual({ width: 1600, height: 1 });
  });
});

describe('upload size rule (docs/10 section 7, step 3)', () => {
  it('refuses a file one byte over 5 MB and accepts exactly 5 MB', () => {
    expect(isTooLarge(MAX_UPLOAD_BYTES)).toBe(false);
    expect(isTooLarge(MAX_UPLOAD_BYTES + 1)).toBe(true);
  });
});
