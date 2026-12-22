/**
 * The contacts file of a group's To-add members (BR-GRP-11, D-096). Staff open it on the school's
 * phone, which saves the students as contacts, so that they can be added to the WhatsApp group by
 * hand. vCard 3.0: every importer on Android and iOS reads it.
 */

export interface VcardMember {
  name: string;
  /** The student's WhatsApp number, 10 digits (BR-STU-03). */
  whatsapp: string;
}

const CRLF = '\r\n';

/** vCard text escapes (RFC 2426): backslash, comma, semicolon and new line. */
function escapeText(text: string): string {
  return text
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll(/\r\n|\r|\n/g, '\\n');
}

/** `+91` and the last 10 digits of the number. */
function indianNumber(whatsapp: string): string {
  const digits = whatsapp.replaceAll(/\D/g, '');
  return `+91${digits.slice(-10)}`;
}

/**
 * One card for each member. The contact's name is the group's name, a space and the student's name,
 * so that in WhatsApp typing the group's name lists exactly the students to add. Lines are not
 * folded: importers accept long lines.
 */
export function vcardFor(groupName: string, members: readonly VcardMember[]): string {
  const cards = members.map((member) => {
    const fullName = escapeText(`${groupName} ${member.name}`.trim());
    return [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `N:${fullName};;;;`,
      `FN:${fullName}`,
      `TEL;TYPE=CELL:${indianNumber(member.whatsapp)}`,
      'END:VCARD',
    ].join(CRLF);
  });
  return cards.length === 0 ? '' : cards.join(CRLF) + CRLF;
}

/** `{group name} contacts.vcf`, with the characters a file name cannot hold removed. */
export function vcardFileName(groupName: string): string {
  const safe = groupName.replaceAll(/[\\/:*?"<>|]/g, '').trim() || 'Group';
  return `${safe} contacts.vcf`;
}
