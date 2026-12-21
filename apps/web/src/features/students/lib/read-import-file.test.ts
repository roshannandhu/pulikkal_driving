import { describe, expect, it } from 'vitest';
import { readImportFile } from './read-import-file';

describe('readImportFile (P2-T06)', () => {
  it('parses a CSV file into headers and data rows', async () => {
    const csv = 'Name,WhatsApp,Gender\nAarav Nair,9847011201,male\nRahul Menon,9847011202,male\n';
    const file = new File([csv], 'students.csv', { type: 'text/csv' });
    const parsed = await readImportFile(file);
    expect(parsed.headers).toEqual(['Name', 'WhatsApp', 'Gender']);
    expect(parsed.rows).toEqual([
      ['Aarav Nair', '9847011201', 'male'],
      ['Rahul Menon', '9847011202', 'male'],
    ]);
  });

  it('refuses a file with more than 2,000 rows', async () => {
    const lines = ['Name,WhatsApp'];
    for (let i = 1; i <= 2001; i += 1) {
      lines.push(`Student ${i},98470${String(i).padStart(5, '0')}`);
    }
    const file = new File([lines.join('\n')], 'big.csv', { type: 'text/csv' });
    await expect(readImportFile(file)).rejects.toThrow(
      'The file has more than 2,000 rows. Split it into smaller files.',
    );
  });

  it('refuses an unsupported file type', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(readImportFile(file)).rejects.toThrow('Choose a .csv or .xlsx file.');
  });

  it('refuses a header-only CSV file', async () => {
    const file = new File(['Name,WhatsApp\n'], 'empty.csv', { type: 'text/csv' });
    await expect(readImportFile(file)).rejects.toThrow(
      'The file has no rows under the heading row.',
    );
  });
});
