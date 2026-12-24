import { formatDate, todayIST, type ReportKind } from '@pulikkal/shared';
import type { Cell, Row } from 'write-excel-file/browser';
import { reportCsvFilename, type ExportCell, type ReportTable } from './csv-export';

/** The period of an Excel file (docs/09 SCR-REPORTS "Export Excel"). */
export type ExcelPeriod = { mode: 'month'; month: string } | { mode: 'year'; year: number };

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** First and last day of the month or the calendar year, as IST business dates. */
export function excelPeriodBounds(period: ExcelPeriod): { from: string; to: string } {
  if (period.mode === 'year') {
    return { from: `${period.year}-01-01`, to: `${period.year}-12-31` };
  }
  const [y, m] = period.month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${period.month}-01`, to: `${period.month}-${String(last).padStart(2, '0')}` };
}

/** `December 2026`, `Whole year 2026`, or for the `dues` kind `As on 24 Dec 2026`. */
export function excelPeriodLabel(period: ExcelPeriod | null, today = todayIST()): string {
  if (!period) return `As on ${formatDate(today)}`;
  if (period.mode === 'year') return `Whole year ${period.year}`;
  const [y, m] = period.month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** Row 1 of the file. */
export function excelHeading(branchName: string, title: string, periodLabel: string): string {
  return `Pulikkal Motor Driving School — ${branchName} — ${title} — ${periodLabel}`;
}

/** `{slug}-{kind}-{from}-to-{to}.xlsx`, as the CSV name. */
export function reportXlsxFilename(
  slug: string,
  kind: ReportKind,
  from: string | null,
  to: string | null,
): string {
  return reportCsvFilename(slug, kind, from, to).replace(/\.csv$/, '.xlsx');
}

// The `subtle` token of the design system.
const HEADER_FILL = '#F9FAFB';
const MIN_WIDTH = 10;
const MAX_WIDTH = 50;

/** Column widths in characters (docs/09): longest of label and cells plus 2, 10 to 50; money 14 or more; date 12. */
export function excelColumnWidths(table: ReportTable): number[] {
  return table.columns.map((col, i) => {
    if (col.type === 'date') return 12;
    const longest = Math.max(
      table.labels[i].length,
      ...table.rows.map((r) => r[i].text.length),
      table.total ? table.total[i].text.length : 0,
    );
    const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 2));
    return col.type === 'money' ? Math.max(14, width) : width;
  });
}

function toDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  // UTC midnight: the library stores the serial number from UTC, so no time zone moves the day.
  return new Date(Date.UTC(y, m - 1, d));
}

function sheetCell(cell: ExportCell, key: string, bold: boolean): Cell {
  const style = bold ? { fontWeight: 'bold' as const, topBorderStyle: 'thin' as const } : {};
  if (cell.value === null || cell.value === '') {
    return bold ? { value: '', ...style } : null;
  }
  if (cell.type === 'money') return { value: cell.value as number, format: '#,##0.00', ...style };
  if (cell.type === 'number') {
    return { value: cell.value as number, format: key === 'litres' ? '#,##0.###' : '#,##0', ...style };
  }
  if (cell.type === 'date') return { value: toDate(String(cell.value)), format: 'yyyy-mm-dd', ...style };
  return { value: String(cell.value), ...style };
}

/** The sheet data and options of the file (docs/09): heading, labels, rows, total row, widths, frozen rows. */
export function buildXlsxSheet(table: ReportTable, title: string) {
  const keys = table.columns.map((c) => c.key);
  const data: Row[] = [
    [{ value: table.heading, fontWeight: 'bold', fontSize: 14 }],
    table.labels.map((label) => ({ value: label, fontWeight: 'bold', backgroundColor: HEADER_FILL })),
    ...table.rows.map((row) => row.map((cell, i) => sheetCell(cell, keys[i], false))),
    ...(table.total ? [table.total.map((cell, i) => sheetCell(cell, keys[i], true))] : []),
  ];
  const options = {
    sheet: title.slice(0, 31),
    stickyRowsCount: 2,
    columns: excelColumnWidths(table).map((width) => ({ width })),
  };
  return { data, options };
}

/**
 * Writes the table as `.xlsx` bytes (docs/09 SCR-REPORTS "Export Excel").
 * `write-excel-file` is loaded here, by `import()`, so it is a lazy chunk (V-24).
 */
export async function reportTableToXlsx(table: ReportTable, title: string): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const { data, options } = buildXlsxSheet(table, title);
  return writeXlsxFile(data, options).toBlob();
}
