import { z } from 'zod';
import {
  estimateSchema,
  groupPlacementSchema,
  groupStepSchema,
  groupWaStatusSchema,
  isoDateSchema,
  memberStateSchema,
  positiveIntIdSchema,
  studentRefSchema,
} from './common';
import { queuedSchema, skipReasonSchema } from './students';

export { groupPlacementSchema, groupStepSchema, groupWaStatusSchema, queuedSchema, skipReasonSchema };

export const groupGenderSchema = z.enum(['male', 'female']);

// `enrolment`: placed when the student was enrolled (BR-GRP-03, D-113). `learners_passed` belongs to
// members placed before D-113.
export const groupMemberSourceSchema = z.enum(['learners_passed', 'manual', 'enrolment']);

// Why the last direct add did not add the member (BR-WA-54, D-103).
export const groupAddErrorSchema = z.enum(['refused', 'not_admin', 'failed']);

// An invite link of a WhatsApp group (BR-WA-53): it starts with https://chat.whatsapp.com/.
export const inviteLinkSchema = z
  .string()
  .trim()
  .max(300)
  .regex(/^https:\/\/chat\.whatsapp\.com\/\S+$/, 'Paste a WhatsApp group link. It starts with https://chat.whatsapp.com/');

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
    // When "Check who joined" last read the group (BR-GRP-14, D-113); null = never.
    members_checked_at: z.string().nullable(),
    archived: z.boolean(),
    member_count: z.number().int().min(0),
    invited_count: z.number().int().min(0),
    // Members in the WhatsApp group: `wa_added_at` is set (D-103).
    added_count: z.number().int().min(0),
    // Members who need a person: not added, no add queued and no link sent (BR-GRP-04).
    waiting_count: z.number().int().min(0),
    // The group has a link and the sender's `adds_per_day` is above 0 (BR-WA-52).
    direct_add: z.boolean(),
  })
  .strict();

export const groupMemberSchema = z
  .object({
    student: studentRefSchema,
    source: groupMemberSourceSchema,
    added_at: z.string().min(1),
    added_by_name: z.string().min(1),
    invite_sent_at: z.string().nullable(),
    // When the software added the member, or staff marked them as added; null = "To add" (BR-GRP-11).
    wa_added_at: z.string().nullable(),
    // A direct add is queued and has not ended (BR-GRP-04, D-103).
    add_queued_at: z.string().nullable(),
    add_error: groupAddErrorSchema.nullable(),
    // BR-GRP-17, D-129: the chip, derived from the three timestamps above (same rule as `StudentGroup.state`),
    // and the "Wrong group" mark: the student's gender is set and is not the group's.
    state: memberStateSchema,
    wrong_gender: z.boolean(),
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
// D-113: both links are required; both groups are `manual` at once. The software never creates a group.
export const epGrp02RequestSchema = z
  .object({
    start_date: isoDateSchema,
    end_date: isoDateSchema,
    male_invite_link: inviteLinkSchema,
    female_invite_link: inviteLinkSchema,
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
    invite_link: inviteLinkSchema.nullable().optional(),
    archived: z.boolean().optional(),
  })
  .strict();

// `brought_in`: the members for whom an add or the link was queued because of the new link
// (BR-GRP-04, D-103); 0 otherwise.
export const epGrp04ResponseSchema = z
  .object({
    group: groupSchema,
    brought_in: z.number().int().min(0),
  })
  .strict();

// EP-GRP-05: POST /api/groups/:id/members
// D-100: a new member is sent the link by itself when the group has one (BR-GRP-04).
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

// EP-GRP-10: POST /api/groups/:id/wa-add ("Add on WhatsApp", BR-GRP-13, D-103)
export const epGrp10RequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
  })
  .strict();

export const groupAddSkipReasonSchema = z.enum([
  'in_group',
  'already_queued',
  'archived',
  'invalid_number',
  'blocked',
  'limit_reached',
]);

export const epGrp10ResponseSchema = z
  .object({
    group: groupSchema,
    members: z.array(groupMemberSchema),
    queued: z.number().int().min(0),
    skipped: z.array(
      z
        .object({
          student: studentRefSchema,
          reason: groupAddSkipReasonSchema,
        })
        .strict(),
    ),
  })
  .strict();

// EP-GRP-11: POST /api/groups/:id/check-members ("Check who joined", BR-GRP-14, BR-WA-55, D-113).
// `queued` is false when a check for this hour is already waiting.
export const epGrp11ResponseSchema = z
  .object({
    group: groupSchema,
    queued: z.boolean(),
  })
  .strict();

// EP-GRP-12: POST /api/groups/:id/place-waiting ("Place waiting students", BR-GRP-15, D-129)
export const epGrp12RequestSchema = z.object({ dry_run: z.boolean() }).strict();

// `count`: every student the call could take; `students`: the first 200 of them, oldest `enrol_date` first.
export const epGrp12DryRunResponseSchema = z
  .object({
    count: z.number().int().min(0),
    students: z.array(studentRefSchema),
  })
  .strict();

const stepCountSchema = z.number().int().min(0);

// `steps`: how many of the placed students ended in each step of BR-GRP-04 (all six keys, 0 when none).
export const epGrp12RunResponseSchema = z
  .object({
    placed: z.number().int().min(0),
    steps: z
      .object({
        adding: stepCountSchema,
        link_sent: stepCountSchema,
        waiting_for_group: stepCountSchema,
        limit_reached: stepCountSchema,
        needs_staff: stepCountSchema,
        in_group: stepCountSchema,
      })
      .strict(),
    remaining: z.number().int().min(0),
  })
  .strict();

export const epGrp12ResponseSchema = z.union([epGrp12DryRunResponseSchema, epGrp12RunResponseSchema]);

// A member left out of "Bring in" (BR-GRP-16): `needs_staff` (archived, not on WhatsApp, Do not message) or
// `already_today` (sent the link on this business date).
export const bringInSkipSchema = z
  .object({
    student: studentRefSchema,
    reason: z.enum(['needs_staff', 'already_today']),
  })
  .strict();

// EP-GRP-13: POST /api/groups/:id/bring-in ("Bring in {n} not joined", BR-GRP-16, D-129)
export const epGrp13RequestSchema = z.object({ dry_run: z.boolean() }).strict();

export const epGrp13DryRunResponseSchema = z
  .object({
    adds: z.array(studentRefSchema),
    links: z.array(studentRefSchema),
    skipped: z.array(bringInSkipSchema),
    // Members not looked at because 200 were queued (press again).
    remaining: z.number().int().min(0),
    estimate: estimateSchema,
  })
  .strict();

export const epGrp13RunResponseSchema = z
  .object({
    adds_queued: z.number().int().min(0),
    links_queued: z.number().int().min(0),
    skipped: z.array(bringInSkipSchema),
    remaining: z.number().int().min(0),
  })
  .strict();

export const epGrp13ResponseSchema = z.union([epGrp13DryRunResponseSchema, epGrp13RunResponseSchema]);
