import { describe, expect, it } from 'vitest';
import {
  epAdm13RequestSchema,
  epAdm14RequestSchema,
  epWa03RequestSchema,
  epWa12QuerySchema,
  outboxItemSchema,
  senderSchema,
} from './wa';

describe('WhatsApp schemas (P4-T01)', () => {
  it('validates BR-WA-30 safety limits and rejects out-of-range values', () => {
    expect(
      epAdm13RequestSchema.parse({
        per_hour: 30,
        per_day: 150,
        gap_min_s: 10,
        gap_max_s: 30,
        send_from_min: 480,
        send_to_min: 1260,
        autopause_failures: 5,
      }),
    ).toBeTruthy();

    expect(epAdm13RequestSchema.safeParse({ per_hour: 0 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ per_hour: 201 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ per_day: 0 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ per_day: 1001 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ gap_min_s: 2 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ gap_min_s: 20, gap_max_s: 10 }).success).toBe(false);
    expect(
      epAdm13RequestSchema.safeParse({ send_from_min: 600, send_to_min: 600 }).success,
    ).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ autopause_failures: 0 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ autopause_failures: 51 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ extra: 1 }).success).toBe(false);
  });

  it('accepts only qr and code for EP-ADM-14 method', () => {
    expect(epAdm14RequestSchema.safeParse({ method: 'qr' }).success).toBe(true);
    expect(epAdm14RequestSchema.safeParse({ method: 'code', phone: '919847012345' }).success).toBe(
      true,
    );
    expect(epAdm14RequestSchema.safeParse({ method: 'sms' }).success).toBe(false);
  });

  it('validates EP-WA-03 body limit (1000 chars), EP-WA-12 count bounds, and outbox status enum', () => {
    expect(epWa03RequestSchema.safeParse({ body: 'a'.repeat(1000), enabled: true }).success).toBe(
      true,
    );
    expect(epWa03RequestSchema.safeParse({ body: 'a'.repeat(1001), enabled: true }).success).toBe(
      false,
    );

    expect(epWa12QuerySchema.safeParse({ count: '1' }).success).toBe(true);
    expect(epWa12QuerySchema.safeParse({ count: '5000' }).success).toBe(true);
    expect(epWa12QuerySchema.safeParse({ count: '0' }).success).toBe(false);
    expect(epWa12QuerySchema.safeParse({ count: '5001' }).success).toBe(false);

    const baseOutbox = {
      id: 1,
      uid: 'u-1',
      template_kind: 'welcome',
      target_type: 'phone',
      target: '9847011202',
      student: null,
      body: 'hi',
      priority: 2,
      status: 'pending',
      attempts: 0,
      last_error: null,
      send_after: '2026-12-21T00:00:00.000Z',
      expires_at: null,
      sent_at: null,
      delivered_at: null,
      created_at: '2026-12-21T00:00:00.000Z',
      created_by_name: null,
      manual_link: 'https://wa.me/919847011202?text=hi',
    };
    expect(outboxItemSchema.safeParse(baseOutbox).success).toBe(true);
    expect(outboxItemSchema.safeParse({ ...baseOutbox, status: 'unknown' }).success).toBe(false);

    expect(
      senderSchema.safeParse({
        id: 1,
        label: 'Test number',
        phone: '919847000001',
        status: 'connected',
        desired: 'idle',
        link_method: 'qr',
        qr_payload: null,
        pairing_code: null,
        link_expires_at: null,
        last_seen_at: '2026-12-21T00:00:00.000Z',
        connected_at: '2026-12-21T00:00:00.000Z',
        last_error: null,
        per_hour: 30,
        per_day: 150,
        gap_min_s: 10,
        gap_max_s: 30,
        send_from_min: 480,
        send_to_min: 1260,
        autopause_failures: 5,
        consecutive_failures: 0,
        paused: false,
        paused_reason: null,
        sent_this_hour: 0,
        sent_today: 0,
        branches: [],
      }).success,
    ).toBe(true);
  });
});
