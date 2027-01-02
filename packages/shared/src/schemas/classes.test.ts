import { describe, expect, it } from 'vitest';
import {
  classEntrySchema,
  epCls01ResponseSchema,
  epCls02RequestSchema,
  epCls02ResponseSchema,
  epCls03RequestSchema,
  epCls03ResponseSchema,
} from './classes';

const sampleEntry = {
  id: 1,
  kind: 'class' as const,
  class_type: 'road' as const,
  delta: 1,
  class_date: '2026-12-20',
  instructor: { id: 2, name: 'Arun' },
  note: null,
  created_at: '2026-12-20T05:00:00Z',
  created_by_name: 'Arun',
  count_after: 13,
};

const sampleProgress = {
  total_classes: 25,
  hours_per_class: 4,
  completed_classes: 13,
  ground_total: 0,
  ground_completed: 0,
  class_status: 'in_progress' as const,
};

describe('class schemas (P3-T01)', () => {
  it('parses valid class entries and EP-CLS-01 / EP-CLS-02 responses', () => {
    expect(classEntrySchema.parse(sampleEntry)).toEqual(sampleEntry);
    expect(epCls01ResponseSchema.parse({ progress: sampleProgress, items: [sampleEntry] })).toBeTruthy();
    expect(
      epCls02ResponseSchema.parse({
        entry: sampleEntry,
        progress: sampleProgress,
        completed_course: false,
      }),
    ).toBeTruthy();
  });

  it('accepts complete, reduce and correct actions and refuses unknown action or extra key', () => {
    expect(epCls02RequestSchema.safeParse({ action: 'complete', class_date: '2026-12-20' }).success).toBe(true);
    expect(epCls02RequestSchema.safeParse({ action: 'reduce', note: 'Marked by mistake' }).success).toBe(true);
    expect(epCls02RequestSchema.safeParse({ action: 'correct', delta: -2, note: 'Audit fix' }).success).toBe(true);
    expect(epCls02RequestSchema.safeParse({ action: 'skip' }).success).toBe(false);
    expect(epCls02RequestSchema.safeParse({ action: 'complete', extra: 1 }).success).toBe(false);
    expect(epCls02RequestSchema.safeParse({ action: 'correct', delta: 0 }).success).toBe(false);
  });
});

describe('EP-CLS-03 extra classes (BR-CLS-11, D-073)', () => {
  it('needs one to 20 extra classes and takes an optional fee per class', () => {
    expect(epCls03RequestSchema.safeParse({ count: 1 }).success).toBe(true);
    expect(epCls03RequestSchema.safeParse({ count: 20, fee_per_class_paise: 0 }).success).toBe(true);
    expect(epCls03RequestSchema.safeParse({ count: 0 }).success).toBe(false);
    expect(epCls03RequestSchema.safeParse({ count: 21 }).success).toBe(false);
    expect(epCls03RequestSchema.safeParse({ count: 2, fee_per_class_paise: -1 }).success).toBe(false);
    expect(epCls03RequestSchema.safeParse({ count: 2, note: 'Asked for more' }).success).toBe(false);
  });

  it('answers with the progress, the fee added, the new balance and the message', () => {
    expect(
      epCls03ResponseSchema.safeParse({
        progress: {
          total_classes: 27,
          hours_per_class: 4,
          completed_classes: 25,
          ground_total: 0,
          ground_completed: 0,
          class_status: 'in_progress',
        },
        added_fee_paise: 100000,
        balance_paise: 650000,
        message: 'queued',
      }).success,
    ).toBe(true);
  });

  it('takes an optional total fee for staff and the Super Admin, never negative or fractional (D-087)', () => {
    const answer = {
      progress: { total_classes: 27, hours_per_class: 4, completed_classes: 25, ground_total: 0, ground_completed: 0, class_status: 'in_progress' },
      added_fee_paise: 100000,
      balance_paise: 650000,
      message: 'queued',
    };
    expect(epCls03ResponseSchema.safeParse({ ...answer, total_fee_paise: 1050000 }).success).toBe(true);
    expect(epCls03ResponseSchema.safeParse(answer).success).toBe(true);
    expect(epCls03ResponseSchema.safeParse({ ...answer, total_fee_paise: -1 }).success).toBe(false);
    expect(epCls03ResponseSchema.safeParse({ ...answer, total_fee_paise: 1.5 }).success).toBe(false);
  });
});
