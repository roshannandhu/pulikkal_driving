import { z } from 'zod';
import {
  branchRefSchema,
  createListResponseSchema,
  estimateSchema,
  isoDateSchema,
  positiveIntIdSchema,
  queuedSchema,
  studentRefSchema,
} from './common';

export const senderStatusSchema = z.enum([
  'unlinked',
  'pairing',
  'connected',
  'disconnected',
  'logged_out',
]);

export const senderDesiredSchema = z.enum(['idle', 'link', 'logout']);
export const senderLinkMethodSchema = z.enum(['qr', 'code']);

export const senderSchema = z
  .object({
    id: positiveIntIdSchema,
    label: z.string().min(1),
    phone: z.string().nullable(),
    status: senderStatusSchema,
    desired: senderDesiredSchema,
    link_method: senderLinkMethodSchema.nullable(),
    qr_payload: z.string().nullable(),
    pairing_code: z.string().nullable(),
    link_expires_at: z.string().nullable(),
    last_seen_at: z.string().nullable(),
    connected_at: z.string().nullable(),
    last_error: z.string().nullable(),
    per_hour: z.number().int().min(1).max(200),
    per_day: z.number().int().min(1).max(1000),
    gap_min_s: z.number().int().min(3),
    gap_max_s: z.number().int().min(3),
    send_from_min: z.number().int().min(0).max(1439),
    send_to_min: z.number().int().min(1).max(1440),
    autopause_failures: z.number().int().min(1).max(50),
    consecutive_failures: z.number().int().min(0),
    paused: z.boolean(),
    paused_reason: z.string().nullable(),
    sent_this_hour: z.number().int().min(0),
    sent_today: z.number().int().min(0),
    // Direct adds to groups (BR-WA-52, D-103): the day's limit (0 = never) and those queued today.
    adds_per_day: z.number().int().min(0).max(200),
    added_today: z.number().int().min(0),
    branches: z.array(branchRefSchema),
  })
  .strict();

export const gatewayHealthSchema = z
  .object({
    last_pull_at: z.string().nullable(),
    version: z.string().nullable(),
    online: z.boolean(),
  })
  .strict();

// EP-ADM-10: GET /api/admin/wa/senders
export const epAdm10ResponseSchema = z
  .object({
    items: z.array(senderSchema),
    gateway: gatewayHealthSchema,
  })
  .strict();

// EP-ADM-11: POST /api/admin/wa/senders
export const epAdm11RequestSchema = z
  .object({
    label: z.string().trim().min(2).max(40),
  })
  .strict();

// EP-ADM-13: PATCH /api/admin/wa/senders/:id (BR-WA-30)
export const epAdm13RequestSchema = z
  .object({
    label: z.string().trim().min(2).max(40).optional(),
    per_hour: z.number().int().min(1).max(200).optional(),
    per_day: z.number().int().min(1).max(1000).optional(),
    adds_per_day: z.number().int().min(0).max(200).optional(),
    gap_min_s: z.number().int().min(3).max(3600).optional(),
    gap_max_s: z.number().int().min(3).max(3600).optional(),
    send_from_min: z.number().int().min(0).max(1439).optional(),
    send_to_min: z.number().int().min(1).max(1440).optional(),
    autopause_failures: z.number().int().min(1).max(50).optional(),
    paused: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.gap_min_s !== undefined && val.gap_max_s !== undefined && val.gap_max_s < val.gap_min_s) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['gap_max_s'],
        message: 'Must be at least the shortest gap.',
      });
    }
    if (
      val.send_from_min !== undefined &&
      val.send_to_min !== undefined &&
      val.send_to_min <= val.send_from_min
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['send_to_min'],
        message: 'Must be later than Send from.',
      });
    }
  });

// EP-ADM-14: POST /api/admin/wa/senders/:id/link
export const epAdm14RequestSchema = z
  .object({
    method: senderLinkMethodSchema,
    phone: z.string().trim().regex(/^\d{10,15}$/, 'Enter digits only with country code').optional(),
  })
  .strict();

// EP-WA-13: POST /api/wa/link and EP-WA-14: GET /api/wa/link (BR-WA-07, D-097). Branch staff link the
// number their branch uses. `status` is the sender's status, or `none` while the branch has no sender.
export const epWa13RequestSchema = epAdm14RequestSchema;

export const linkStateSchema = z
  .object({
    status: z.union([senderStatusSchema, z.literal('none')]),
    link_method: senderLinkMethodSchema.nullable(),
    qr_payload: z.string().nullable(),
    pairing_code: z.string().nullable(),
    link_expires_at: z.string().nullable(),
    phone: z.string().nullable(),
    last_error: z.string().nullable(),
  })
  .strict();

// EP-ADM-16: POST /api/admin/wa/pause-all
export const epAdm16RequestSchema = z
  .object({
    paused: z.boolean(),
  })
  .strict();

export const epAdm16ResponseSchema = z
  .object({
    items: z.array(senderSchema),
  })
  .strict();

// Branch WhatsApp schemas (docs/05 §16)
export const templateKindSchema = z.enum([
  'welcome',
  'payment_received',
  'payment_cancelled',
  'refund_issued',
  'fee_reminder',
  'learners_test_reminder',
  'driving_test_reminder',
  'group_invite',
  'safety_class_reminder',
  'safety_class_changed',
  'safety_class_cancelled',
  'extra_classes',
]);

export const outboxStatusSchema = z.enum([
  'pending',
  'leased',
  'sent',
  'sent_manual',
  'failed',
  'expired',
  'cancelled',
  'skipped',
]);

