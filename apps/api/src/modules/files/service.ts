import { todayIST } from '@pulikkal/shared/dates';
import { filePurposeSchema, fileUploadResponseSchema } from '@pulikkal/shared/schemas/files';
import { AppError } from '../../lib/errors';
import { uid } from '../../lib/ids';
import {
  detectMimeFromBytes,
  extensionForMime,
  getBranchFileResponse,
  isValidBranchFileKey,
  MAX_FILE_BYTES,
  putBranchFile,
} from '../../lib/r2';
import { now } from '../../lib/time';

export async function uploadBranchFile(bucket: R2Bucket, formData: FormData) {
  const rawPurpose = formData.get('purpose');
  const purposeParsed = filePurposeSchema.safeParse(typeof rawPurpose === 'string' ? rawPurpose : '');
  if (!purposeParsed.success) {
    throw new AppError('VALIDATION', {
      fields: { purpose: 'Expected bill or payment_qr.' },
    });
  }

  const rawFile = formData.get('file');
  if (!rawFile || typeof rawFile === 'string') {
    throw new AppError('VALIDATION', {
      fields: { file: 'Please attach a file.' },
    });
  }

  const blob = rawFile as Blob;
  if (blob.size > MAX_FILE_BYTES) {
    throw new AppError('FILE_TOO_LARGE');
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new AppError('VALIDATION', {
      fields: { file: 'Attached file is empty.' },
    });
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new AppError('FILE_TOO_LARGE');
  }

  const mime = detectMimeFromBytes(bytes);
  if (!mime) {
    throw new AppError('FILE_TYPE');
  }
  if (purposeParsed.data === 'payment_qr' && mime === 'application/pdf') {
    throw new AppError('FILE_TYPE', {
      message: 'Use a picture (JPG, PNG, WebP) for the payment QR.',
    });
  }

  const day = todayIST(now());
  const yyyy = day.slice(0, 4);
  const mm = day.slice(5, 7);
  const ext = extensionForMime(mime);
  const key = `${purposeParsed.data}/${yyyy}/${mm}/${uid()}.${ext}`;

  await putBranchFile(bucket, key, bytes, mime);

  return fileUploadResponseSchema.parse({
    key,
    mime,
    size_bytes: bytes.byteLength,
  });
}

export async function downloadBranchFile(bucket: R2Bucket, rawKey: string): Promise<Response> {
  let key = rawKey;
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    throw new AppError('NOT_FOUND', { entity: 'file' });
  }

  if (!isValidBranchFileKey(key)) {
    throw new AppError('NOT_FOUND', { entity: 'file' });
  }

  const res = await getBranchFileResponse(bucket, key);
  if (!res) {
    throw new AppError('NOT_FOUND', { entity: 'file' });
  }
  return res;
}
