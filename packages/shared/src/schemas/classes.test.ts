import { describe, expect, it } from 'vitest';
import {
  classEntrySchema,
  epCls01ResponseSchema,
  epCls02RequestSchema,
  epCls02ResponseSchema,
} from './classes';

const sampleEntry = {
  id: 1,
  kind: 'class' as const,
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