export const outboxTargetTypeSchema = z.enum(['phone', 'group']);

export const outboxItemSchema = z
  .object({
    id: positiveIntIdSchema,
    uid: z.string().min(1),
    template_kind: z.string().min(1),
    target_type: outboxTargetTypeSchema,
    target: z.string().min(1),
    student: studentRefSchema.nullable(),
    body: z.string(),
    priority: z.number().int().min(1).max(10),
    status: outboxStatusSchema,
    attempts: z.number().int().min(0),
    last_error: z.string().nullable(),
    send_after: z.string(),
    expires_at: z.string().nullable(),
    sent_at: z.string().nullable(),
    delivered_at: z.string().nullable(),
    created_at: z.string(),
    created_by_name: z.string().nullable(),
    manual_link: z.string().nullable(),
    // D-143: for a group target, the name of the group whose JID or link is `target`; null otherwise.
    group_name: z.string().nullable(),
  })
  .strict();

export const waStatusSenderSchema = z
  .object({
    label: z.string().min(1),
    phone: z.string().nullable(),
    status: senderStatusSchema,
    // D-148: `logout` while a disconnect waits for the gateway ("Disconnecting…").
    desired: senderDesiredSchema,
    paused: z.boolean(),
    paused_reason: z.string().nullable(),
    per_hour: z.number().int().min(1).max(200),
    per_day: z.number().int().min(1).max(1000),
    sent_this_hour: z.number().int().min(0),
    sent_today: z.number().int().min(0),
    adds_per_day: z.number().int().min(0).max(200),
    added_today: z.number().int().min(0),
    send_from_min: z.number().int().min(0).max(1439),
    send_to_min: z.number().int().min(1).max(1440),
  })
  .strict();

// EP-WA-01: GET /api/wa/status
export const epWa01ResponseSchema = z
  .object({
    sender: waStatusSenderSchema.nullable(),
    gateway_online: z.boolean(),
    queue: z
      .object({
        pending: z.number().int().min(0),
        failed_24h: z.number().int().min(0),
        expired_24h: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();

// EP-WA-15 (D-148): branch staff pause or resume the branch's own number. EP-WA-16 takes no body.
// Both answer the body of EP-WA-01.
export const epWa15RequestSchema = z
  .object({
    paused: z.boolean(),
  })
  .strict();

export const waTemplateSchema = z
  .object({
    kind: templateKindSchema,
    body: z.string().min(1).max(1000),
    enabled: z.boolean(),
    variables: z.array(z.string()),
    updated_at: z.string().nullable(),
    updated_by_name: z.string().nullable(),
  })
  .strict();

// EP-WA-02: GET /api/wa/templates
export const epWa02ResponseSchema = z
  .object({
    items: z.array(waTemplateSchema),
  })
  .strict();

// EP-WA-03: PUT /api/wa/templates/:kind
export const epWa03RequestSchema = z
  .object({
    body: z.string().trim().min(1).max(1000),
    enabled: z.boolean(),
  })
  .strict();

// EP-WA-04: POST /api/wa/templates/:kind/preview
export const epWa04RequestSchema = z
  .object({
    body: z.string().max(1000).optional(),
    student_id: positiveIntIdSchema.optional(),
  })
  .strict();

export const epWa04ResponseSchema = z
  .object({
    text: z.string(),
  })
  .strict();

// EP-WA-06: GET /api/wa/outbox
export const epWa06QuerySchema = z
  .object({
    status: outboxStatusSchema.optional(),
    template_kind: z.string().trim().min(1).max(60).optional(),
    student_id: z.string().regex(/^[1-9]\d*$/).optional(),
    related_type: z.string().trim().min(1).max(40).optional(),
    related_id: z.string().regex(/^[1-9]\d*$/).optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    q: z.string().trim().min(1).max(120).optional(),
    cursor: z.string().min(1).optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => Number(v) >= 1 && Number(v) <= 200, 'Limit must be between 1 and 200')
      .optional(),
  })
  .strict();

export const epWa06ResponseSchema = createListResponseSchema(outboxItemSchema);

// EP-WA-10: POST /api/wa/announce
export const announceScopeSchema = z.enum(['students', 'group', 'all_active']);

export const epWa10RequestSchema = z
  .object({
    body: z.string().trim().min(1).max(1000),
    scope: announceScopeSchema,
    student_ids: z.array(positiveIntIdSchema).min(1).max(200).optional(),
    group_id: positiveIntIdSchema.optional(),
    to_group_chat: z.boolean().optional(),
    dry_run: z.boolean(),
  })
  .strict();

export const epWa10ResponseSchema = queuedSchema;

// EP-WA-11: POST /api/wa/send-template
export const sendTemplateKindSchema = z.enum(['welcome', 'group_invite']);

export const epWa11RequestSchema = z
  .object({
    kind: sendTemplateKindSchema,
    student_ids: z.array(positiveIntIdSchema).min(1).max(200).optional(),
    group_id: positiveIntIdSchema.optional(),
    dry_run: z.boolean(),
  })
  .strict();

export const epWa11ResponseSchema = queuedSchema;

// EP-WA-12: GET /api/wa/estimate?count=
export const epWa12QuerySchema = z
  .object({
    count: z
      .string()
      .regex(/^[1-9]\d*$/)
      .refine((v) => Number(v) >= 1 && Number(v) <= 5000, 'Count must be between 1 and 5000'),
  })
  .strict();

export { estimateSchema };
