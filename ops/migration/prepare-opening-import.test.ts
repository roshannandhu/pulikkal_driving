import { describe, expect, it } from 'vitest';
import { IMPORT_CHUNK_SIZE, prepareOpeningImportCsv } from './prepare-opening-import';

describe('P8-T10 prepareOpeningImportCsv', () => {
  it('reconciles totals, flags duplicates/invalid/overpaid rows, and chunks by 50 rows', () => {
    const csvLines = [
      'Student Name,Mobile,Gender,Date of joining,Total Fee,Amount Paid,Classes done,DOB',
      'Rahul Kumar,+91 98470 11201,M,14/12/2026,9500,4000,10,2001-04-12',
      'Ananya Krishnan,09847011202,F,15-12-2026,9500,9500,25,2002-01-19',
      'Duplicate Phone,9847011201,M,16/12/2026,9500,1000,1,2000-01-01',
      'Bad Phone,12345,M,16/12/2026,9500,0,0,2000-01-01',
      'Overpaid Student,9847011299,F,16/12/2026,5000,6000,0,2000-01-01',
      'Too Many Classes,9847011288,M,16/12/2026,9500,0,30,2000-01-01',
    ];

    const res = prepareOpeningImportCsv(csvLines.join('\n'), {
      branchSlug: 'pulikkal',
      maxClasses: 25,
    });

    expect(res.totals).toEqual({
      branch_slug: 'pulikkal',
      total_data_rows: 6,
      accepted_rows: 2,
      skipped_rows: 4,
      chunk_count: 1,
      sum_total_fee_paise: 1_900_000,
      sum_amount_paid_paise: 1_350_000,
      sum_classes_done: 35,
    });

    expect(res.accepted.map((r) => r.whatsapp)).toEqual(['9847011201', '9847011202']);
    expect(res.skipped).toHaveLength(4);
    expect(res.skipped[0]?.reason).toMatch(/Duplicate mobile/);
    expect(res.skipped[1]?.reason).toMatch(/Invalid 10-digit/);
    expect(res.skipped[2]?.reason).toMatch(/exceeds total fee/);
    expect(res.skipped[3]?.reason).toMatch(/exceeds course total/);
  });

  it('splits > 50 rows cleanly into V-2 chunks of 50', () => {
    const rows = ['Student Name,Mobile,Total Fee,Amount Paid,Classes done'];
    for (let i = 0; i < 105; i += 1) {
      const phone = `98470${String(10000 + i).padStart(5, '0')}`;
      rows.push(`Student ${i + 1},${phone},9500,1000,2`);
    }

    const res = prepareOpeningImportCsv(rows.join('\n'), { branchSlug: 'branch2' });
    expect(res.accepted).toHaveLength(105);
    expect(res.chunks.map((c) => c.length)).toEqual([IMPORT_CHUNK_SIZE, IMPORT_CHUNK_SIZE, 5]);
    expect(res.totals.sum_amount_paid_paise).toBe(105 * 100_000);
    expect(res.totals.sum_classes_done).toBe(210);
  });
});
