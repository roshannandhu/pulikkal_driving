import { describe, expect, it } from 'vitest';
import { autoMapHeaders, parseCSVText, toCSV } from './csv';

describe('csv helpers (P2-T06, BR-IMP-01 & BR-IMP-02)', () => {
  it('T-IMP-01 parses quoted commas, CRLF, BOM, and empty lines and maps synonym headers', () => {
    const sample =
      '\uFEFFStudent Name, Mobile, Amount Paid, Total Fee, Test Date, Date of joining, Classes done\r\n' +
      '"Menon, Ananya",9847011223,5000,10000,2026-12-27,2026-12-01,12\r\n' +
      '\r\n' +
      '"O""Brien, Sam",9847099887,0,9500,,2026-12-05,0\r\n';

    const rows = parseCSVText(sample);
    expect(rows).toHaveLength(3);
    expect(rows[1][0]).toBe('Menon, Ananya');
    expect(rows[2][0]).toBe('O"Brien, Sam');

    const map = autoMapHeaders(rows[0]);
    expect(map.name).toBe(0);
    expect(map.whatsapp).toBe(1);
    expect(map.amount_paid).toBe(2);
    expect(map.total_fee).toBe(3);
    expect(map.test_date).toBe(4);
    expect(map.enrol_date).toBe(5);
    expect(map.classes_done).toBe(6);
  });

  it('round-trips rows through toCSV with UTF-8 BOM and parseCSVText', () => {
    const input = [
      ['Name', 'Address', 'Notes'],
      ['Rahul Kumar', 'Line 1,\nLine 2', 'Said "hi"'],
    ];
    const csv = toCSV(input);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(parseCSVText(csv)).toEqual(input);
  });
});
