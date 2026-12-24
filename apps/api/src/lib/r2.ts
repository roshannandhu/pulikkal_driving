export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MiB (docs/05 §17, docs/12 §8)

export type AllowedFileMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

const MIME_EXTENSIONS: Record<AllowedFileMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Sniffs JPEG, PNG, WebP or PDF from the file's magic bytes only (docs/12 §8 S11).
 */
export function detectMimeFromBytes(bytes: Uint8Array): AllowedFileMime | null {
  if (bytes.byteLength < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" + 4 bytes + "WEBP"
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // PDF: "%PDF-"
  if (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

export function extensionForMime(mime: AllowedFileMime): string {
  return MIME_EXTENSIONS[mime];
}

export function isValidBranchFileKey(key: string): boolean {
  if (!key || key.includes('..') || key.startsWith('/')) return false;
  return /^(bill|payment_qr)\/\d{4}\/\d{2}\/[A-Za-z0-9._-]+$/.test(key);
}

export async function putBranchFile(
  bucket: R2Bucket,
  key: string,
  bytes: Uint8Array,
  mime: AllowedFileMime,
): Promise<void> {
  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType: mime,
    },
  });
}

export async function getBranchFileResponse(
  bucket: R2Bucket,
  key: string,
): Promise<Response | null> {
  const object = await bucket.get(key);
  if (!object) return null;

  const contentType = object.httpMetadata?.contentType || 'application/octet-stream';
  const fileName = key.split('/').pop() ?? 'file';
  const headers = new Headers();
  headers.set('Content-Type', contentType);
  headers.set('Cache-Control', 'private, max-age=300');
  headers.set('Content-Disposition', `inline; filename="${fileName}"`);
  headers.set('X-Content-Type-Options', 'nosniff');

  return new Response(object.body, { status: 200, headers });
}
