import { parseCSVText } from '@pulikkal/shared';

export interface ParsedImportFile {
  headers: string[];
  rows: string[][];
}

const MAX_IMPORT_ROWS = 2000;

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
    reader.readAsText(file);
  });
}

function cellToString(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? '' : cell.toISOString().slice(0, 10);
  }
  return String(cell).trim();
}

/**
 * Reads a chosen .csv or .xlsx file into header and row arrays (docs/09 SCR-BULK-IMPORT).
 * Dynamically imports read-excel-file/browser only when an .xlsx file is chosen so it stays
 * out of the initial JS bundle.
 */
export async function readImportFile(file: File): Promise<ParsedImportFile> {
  const lowerName = file.name.toLowerCase();
  let allRows: string[][];

  if (lowerName.endsWith('.csv')) {
    const text = await readFileAsText(file);
    allRows = parseCSVText(text);
  } else if (lowerName.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    const rawRows = await readSheet(file);
    allRows = rawRows
      .map((row) => row.map(cellToString))
      .filter((row) => row.some((cell) => cell.length > 0));
  } else {
    throw new Error('Choose a .csv or .xlsx file.');
  }

  if (allRows.length < 2) {
    throw new Error('The file has no rows under the heading row.');
  }

  const headers = allRows[0].map((h) => h.trim());
  const rows = allRows.slice(1);

  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error('The file has more than 2,000 rows. Split it into smaller files.');
  }

  return { headers, rows };
}
