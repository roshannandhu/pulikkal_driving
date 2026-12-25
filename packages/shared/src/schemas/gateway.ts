import { z } from 'zod';
import { positiveIntIdSchema } from './common';
import { outboxTargetTypeSchema, senderDesiredSchema, senderLinkMethodSchema } from './wa';

/**
 * VPS Gateway protocol schemas (docs/05 §6).
 * No browser client method and no mock route calls these endpoints.
 */

export const gatewaySenderReportSchema = z
  .object({
    sender_id: positiveIntIdSchema,
    state: z.enum(['idle', 'pairing', 'connected', 'disconnected', 'logged_out']),
    ready: z.boolean(),
    phone: z.string().optional(),
    qr: z.string().optional(),
    pairing_code: z.string().optional(),
    error: z.string().optional(),
  })
  .strict();

export const gatewayReceiptReportSchema = z
  .object({
    uid: z.string().min(1),
    branch: z.string().min(1),
    at: z.string().min(1),
  })
  .strict();

// EP-GW-01: POST /api/gateway/pull
export const epGw01RequestSchema = z
  .object({
    version: z.string().min(1),
    max_jobs: z.number().int().min(1).max(10),
    senders: z.array(gatewaySenderReportSchema),
    receipts: z.array(gatewayReceiptReportSchema).optional(),
  })
  .strict();

export const gatewayJobSchema = z
  .object({
    uid: z.string().min(1),
    branch: z.string().min(1),
    lease_token: z.string().min(1),
    job: z.enum(['message', 'create_group', 'add_member']),
    target_type: outboxTargetTypeSchema,
    target: z.string().min(1),
    body: z.string(),
    expires_at: z.string().nullable(),
  })
  .strict();

export const gatewaySenderCommandSchema = z
  .object({
    sender_id: positiveIntIdSchema,
    desired: senderDesiredSchema,
    link_method: senderLinkMethodSchema.nullable(),
    link_phone: z.string().nullable(),
    gap_min_s: z.number().int().min(3),
    gap_max_s: z.number().int().min(3),
    jobs: z.array(gatewayJobSchema),
  })
  .strict();

export const epGw01ResponseSchema = z
  .object({
    server_time: z.string().min(1),
    poll_after_s: z.number().int().positive(),
    senders: z.array(gatewaySenderCommandSchema),
  })
  .strict();

// EP-GW-02: POST /api/gateway/ack
export const epGw02RequestSchema = z
  .object({
    uid: z.string().min(1),
    branch: z.string().min(1),
    lease_token: z.string().min(1),
    result: z.enum(['sent', 'failed']),
    wa_message_id: z.string().optional(),
    error_code: z
      .enum([
        'NOT_ON_WHATSAPP',
        'DISCONNECTED',
        'TIMEOUT',
        'REJECTED',
        'EXPIRED',
        'UNKNOWN',
        'ADD_REFUSED',
        'NOT_GROUP_ADMIN',
      ])
      .optional(),
    error: z.string().optional(),
    group: z
      .object({
        jid: z.string().min(1),
        invite_link: z.string().min(1),
      })
      .strict()
      .optional(),
    add: z.enum(['added', 'already_member']).optional(),
  })
  .strict();

export const epGw02ResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .strict();
