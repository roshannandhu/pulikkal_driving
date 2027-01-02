import { z } from 'zod';
import {
  isoDateSchema,
  positiveIntIdSchema,
  refSchema,
} from './common';
import { classProgressSchema, messageResultSchema } from './students';

export const classEntryKindSchema = z.enum(['class', 'reduce', 'correction', 'opening']);
export const classActionSchema = z.enum(['complete', 'reduce', 'correct']);
/** D-147: road classes and ground classes (the H and 8 tracks). */
export const classTypeSchema = z.enum(['road', 'ground']);

export const classEntrySchema = z
  .object({
    id: positiveIntIdSchema,
    kind: classEntryKindSchema,
    class_type: classTypeSchema,
    delta: z.number().int(),
    class_date: isoDateSchema,
    instructor: refSchema.nullable(),
    note: z.string().nullable(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    count_after: z.number().int().min(0),
  })
  .strict();

export const epCls01ResponseSchema = z
  .object({
    progress: classProgressSchema,
    items: z.array(classEntrySchema),
  })
  .strict();

export const epCls02RequestSchema = z
  .object({
    action: classActionSchema,
    // D-147: left out, the class is a road class.
    class_type: classTypeSchema.optional(),
    delta: z.number().int().refine((v) => v !== 0, 'Delta must be non-zero').optional(),
    note: z.string().max(500).optional(),
    class_date: isoDateSchema.optional(),
    instructor_staff_id: positiveIntIdSchema.optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const epCls02ResponseSchema = z
  .object({
    entry: classEntrySchema,
    progress: classProgressSchema,
    completed_course: z.boolean(),
  })
  .strict();

// EP-CLS-03: POST /api/students/:id/extra-classes (BR-CLS-11, D-073). The fee per class is
// optional: when it is missing the server uses the licence class's extra class fee.
export const epCls03RequestSchema = z
  .object({
    count: z.number().int().min(1).max(20),
    // D-147: left out, the extra classes are road classes.
    class_type: classTypeSchema.optional(),
    fee_per_class_paise: z.number().int().min(0).max(100_000_000).optional(),
  })
  .strict();

export const epCls03ResponseSchema = z
  .object({
    progress: classProgressSchema,
    added_fee_paise: z.number().int().min(0),
    balance_paise: z.number().int().min(0),
    // D-087: staff and the Super Admin only; an instructor's answer has no total (D-073).
    total_fee_paise: z.number().int().min(0).optional(),
    message: messageResultSchema,
  })
  .strict();
