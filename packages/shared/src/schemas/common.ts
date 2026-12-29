import { z } from 'zod';
import { isValidCalendarDate } from '../dates';
import { ERRORS, type ErrorCode } from '../errors';

export const roleSchema = z.enum(['super_admin', 'staff', 'instructor', 'vehicle_incharge']); // vehicle_incharge: D-109
export const methodSchema = z.enum(['cash', 'upi', 'bank', 'other']);
export const clientKindSchema = z.enum(['web', 'desktop', 'android']);

/**
 * Accepts standard email addresses and single-label local test addresses (e.g. owner@test in docs/13 §2).
 */
export const emailSchema = z
  .string()
  .trim()
  .min(3)
  .max(200)
  .regex(/^[^\s@]+@[^\s@]+$/, 'Enter a valid email address');

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected date in YYYY-MM-DD format')
  .refine(isValidCalendarDate, 'Invalid calendar date');

export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected month in YYYY-MM format');

export const positiveIntIdSchema = z.number().int().positive();

export const refSchema = z
  .object({
    id: positiveIntIdSchema,
    name: z.string(),
  })
  .strict();

export const studentRefSchema = z
  .object({
    id: positiveIntIdSchema,
    code: z.string(),
    name: z.string(),
    whatsapp: z.string(),
  })
  .strict();

export const branchRefSchema = z
  .object({
    id: positiveIntIdSchema,
    slug: z.string(),
    name: z.string(),
    code_prefix: z.string(),
  })
  .strict();

export const userSchema = z
  .object({
    id: positiveIntIdSchema,
    email: emailSchema,
    name: z.string(),
    role: roleSchema,
    branch_slug: z.string().nullable(),
    staff_id: positiveIntIdSchema.nullable(),
    picture_url: z.string().nullable(),
    active: z.boolean(),
    last_login_at: z.string().nullable(),
    // D-121: only the Super Admin's user list fills these two. The password itself is never sent.
    // `starting`: set by the admin, and the person has not yet chosen their own.
    password_state: z.enum(['none', 'starting', 'set']).optional(),
    locked: z.boolean().optional(),
  })
  .strict();

export const confirmItemSchema = z
  .object({
    code: z.string(),
    message: z.string(),
    data: z.record(z.unknown()).optional(),
  })
  .strict();

const errorCodeKeys = Object.keys(ERRORS) as [ErrorCode, ...ErrorCode[]];

export const errorCodeSchema = z.enum(errorCodeKeys);

export const apiErrorBodySchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        fields: z.record(z.string()).optional(),
        confirm: z.array(confirmItemSchema).optional(),
        entity: z.string().optional(),
        request_id: z.string().optional(),
      })
      .strict(),
  })
  .strict();

export function createListResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z
    .object({
      items: z.array(itemSchema),
      next_cursor: z.string().nullable(),
    })
    .strict();
}

export const auditEntrySchema = z
  .object({
    id: positiveIntIdSchema,
    at: z.string(),
    actor_name: z.string(),
    actor_role: z.string(),
    action: z.string(),
    entity: z.string(),
    entity_id: z.number().int().nullable(),
    student: studentRefSchema.nullable(),
    summary: z.string(),
    before: z.record(z.unknown()).nullable(),
    after: z.record(z.unknown()).nullable(),
    client: z.string().nullable(),
  })
  .strict();

export const paymentKindSchema = z.enum(['payment', 'refund']);

export const paymentSchema = z
  .object({
    id: positiveIntIdSchema,
    kind: paymentKindSchema,
    receipt_no: z.string().min(1),
    student: studentRefSchema,
    amount_paise: z.number().int().positive(),
    method: methodSchema,
    reference: z.string().nullable(),
    note: z.string().nullable(),
    paid_on: isoDateSchema,
    opening: z.boolean(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    voided_at: z.string().nullable(),
    voided_by_name: z.string().nullable(),
    void_reason: z.string().nullable(),
    collected_by: refSchema.nullable(),
    handed_over_on: isoDateSchema.nullable(),
  })
  .strict();

export const estimateSchema = z
  .object({
    count: z.number().int().min(0),
    minutes: z.number().int(),
    finishes_at: z.string(),
    spills_to_next_day: z.boolean(),
  })
  .strict();

export const skipReasonSchema = z.enum([
  'already_today',
  'blocked',
  'invalid_number',
  'archived',
  'no_balance',
]);

// A WhatsApp group's state (BR-GRP-01, 02). Here because the group and the student schemas both use it.
export const groupWaStatusSchema = z.enum(['pending', 'creating', 'ready', 'failed', 'manual']);

// What the software did to bring a member into the WhatsApp group (BR-GRP-04, D-103). `in_group`: the
// student was a member already and is in the WhatsApp group, so nothing was done.
export const groupStepSchema = z.enum([
  'adding',
  'link_sent',
  'waiting_for_group',
  'limit_reached',
  'needs_staff',
  'in_group',
]);

// Why a student was put in no group (BR-GRP-03, D-113).
export const groupUnplacedReasonSchema = z.enum(['no_group', 'no_gender']);

// BR-GRP-17 (D-129): the chip of a student or a member. Derived when read from the three timestamps of
// `group_members` and stored nowhere; "no group" is `group: null`, not a state.
export const memberStateSchema = z.enum(['in_group', 'adding', 'link_sent', 'to_add']);

// The student's group in `Student` and in the rows of EP-STU-01 (staff only; an instructor never has it).
// `wrong_gender`: the student's gender is set and is not the group's.
export const studentGroupSchema = z
  .object({
    id: positiveIntIdSchema,
    name: z.string(),
    state: memberStateSchema,
    wrong_gender: z.boolean(),
  })
  .strict();

// EP-STU-04, when it changes the gender of a member of a group of the other gender (BR-GRP-17).
// `suggested`: the not archived group of the new gender whose period holds the student's `enrol_date`.
export const groupMismatchSchema = z
  .object({
    current: refSchema,
    suggested: refSchema.nullable(),
  })
  .strict();

export const groupPlacementSchema = z
  .object({
    group: refSchema,
    step: groupStepSchema,
  })
  .strict();

export const queuedSchema = z
  .object({
    queued: z.number().int().min(0),
    skipped: z.array(
      z
        .object({
          student: studentRefSchema,
          reason: skipReasonSchema,
        })
        .strict(),
    ),
    estimate: estimateSchema,
  })
  .strict();
