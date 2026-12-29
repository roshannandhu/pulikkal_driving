import type { ReportColumn, ReportRow } from '@pulikkal/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob, reportCsvFilename, reportToCsv } from './csv-export';

describe('csv-export (F12-S14)', () => {
  it('starts with a UTF-8 BOM, formats money as 2-decimal rupees with no symbol, and keeps YYYY-MM-DD dates', () => {
    const columns: ReportColumn[] = [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'name', label: 'Student', type: 'text' },
      { key: 'amount_paise', label: 'Amount', type: 'money' },
      { key: 'refund_paise', label: 'Refund', type: 'money' },
    ];
    const rows: ReportRow[] = [
      {
        date: '2026-12-20',
        name: 'Menon, Rahul',
        amount_paise: 500050,
        refund_paise: -100025,
      },
    ];

    const csv = reportToCsv(columns, rows);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toBe('\uFEFFDate,Student,Amount,Refund\r\n2026-12-20,"Menon, Rahul",5000.50,-1000.25');
    expect(csv).not.toContain('₹');
  });

  it('builds the file name using the required pattern', () => {
    expect(reportCsvFilename('pulikkal', 'collections', '2026-12-01', '2026-12-21')).toBe(
      'pulikkal-collections-2026-12-01-to-2026-12-21.csv',
    );
  });
});

describe('downloadBlob', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('saves the file through a link and releases its address only after 30 s', () => {
    vi.useFakeTimers();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(`${this.download} ${this.href}`);
    });

    downloadBlob('a.pdf', new Blob(['x']));
    expect(clicked).toEqual(['a.pdf blob:file']);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(29_999);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoke).toHaveBeenCalledWith('blob:file');
  });
});
