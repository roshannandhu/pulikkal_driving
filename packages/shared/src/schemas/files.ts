import { z } from 'zod';

export const filePurposeSchema = z.enum(['document', 'bill', 'payment_qr']);

export const fileUploadResponseSchema = z
  .object({
    key: z.string().min(1),
    mime: z.string().min(1),
    size_bytes: z.number().int().min(0),
  })
  .strict();
