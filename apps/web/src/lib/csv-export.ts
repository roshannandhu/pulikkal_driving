import { toCSV, todayIST, type ReportColumn, type ReportKind, type ReportRow } from '@pulikkal/shared';
import { androidShareBlob, isAndroidApp } from './android';

function paiseToCsvRupees(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const whole = Math.trunc(abs / 100);
  const rem = abs % 100;
  return `${negative ? '-' : ''}${whole}.${String(rem).padStart(2, '0')}`;
}

export interface ExportCell {
  type: ReportColumn['type'];
  /** The value as the CSV file writes it: money in rupees with 2 decimals, dates as YYYY-MM-DD. */
  text: string;
  /** The value as the Excel file writes it: money in rupees (not paise), empty as null. */
  value: string | number | null;
}

export interface ReportTable {
  /** Row 1 of the Excel file only (docs/09 SCR-REPORTS "Export Excel"). */
  heading: string;
  columns: readonly ReportColumn[];
  labels: string[];
  rows: ExportCell[][];
  /** Null when the answer has no totals. */
  total: ExportCell[] | null;
}

function makeCell(col: ReportColumn, val: ReportRow[string] | undefined): ExportCell {
  if (val === null || val === undefined) return { type: col.type, text: '', value: null };
  if (col.type === 'money') {
    const text = paiseToCsvRupees(Number(val));
    return { type: col.type, text, value: Number(text) };
  }
  if (col.type === 'number') {
    return { type: col.type, text: String(val), value: Number(val) };
  }
  return { type: col.type, text: String(val), value: String(val) };
}

/**
 * The one table of cells behind both files (D-111): heading, labels, rows and total row,
 * from `columns`, `rows` and `totals` of an EP-REP-01 answer.
 */
export function buildReportTable(
  columns: readonly ReportColumn[],
  rows: readonly ReportRow[],
  totals: ReportRow | null = null,
  heading = '',
): ReportTable {
  const toCells = (row: ReportRow) => columns.map((col) => makeCell(col, row[col.key]));
  return {
    heading,
    columns,
    labels: columns.map((c) => c.label),
    rows: rows.map(toCells),
    total: totals ? toCells(totals) : null,
  };
}

/**
 * Converts report columns and rows to UTF-8 CSV with BOM (docs/09 SCR-REPORTS).
 * Money columns are exported as rupees with 2 decimals and no currency symbol.
 * Dates stay as YYYY-MM-DD. No heading and no total row: the CSV file does not change (D-111).
 */
export function reportToCsv(columns: readonly ReportColumn[], rows: readonly ReportRow[]): string {
  const table = buildReportTable(columns, rows);
  return toCSV([table.labels, ...table.rows.map((row) => row.map((c) => c.text))]);
}

/**
 * Returns the CSV filename in the exact format {slug}-{kind}-{from}-to-{to}.csv.
 */
export function reportCsvFilename(
  slug: string,
  kind: ReportKind,
  from: string | null,
  to: string | null,
): string {
  const effectiveFrom = from ?? todayIST();
  const effectiveTo = to ?? todayIST();
  return `${slug}-${kind}-${effectiveFrom}-to-${effectiveTo}.csv`;
}

const REVOKE_AFTER_MS = 30_000;

/**
 * Saves a blob under a file name through a temporary link. The address is released after a delay,
 * because a browser (or the Windows app's window) may start reading the file after the click returns.
 */
export function downloadBlob(fileName: string, blob: Blob): Promise<void> | void {
  if (isAndroidApp()) {
    return androidShareBlob(fileName, blob);
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

function downloadText(fileName: string, text: string, type: string): Promise<void> | void {
  return downloadBlob(fileName, new Blob([text], { type }));
}

/**
 * Triggers a browser file download for generated CSV text.
 */
export function downloadCsv(fileName: string, text: string): Promise<void> | void {
  return downloadText(fileName, text, 'text/csv;charset=utf-8');
}

/** Triggers a download of the contacts file of a group (BR-GRP-11, D-096). */
export function downloadVcard(fileName: string, text: string): Promise<void> | void {
  return downloadText(fileName, text, 'text/vcard;charset=utf-8');
}
