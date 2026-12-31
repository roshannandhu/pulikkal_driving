import { describe, expect, it } from 'vitest';
import {
  epAdm13RequestSchema,
  epAdm14RequestSchema,
  epWa03RequestSchema,
  epWa10RequestSchema,
  epWa10ResponseSchema,
  epWa11RequestSchema,
  epWa11ResponseSchema,
  epWa12QuerySchema,
  outboxItemSchema,
  templateKindSchema,
  senderSchema,
} from './wa';

describe('WhatsApp schemas (P4-T01)', () => {
  it('validates BR-WA-30 safety limits and rejects out-of-range values', () => {
    expect(
      epAdm13RequestSchema.parse({
        per_hour: 30,
        per_day: 150,
        adds_per_day: 20,
        gap_min_s: 10,
        gap_max_s: 30,
        send_from_min: 480,
        send_to_min: 1260,
        autopause_failures: 5,
      }),
    ).toBeTruthy();

    // BR-WA-52, D-103: 0 switches direct adding off and is a valid value.
    expect(epAdm13RequestSchema.safeParse({ adds_per_day: 0 }).success).toBe(true);
    expect(epAdm13RequestSchema.safeParse({ adds_per_day: 200 }).success).toBe(true);
    expect(epAdm13RequestSchema.safeParse({ adds_per_day: -1 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ adds_per_day: 201 }).success).toBe(false);
    expect(epAdm13RequestSchema.safeParse({ adds_per_day: 1.5 }).success).toBe(false);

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
      group_name: null,
    };
    expect(outboxItemSchema.safeParse(baseOutbox).success).toBe(true);
    // D-143: a group message names its group.
    expect(
      outboxItemSchema.safeParse({
        ...baseOutbox,
        template_kind: 'safety_class_reminder',
        target_type: 'group',
        target: 'https://chat.whatsapp.com/AbCdEf',
        manual_link: null,
        group_name: 'Pulikkal Boys Dec 2026',
      }).success,
    ).toBe(true);
    expect(outboxItemSchema.safeParse({ ...baseOutbox, group_name: undefined }).success).toBe(false);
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
        adds_per_day: 20,
        added_today: 3,
        branches: [],
      }).success,
    ).toBe(true);
  });

  it('validates EP-WA-10 and EP-WA-11 announcements and templates (P5-T01)', () => {
    expect(
      epWa10RequestSchema.safeParse({ body: 'Class tomorrow', scope: 'all_active', dry_run: true })
        .success,
    ).toBe(true);
    expect(
      epWa10RequestSchema.safeParse({
        body: 'Hello',
        scope: 'students',
        student_ids: [1, 2],
        dry_run: false,
      }).success,
    ).toBe(true);
    expect(
      epWa10RequestSchema.safeParse({
        body: 'Hello',
        scope: 'group',
        group_id: 1,
        to_group_chat: true,
        dry_run: false,
      }).success,
    ).toBe(true);
    expect(
      epWa10RequestSchema.safeParse({ body: 'Hello', scope: 'everyone', dry_run: true }).success,
    ).toBe(false);
    expect(
      epWa10RequestSchema.safeParse({ body: '', scope: 'all_active', dry_run: true }).success,
    ).toBe(false);
    expect(
      epWa10RequestSchema.safeParse({
        body: 'Hi',
        scope: 'all_active',
        dry_run: true,
        extra: true,
      }).success,
    ).toBe(false);

    expect(
      epWa11RequestSchema.safeParse({ kind: 'welcome', student_ids: [1], dry_run: true }).success,
    ).toBe(true);
    expect(
      epWa11RequestSchema.safeParse({ kind: 'group_invite', group_id: 1, dry_run: false }).success,
    ).toBe(true);
    expect(
      epWa11RequestSchema.safeParse({ kind: 'payment_received', dry_run: true }).success,
    ).toBe(false);
    expect(
      epWa11RequestSchema.safeParse({ kind: 'welcome', dry_run: true, extra: true }).success,
    ).toBe(false);

    const estimate = {
      count: 1,
      minutes: 1,
      finishes_at: '2026-12-21T10:01:00.000Z',
      spills_to_next_day: false,
    };
    expect(epWa10ResponseSchema.safeParse({ queued: 1, skipped: [], estimate }).success).toBe(true);
    expect(
      epWa11ResponseSchema.safeParse({ queued: 1, skipped: [], estimate, extra: true }).success,
    ).toBe(false);
  });
});

describe('the twelve template kinds (BR-WA-20, D-107)', () => {
  it('has the two test reminders, which are stored templates and are not sent by hand', () => {
    expect(templateKindSchema.options).toHaveLength(12);
    expect(templateKindSchema.safeParse('learners_test_reminder').success).toBe(true);
    expect(templateKindSchema.safeParse('driving_test_reminder').success).toBe(true);
    expect(templateKindSchema.safeParse('test_reminder').success).toBe(false);
    // EP-WA-11 sends only the welcome and the group link by hand.
    expect(
      epWa11RequestSchema.safeParse({ kind: 'driving_test_reminder', student_ids: [1], dry_run: true }).success,
    ).toBe(false);
  });
});
