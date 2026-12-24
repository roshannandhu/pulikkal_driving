import type { ReportColumn, ReportKind, ReportRow } from '@pulikkal/shared';
import readXlsxFile from 'read-excel-file/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { buildReportTable, reportToCsv } from './csv-export';
import {
  buildXlsxSheet,
  excelColumnWidths,
  excelHeading,
  excelPeriodBounds,
  excelPeriodLabel,
  reportTableToXlsx,
  reportXlsxFilename,
} from './xlsx-export';

const COLUMNS: ReportColumn[] = [
  { key: 'date', label: 'Date', type: 'date' },
  { key: 'name', label: 'Name', type: 'text' },
  { key: 'amount_paise', label: 'Amount', type: 'money' },
  { key: 'km', label: 'Km', type: 'number' },
  { key: 'litres', label: 'Litres', type: 'number' },
];
const ROWS: ReportRow[] = [
  { date: '2026-12-05', name: 'Rent', amount_paise: 123456, km: 1200, litres: 40.5 },
  { date: '2027-01-01', name: 'Petrol', amount_paise: 5, km: 3, litres: 0.25 },
  { date: '2026-12-20', name: 'Tyres', amount_paise: 0, km: null, litres: null },
];
const TOTALS: ReportRow = { date: null, name: 'Total', amount_paise: 123461, km: 1203, litres: 40.75 };
const HEADING = excelHeading('Pulikkal', 'Expenses', 'December 2026');

/** jsdom's Blob has no `arrayBuffer()`, so the written bytes are read back through a FileReader. */
async function read(blob: Blob) {
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  return readXlsxFile(bytes);
}

