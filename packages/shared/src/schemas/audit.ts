import { z } from 'zod';
import { auditEntrySchema, createListResponseSchema, isoDateSchema } from './common';

// EP-AUD-01: GET /api/audit
export const epAud01QuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    action: z.string().trim().min(1).max(80).optional(),
    entity: z.string().trim().min(1).max(80).optional(),
    actor_id: z.string().regex(/^[1-9]\d*$/).optional(),
    q: z.string().max(120).optional(),
    cursor: z.string().min(1).optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => Number(v) >= 1 && Number(v) <= 200, 'Limit must be between 1 and 200')
      .optional(),
  })
  .strict();

export const epAud01ResponseSchema = createListResponseSchema(auditEntrySchema);
