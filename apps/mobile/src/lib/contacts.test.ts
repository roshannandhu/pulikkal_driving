import type { GroupMember } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { buildContactsFile, contactsReadyText, contactsToSave } from './contacts';

function member(id: number, name: string, whatsapp: string): GroupMember {
  return {
    student: { id, code: `PLK-0000${id}`, name, whatsapp },
    source: 'learners_passed',
    added_at: '2026-12-01T00:00:00.000Z',
    added_by_name: 'Priya',
    invite_sent_at: null,
    wa_added_at: null,
    add_queued_at: null,
    add_error: null,
  };
}

const toAdd = [member(1, 'Aarav Nair', '9847011201'), member(2, 'Meera Varma', '9847011204')];

describe('contactsToSave (BR-GRP-11)', () => {
  it('takes every To-add member when none is ticked', () => {
    expect(contactsToSave(toAdd, new Set()).map((m) => m.student.id)).toEqual([1, 2]);
  });

  it('takes only the ticked ones when any are ticked', () => {
    expect(contactsToSave(toAdd, new Set([2])).map((m) => m.student.id)).toEqual([2]);
    // A ticked id that is not To add changes nothing.
    expect(contactsToSave(toAdd, new Set([9])).map((m) => m.student.id)).toEqual([1, 2]);
  });
});

describe('buildContactsFile', () => {
  it('builds a vCard file named for the group, one card for each member', () => {
    const file = buildContactsFile('Pulikkal Girls Dec 2026', toAdd);
    expect(file.fileName).toBe('Pulikkal Girls Dec 2026 contacts.vcf');
    expect(file.count).toBe(2);
    expect(file.text).toContain('FN:Pulikkal Girls Dec 2026 Aarav Nair');
    expect(file.text).toContain('TEL;TYPE=CELL:+919847011204');
    expect(file.text.match(/BEGIN:VCARD/g)).toHaveLength(2);
  });

  it('says how many contacts are ready', () => {
    expect(contactsReadyText(1)).toBe('1 contact ready. Open the file on this phone to save them.');
    expect(contactsReadyText(3)).toBe('3 contacts ready. Open the file on this phone to save them.');
  });
});
