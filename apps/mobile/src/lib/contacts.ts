// Pure logic of "Save contacts" on a group (docs/10 MOB-GROUPS, BR-GRP-11, D-096): which members go into the
// contacts file and the words that follow. No React and no Expo imports, so Vitest runs it (D-079). The
// file itself is written by contacts-file.ts.
import { vcardFileName, vcardFor, type GroupMember } from '@pulikkal/shared';

// The members of the contacts file: the ticked To-add members when any are ticked, otherwise every To-add
// member (docs/09 SCR-GROUP-DETAIL, "Save contacts").
export function contactsToSave(
  toAdd: readonly GroupMember[],
  tickedIds: ReadonlySet<number>,
): GroupMember[] {
  const ticked = toAdd.filter((member) => tickedIds.has(member.student.id));
  return ticked.length > 0 ? ticked : [...toAdd];
}

export interface ContactsFile {
  fileName: string;
  text: string;
  count: number;
}

export function buildContactsFile(groupName: string, members: readonly GroupMember[]): ContactsFile {
  return {
    fileName: vcardFileName(groupName),
    text: vcardFor(
      groupName,
      members.map((member) => ({ name: member.student.name, whatsapp: member.student.whatsapp })),
    ),
    count: members.length,
  };
}

export function contactsReadyText(count: number): string {
  return `${count} ${count === 1 ? 'contact' : 'contacts'} ready. Open the file on this phone to save them.`;
}

export const CONTACTS_UNAVAILABLE_TEXT = 'This phone cannot open the file. Use the web app.';