const originalTz = process.env.TZ;
afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe('xlsx-export (F24-S03)', () => {
  it('T-XLS-01 writes one worksheet with the heading, the labels, the rows and the total row', async () => {
    const table = buildReportTable(COLUMNS, ROWS, TOTALS, HEADING);
    const sheets = await read(await reportTableToXlsx(table, 'Expenses'));
    expect(sheets).toHaveLength(1);
    expect(sheets[0].sheet).toBe('Expenses');
    const data = sheets[0].data;
    expect(data[0][0]).toBe(
      'Pulikkal Motor Driving School — Pulikkal — Expenses — December 2026',
    );
    expect(data[1]).toEqual(['Date', 'Name', 'Amount', 'Km', 'Litres']);
    expect(data[2][1]).toBe('Rent');
    expect(data[3][1]).toBe('Petrol');
    expect(data[4][1]).toBe('Tyres');
    expect(data[5][1]).toBe('Total');
    expect(data).toHaveLength(6);

    const { options } = buildXlsxSheet(table, 'Expenses');
    expect(options.stickyRowsCount).toBe(2);
    expect(buildXlsxSheet(table, 'x'.repeat(40)).options.sheet).toHaveLength(31);
  });

  it('T-XLS-02 writes money as rupee numbers with a number format, never text', async () => {
    const columns: ReportColumn[] = [{ key: 'm', label: 'Amount', type: 'money' }];
    const rows: ReportRow[] = [{ m: 123456 }, { m: 5 }, { m: null }, { m: 0 }, { m: -250 }];
    const table = buildReportTable(columns, rows, null, 'H');
    const data = (await read(await reportTableToXlsx(table, 'Money')))[0].data;
    expect(data.slice(2).map((r) => r[0])).toEqual([1234.56, 0.05, null, 0, -2.5]);

    const sheet = buildXlsxSheet(buildReportTable(COLUMNS, ROWS, null, 'H'), 'T').data;
    expect(sheet[2][2]).toMatchObject({ value: 1234.56, format: '#,##0.00' });
    expect(sheet[2][3]).toMatchObject({ value: 1200, format: '#,##0' });
    expect(sheet[2][4]).toMatchObject({ value: 40.5, format: '#,##0.###' });
    expect(sheet[4][3]).toBeNull();
  });

  it.each(['UTC', 'Asia/Kolkata', 'America/Los_Angeles'])(
    'T-XLS-03 keeps real date cells on the business day in %s',
    async (tz) => {
      process.env.TZ = tz;
      const columns: ReportColumn[] = [{ key: 'd', label: 'Date', type: 'date' }];
      const table = buildReportTable(columns, [{ d: '2026-12-05' }, { d: '2027-01-01' }], null, 'H');
      const data = (await read(await reportTableToXlsx(table, 'Dates')))[0].data;
      const cells = data.slice(2).map((r) => r[0]);
      for (const cell of cells) expect(cell).toBeInstanceOf(Date);
      expect(cells.map((c) => (c as Date).toISOString().slice(0, 10))).toEqual([
        '2026-12-05',
        '2027-01-01',
      ]);
      expect(buildXlsxSheet(table, 'T').data[2][0]).toMatchObject({ format: 'yyyy-mm-dd' });
    },
  );

  it('T-XLS-04 sets the column widths of docs/09', () => {
    const columns: ReportColumn[] = [
      { key: 'note', label: 'Note', type: 'text' },
      { key: 'short', label: 'S', type: 'text' },
      { key: 'm', label: 'Amt', type: 'money' },
      { key: 'd', label: 'Date', type: 'date' },
      { key: 'long_label', label: 'A fairly long label here', type: 'number' },
    ];
    const rows: ReportRow[] = [{ note: 'n'.repeat(80), short: 'ab', m: 100, d: '2026-12-01', long_label: 1 }];
    const table = buildReportTable(columns, rows, null, 'H');
    expect(excelColumnWidths(table)).toEqual([50, 10, 14, 12, 'A fairly long label here'.length + 2]);
    expect(buildXlsxSheet(table, 'T').options.columns.map((c) => c.width)).toEqual(
      excelColumnWidths(table),
    );
  });

  it('T-XLS-05 writes the total row from totals, bold, as numbers, and none when totals is null', async () => {
    const withTotals = buildReportTable(COLUMNS, ROWS, TOTALS, HEADING);
    const sheet = buildXlsxSheet(withTotals, 'T').data;
    expect(sheet).toHaveLength(6);
    expect(sheet[5][1]).toMatchObject({ value: 'Total', fontWeight: 'bold', topBorderStyle: 'thin' });
    expect(sheet[5][2]).toMatchObject({ value: 1234.61, fontWeight: 'bold', topBorderStyle: 'thin' });
    expect(sheet[5][3]).toMatchObject({ value: 1203 });
    const data = (await read(await reportTableToXlsx(withTotals, 'T')))[0].data;
    expect(data[5].slice(1)).toEqual(['Total', 1234.61, 1203, 40.75]);

    const without = buildReportTable(COLUMNS, ROWS, null, HEADING);
    expect(buildXlsxSheet(without, 'T').data).toHaveLength(5);
    expect((await read(await reportTableToXlsx(without, 'T')))[0].data).toHaveLength(5);
  });

  it('T-XLS-06 builds the file name, the period bounds and the period label', () => {
    expect(reportXlsxFilename('pulikkal', 'expenses', '2026-12-01', '2026-12-31')).toBe(
      'pulikkal-expenses-2026-12-01-to-2026-12-31.xlsx',
    );
    expect(excelPeriodBounds({ mode: 'month', month: '2026-12' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(excelPeriodBounds({ mode: 'year', year: 2026 })).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(excelPeriodBounds({ mode: 'month', month: '2028-02' }).to).toBe('2028-02-29');
    expect(excelPeriodBounds({ mode: 'month', month: '2027-02' }).to).toBe('2027-02-28');
    expect(excelPeriodLabel({ mode: 'month', month: '2026-12' })).toBe('December 2026');
    expect(excelPeriodLabel({ mode: 'year', year: 2026 })).toBe('Whole year 2026');
    expect(excelPeriodLabel(null, '2026-12-24')).toBe('As on 24 Dec 2026');
    // dues: no dates, the same name as the CSV (today in both)
    expect(reportXlsxFilename('pulikkal', 'dues', null, null).replace('.xlsx', '')).toMatch(
      /^pulikkal-dues-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}$/,
    );
  });

  it('T-XLS-07 keeps the CSV as it was and makes every Excel cell equal to the CSV cell', async () => {
    const kinds: { kind: ReportKind; columns: ReportColumn[]; rows: ReportRow[] }[] = [
      { kind: 'collections', columns: COLUMNS, rows: ROWS },
      {
        kind: 'petrol',
        columns: [
          { key: 'vehicle', label: 'Vehicle', type: 'text' },
          { key: 'litres', label: 'Litres', type: 'number' },
          { key: 'fuel_paise', label: 'Amount', type: 'money' },
          { key: 'cost_per_km_paise', label: 'Cost per km', type: 'money' },
        ],
        rows: [{ vehicle: 'KL10, "A"', litres: 20.5, fuel_paise: 205000, cost_per_km_paise: null }],
      },
    ];
    // The sample of the CSV as it was before D-111 (no heading, no total row).
    expect(reportToCsv(COLUMNS, ROWS)).toBe(
      '﻿Date,Name,Amount,Km,Litres\r\n' +
        '2026-12-05,Rent,1234.56,1200,40.5\r\n' +
        '2027-01-01,Petrol,0.05,3,0.25\r\n' +
        '2026-12-20,Tyres,0.00,,',
    );
    for (const { columns, rows } of kinds) {
      const table = buildReportTable(columns, rows, null, 'H');
      const sheet = (await read(await reportTableToXlsx(table, 'T')))[0].data.slice(2);
      rows.forEach((_, r) => {
        columns.forEach((col, c) => {
          const csv = table.rows[r][c].text;
          const cell = sheet[r][c];
          if (cell === null) expect(csv).toBe('');
          else if (cell instanceof Date) expect(cell.toISOString().slice(0, 10)).toBe(csv);
          else if (col.type === 'money') expect((cell as number).toFixed(2)).toBe(csv);
          else expect(String(cell)).toBe(csv);
        });
      });
    }
  });
});
