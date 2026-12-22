import { z } from 'zod';
import { isoDateSchema, positiveIntIdSchema, studentRefSchema } from './common';
import { queuedSchema, skipReasonSchema } from './students';

export { queuedSchema, skipReasonSchema };

export const groupGenderSchema = z.enum(['male', 'female']);

export const groupWaStatusSchema = z.enum(['pending', 'creating', 'ready', 'failed', 'manual']);

export const groupMemberSourceSchema = z.enum(['learners_passed', 'manual']);

export const groupSchema = z
  .object({
    id: positiveIntIdSchema,
    name: z.string().min(1),
    gender: groupGenderSchema,
    start_date: isoDateSchema,
    end_date: isoDateSchema,
    wa_status: groupWaStatusSchema,
    invite_link: z.string().nullable(),
    wa_error: z.string().nullable(),
    archived: z.boolean(),
    member_count: z.number().int().min(0),
    invited_count: z.number().int().min(0),
    // Members still "To add" in WhatsApp (BR-GRP-04, D-096).
    waiting_count: z.number().int().min(0),
  })
  .strict();

export const groupMemberSchema = z
  .object({
    student: studentRefSchema,
    source: groupMemberSourceSchema,
    added_at: z.string().min(1),
    added_by_name: z.string().min(1),
    invite_sent_at: z.string().nullable(),
    // When staff marked the member as added in WhatsApp; null = "To add" (BR-GRP-11).
    wa_added_at: z.string().nullable(),
  })
  .strict();

// EP-GRP-01: GET /api/groups
export const epGrp01QuerySchema = z
  .object({
    archived: z.enum(['yes', 'no']).optional(),
  })
  .strict();

export const epGrp01ResponseSchema = z
  .object({
    items: z.array(groupSchema),
    unplaced: z.number().int().min(0),
  })
  .strict();

// EP-GRP-02: POST /api/groups/batch
export const epGrp02RequestSchema = z
  .object({
    start_date: isoDateSchema,
    end_date: isoDateSchema,
  })
  .strict();

export const epGrp02ResponseSchema = z
  .object({
    groups: z.tuple([groupSchema, groupSchema]),
    placed: z.number().int().min(0),
  })
  .strict();

// EP-GRP-03: GET /api/groups/:id
export const epGrp03ResponseSchema = z
  .object({
    group: groupSchema,
    members: z.array(groupMemberSchema),
  })
  .strict();

// EP-GRP-04: PATCH /api/groups/:id
export const epGrp04RequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    start_date: isoDateSchema.optional(),
    end_date: isoDateSchema.optional(),
    invite_link: z.string().trim().min(1).max(300).nullable().optional(),
    archived: z.boolean().optional(),
  })
  .strict();

export const epGrp04ResponseSchema = z
  .object({
    group: groupSchema,
  })
  .strict();

// EP-GRP-05: POST /api/groups/:id/members
// D-096: adding members queues nothing; they are "To add".
export const epGrp05RequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const epGrp05ResponseSchema = z
  .object({
    added: z.number().int().min(0),
    moved: z.number().int().min(0),
  })
  .strict();

// EP-GRP-07: POST /api/groups/:id/wa-group
export const epGrp07ResponseSchema = z
  .object({
    group: groupSchema,
  })
  .strict();

// EP-GRP-08: POST /api/groups/:id/send-invites ("Send link", BR-GRP-06, D-096): only the named members.
export const epGrp08RequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
    dry_run: z.boolean(),
  })
  .strict();

export const epGrp08ResponseSchema = queuedSchema;

// EP-GRP-09: POST /api/groups/:id/members/mark-added (BR-GRP-11, D-096)
export const epGrp09RequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
    added: z.boolean(),
  })
  .strict();

export const epGrp09ResponseSchema = epGrp03ResponseSchema;
