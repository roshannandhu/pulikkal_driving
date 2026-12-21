import {
  errorMessage,
  errorStatus,
  filePurposeSchema,
  fileUploadResponseSchema,
  todayIST,
} from '@pulikkal/shared';
import { MockHttpError, isBlobLike, isFormDataLike, type RouteEntry } from './types';

function makeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

function extensionForFile(name: string, mime: string): string {
  const dot = name.lastIndexOf('.');
  if (dot >= 0 && dot < name.length - 1) {
    return name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  }
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export const fileRoutes: RouteEntry[] = [
  {
    ep: 'EP-FILE-01',
    method: 'POST',
    path: '/api/files',
    branchScoped: true,
    response: fileUploadResponseSchema,
    run({ body, branch, now }) {
      if (!isFormDataLike(body)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { file: 'Expected multipart form data.' },
        });
      }

      const file = body.get('file');
      const purposeRaw = String(body.get('purpose') ?? '');
      const purposeParsed = filePurposeSchema.safeParse(purposeRaw);
      if (!purposeParsed.success) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { purpose: 'Expected document, bill or payment_qr.' },
        });
      }

      if (!isBlobLike(file)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { file: 'Please attach a file.' },
        });
      }

      if (
        purposeParsed.data === 'payment_qr' &&
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      ) {
        throw new MockHttpError({
          status: errorStatus('FILE_TYPE'),
          code: 'FILE_TYPE',
          message: 'Use a picture (JPG, PNG, WebP).',
        });
      }

      const day = todayIST(now);
      const yyyy = day.slice(0, 4);
      const mm = day.slice(5, 7);
      const fileName = 'name' in file && typeof (file as File).name === 'string' ? (file as File).name : 'upload.bin';
      const ext = extensionForFile(fileName, file.type);
      const key = `${purposeParsed.data}/${yyyy}/${mm}/${makeUuid()}.${ext}`;

      branch!.files.set(key, file);
      return {
        key,
        mime: file.type || 'application/octet-stream',
        size_bytes: file.size,
      };
    },
  },
  {
    ep: 'EP-FILE-02',
    method: 'GET',
    path: '/api/files/*key',
    branchScoped: true,
    run({ params, branch }) {
      const key = params.key;
      const blob = branch!.files.get(key);
      if (!blob) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      return blob;
    },
  },
];
