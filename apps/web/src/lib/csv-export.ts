import { toCSV, todayIST, type ReportColumn, type ReportKind, type ReportRow } from '@pulikkal/shared';

function paiseToCsvRupees(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const whole = Math.trunc(abs / 100);
  const rem = abs % 100;
  return `${negative ? '-' : ''}${whole}.${String(rem).padStart(2, '0')}`;
}

/**
 * Converts report columns and rows to UTF-8 CSV with BOM (docs/09 SCR-REPORTS).
 * Money columns are exported as rupees with 2 decimals and no currency symbol.
 * Dates stay as YYYY-MM-DD.
 */
export function reportToCsv(columns: readonly ReportColumn[], rows: readonly ReportRow[]): string {
  const header = columns.map((c) => c.label);
  const dataRows = rows.map((row) =>
    columns.map((col) => {
      const val = row[col.key];
      if (val === null || val === undefined) return '';
      if (col.type === 'money') {
        return paiseToCsvRupees(Number(val));
      }
      return String(val);
    }),
  );
  return toCSV([header, ...dataRows]);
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

function downloadText(fileName: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Triggers a browser file download for generated CSV text.
 */
export function downloadCsv(fileName: string, text: string): void {
  downloadText(fileName, text, 'text/csv;charset=utf-8');
}

/** Triggers a download of the contacts file of a group (BR-GRP-11, D-096). */
export function downloadVcard(fileName: string, text: string): void {
  downloadText(fileName, text, 'text/vcard;charset=utf-8');
}
