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
    job: z.enum(['message', 'add_member', 'check_members']),
    target_type: outboxTargetTypeSchema,
    target: z.string().min(1),
    body: z.string(),
    expires_at: z.string().nullable(),
    // D-134, BR-WA-65: the receipt PDF of a `payment_received` message (EP-GW-05); null for every other job.
    // The API always sends it. Optional only so that this gateway still reads an API from before D-134.
    attachment: z
      .object({
        url: z.string().url(),
        filename: z.string().min(1),
        mime: z.literal('application/pdf'),
      })
      .strict()
      .nullable()
      .optional(),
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
    members: z.array(z.string()).optional(),
    add: z.enum(['added', 'already_member']).optional(),
  })
  .strict();

export const epGw02ResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .strict();

// D-128: the gateway's WhatsApp login keys mirrored to the central database. `value` is
// ciphertext made in the gateway (AES-256-GCM); the API never holds the key.
export const GATEWAY_STATE_MAX_ROWS = 50;

const gatewayStateKeySchema = z
  .object({
    type: z.string().min(1).max(40),
    id: z.string().min(1).max(200),
  })
  .strict();

export const gatewayStateRowSchema = gatewayStateKeySchema
  .extend({ value: z.string().min(1).max(500_000) })
  .strict();

// EP-GW-03: GET /api/gateway/state
export const epGw03ResponseSchema = z
  .object({
    senders: z.array(
      z.object({ sender_id: positiveIntIdSchema, rows: z.array(gatewayStateRowSchema) }).strict(),
    ),
  })
  .strict();

// EP-GW-04: PUT /api/gateway/state/:sender_id. `clear` runs first, then `delete`, then `set`.
export const epGw04RequestSchema = z
  .object({
    clear: z.boolean().optional(),
    set: z.array(gatewayStateRowSchema).max(GATEWAY_STATE_MAX_ROWS),
    delete: z.array(gatewayStateKeySchema).max(GATEWAY_STATE_MAX_ROWS),
  })
  .strict();

export const epGw04ResponseSchema = epGw02ResponseSchema;
