import { describe, expect, it } from 'vitest';
import { epGw01RequestSchema, epGw01ResponseSchema, epGw02RequestSchema, epGw02ResponseSchema } from './gateway';

describe('Gateway schemas (P4-T01)', () => {
  it('validates strict EP-GW-01 pull and EP-GW-02 ack payloads', () => {
    expect(
      epGw01RequestSchema.safeParse({
        version: '1.0.0',
        max_jobs: 5,
        senders: [{ sender_id: 1, state: 'connected', ready: true }],
      }).success,
    ).toBe(true);
    expect(
      epGw01RequestSchema.safeParse({
        version: '1.0.0',
        max_jobs: 11,
        senders: [],
      }).success,
    ).toBe(false);

    expect(
      epGw01ResponseSchema.safeParse({
        server_time: '2026-12-21T00:00:00.000Z',
        poll_after_s: 15,
        senders: [],
      }).success,
    ).toBe(true);

    expect(
      epGw02RequestSchema.safeParse({
        uid: 'u-1',
        branch: 'pulikkal',
        lease_token: 'tok',
        result: 'sent',
        wa_message_id: 'wamid-1',
      }).success,
    ).toBe(true);
    expect(
      epGw02RequestSchema.safeParse({
        uid: 'u-1',
        branch: 'pulikkal',
        lease_token: 'tok',
        result: 'invalid',
      }).success,
    ).toBe(false);
    expect(epGw02ResponseSchema.safeParse({ ok: true }).success).toBe(true);
  });
});
