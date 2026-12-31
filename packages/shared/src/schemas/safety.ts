import { z } from 'zod';
import {
  createListResponseSchema,
  estimateSchema,
  isoDateSchema,
  positiveIntIdSchema,
  queuedSchema,
  refSchema,
  studentRefSchema,
} from './common';

const timeHHMMSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected time in HH:MM');

export const reminderSchema = z
  .object({
    days_before: z.number().int().min(0).max(7),
    time: timeHHMMSchema,
  })
  .strict();

export const safetyClassStatusSchema = z.enum(['scheduled', 'cancelled', 'done']);

export const safetyClassCountsSchema = z
  .object({
    invited: z.number().int().min(0),
    present: z.number().int().min(0),
    absent: z.number().int().min(0),
  })
  .strict();

export const safetyClassSchema = z
  .object({
    id: positiveIntIdSchema,
    name: z.string().min(1),
    class_date: isoDateSchema,
    start_time: timeHHMMSchema,
    place: z.string().nullable(),
    note: z.string().nullable(),
    reminders: z.array(reminderSchema),
    status: safetyClassStatusSchema,
    copied_from_id: positiveIntIdSchema.nullable(),
    counts: safetyClassCountsSchema,
    // D-143, BR-SAF-10: the WhatsApp groups the class tells.
    groups: z.array(refSchema),
  })
  .strict();

export const attendanceStatusSchema = z.enum(['invited', 'present', 'absent']);

export const attendanceSchema = z
  .object({
    student: studentRefSchema,
    status: attendanceStatusSchema,
    marked_at: z.string().nullable(),
    marked_by_name: z.string().nullable(),
  })
  .strict();

export const safetyLeftOutSchema = z
  .object({
    student: studentRefSchema,
    reason: z.enum(['attended', 'archived']),
  })
  .strict();

// EP-SAF-01: GET /api/safety-classes
export const epSaf01QuerySchema = z
  .object({
    status: safetyClassStatusSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => {
        const n = Number(v);
        return n >= 1 && n <= 200;
      }, 'Limit must be between 1 and 200')
      .optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict();

export const epSaf01ResponseSchema = createListResponseSchema(safetyClassSchema);

// EP-SAF-02: POST /api/safety-classes
export const epSaf02RequestSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    class_date: isoDateSchema,
    start_time: timeHHMMSchema,
    place: z.string().trim().max(200).optional(),
    note: z.string().trim().max(500).optional(),
    reminders: z.array(reminderSchema).max(4).optional(),
    group_ids: z.array(positiveIntIdSchema).min(1).max(200).optional(),
    student_ids: z.array(positiveIntIdSchema).min(1).max(200).optional(),
    include_attended: z.boolean().optional(),
  })
  .strict();

export const epSaf02ResponseSchema = z
  .object({
    safety_class: safetyClassSchema,
    invited: z.number().int().min(0),
    left_out: z.array(safetyLeftOutSchema),
    estimate: estimateSchema,
  })
  .strict();

// EP-SAF-03: GET /api/safety-classes/:id
export const remindersSentItemSchema = z
  .object({
    index: z.number().int().min(0),
    queued: z.number().int().min(0),
    sent: z.number().int().min(0),
    failed: z.number().int().min(0),
    expired: z.number().int().min(0),
  })
  .strict();

export const epSaf03ResponseSchema = z
  .object({
    safety_class: safetyClassSchema,
    attendance: z.array(attendanceSchema),
    reminders_sent: z.array(remindersSentItemSchema),
  })
  .strict();

// EP-SAF-04: PATCH /api/safety-classes/:id
export const epSaf04RequestSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    class_date: isoDateSchema.optional(),
    start_time: timeHHMMSchema.optional(),
    place: z.string().trim().max(200).optional(),
    note: z.string().trim().max(500).optional(),
    reminders: z.array(reminderSchema).max(4).optional(),
    notify: z.boolean().optional(),
  })
  .strict();

export const epSaf04ResponseSchema = z
  .object({
    safety_class: safetyClassSchema,
    notified: queuedSchema.nullable(),
  })
  .strict();

// EP-SAF-05: POST /api/safety-classes/:id/cancel
export const epSaf05RequestSchema = z
  .object({
    notify: z.boolean(),
  })
  .strict();

export const epSaf05ResponseSchema = epSaf04ResponseSchema;

// EP-SAF-06: POST /api/safety-classes/:id/invitees
export const epSaf06RequestSchema = z
  .object({
    group_ids: z.array(positiveIntIdSchema).min(1).max(200).optional(),
    student_ids: z.array(positiveIntIdSchema).min(1).max(200).optional(),
    include_attended: z.boolean().optional(),
  })
  .strict();

export const epSaf06ResponseSchema = z
  .object({
    invited: z.number().int().min(0),
    left_out: z.array(safetyLeftOutSchema),
  })
  .strict();

// EP-SAF-08: PUT /api/safety-classes/:id/attendance
export const attendanceMarkSchema = z
  .object({
    student_id: positiveIntIdSchema,
    status: attendanceStatusSchema,
  })
  .strict();

export const epSaf08RequestSchema = z
  .object({
    marks: z.array(attendanceMarkSchema).min(1).max(200),
  })
  .strict();

export const epSaf08ResponseSchema = z
  .object({
    safety_class: safetyClassSchema,
    attendance: z.array(attendanceSchema),
  })
  .strict();

// EP-SAF-09: POST /api/safety-classes/:id/copy
export const epSaf09RequestSchema = z
  .object({
    class_date: isoDateSchema,
    start_time: timeHHMMSchema,
  })
  .strict();

export const epSaf09ResponseSchema = z
  .object({
    safety_class: safetyClassSchema,
    invited: z.number().int().min(0),
  })
  .strict();

// EP-SAF-10: GET /api/safety-classes/candidates
export const safetyCandidateSchema = studentRefSchema
  .extend({
    group: refSchema.nullable(),
    attended_on: isoDateSchema.nullable(),
  })
  .strict();

export const epSaf10QuerySchema = z
  .object({
    group_ids: z.string().regex(/^[1-9]\d*(,[1-9]\d*)*$/).optional(),
    q: z.string().max(120).optional(),
  })
  .strict();

export const epSaf10ResponseSchema = z
  .object({
    items: z.array(safetyCandidateSchema),
  })
  .strict();
