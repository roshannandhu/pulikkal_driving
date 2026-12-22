import { describe, expect, it } from 'vitest';
import { vcardFileName, vcardFor } from './vcard';

describe('contacts file of a group (BR-GRP-11, D-096)', () => {
  const members = [
    { name: 'Rahul Menon', whatsapp: '9847011223' },
    { name: 'Anu, K; Nair', whatsapp: '09847011999' },
  ];

  it('writes one vCard 3.0 for each member with CRLF line ends', () => {
    const text = vcardFor('Pulikkal Boys Dec 2026', members);
    const lines = text.split('\r\n');
    expect(lines.at(-1)).toBe('');
    expect(text.match(/BEGIN:VCARD/g)).toHaveLength(2);
    expect(text.match(/END:VCARD/g)).toHaveLength(2);
    expect(lines.filter((line) => line === 'VERSION:3.0')).toHaveLength(2);
    expect(text).not.toMatch(/(^|[^\r])\n/);
  });

  it('puts the group name in front of the student name, so typing it in WhatsApp lists the students', () => {
    const text = vcardFor('Pulikkal Boys Dec 2026', members);
    expect(text).toContain('FN:Pulikkal Boys Dec 2026 Rahul Menon\r\n');
    expect(text).toContain('N:Pulikkal Boys Dec 2026 Rahul Menon;;;;\r\n');
  });

  it('gives the number with +91 and the 10 digits', () => {
    const text = vcardFor('G', members);
    expect(text).toContain('TEL;TYPE=CELL:+919847011223\r\n');
    expect(text).toContain('TEL;TYPE=CELL:+919847011999\r\n');
  });

  it('escapes commas, semicolons, backslashes and new lines in names', () => {
    const bs = String.fromCharCode(92);
    const name = ['A', bs, 'B, C; D', String.fromCharCode(10), 'E'].join('');
    const text = vcardFor('G', [{ name, whatsapp: '9847011223' }]);
    // backslash -> two backslashes; comma and semicolon get a backslash; the line break becomes backslash + n
    const expected = ['FN:G A', bs, bs, 'B', bs, ', C', bs, '; D', bs, 'nE'].join('');
    expect(text).toContain(expected + String.fromCharCode(13, 10));
    expect(text.split(String.fromCharCode(13, 10)).filter((line) => line.startsWith('FN:'))).toHaveLength(1);
  });

  it('keeps a very long name whole and gives the same text for the same input', () => {
    const long = 'Anjali '.repeat(40).trim();
    const text = vcardFor('Pulikkal Girls Dec 2026', [{ name: long, whatsapp: '9847011223' }]);
    expect(text).toContain(`FN:Pulikkal Girls Dec 2026 ${long}\r\n`);
    expect(vcardFor('Pulikkal Girls Dec 2026', [{ name: long, whatsapp: '9847011223' }])).toBe(text);
  });

  it('keeps Malayalam names', () => {
    expect(vcardFor('G', [{ name: 'അനു', whatsapp: '9847011223' }])).toContain('FN:G അനു\r\n');
  });

  it('writes nothing for no members', () => {
    expect(vcardFor('G', [])).toBe('');
  });

  it('names the file after the group and drops characters a file name cannot hold', () => {
    expect(vcardFileName('Pulikkal Boys Dec 2026')).toBe('Pulikkal Boys Dec 2026 contacts.vcf');
    expect(vcardFileName('A/B:C*D')).toBe('ABCD contacts.vcf');
    expect(vcardFileName('///')).toBe('Group contacts.vcf');
  });
});
