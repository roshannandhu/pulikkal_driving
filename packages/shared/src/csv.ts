/**
 * CSV parsing, header matching, and CSV export helpers (docs/04 BR-IMP-01 & BR-IMP-02).
 * Pure functions: no browser or Node-only globals.
 */

export const IMPORT_FIELDS = [
  'name',
  'whatsapp',
  'gender',
  'alt_phone',
  'licence_class',
  'enrol_date',
  'instructor',
  'total_fee',
  'licence_app_no',
  'address',
  'dob',
  'notes',
  'amount_paid',
  'classes_done',
  'learners_passed_on',
  'test_date',
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

const HEADER_SYNONYMS: Record<string, readonly string[]> = {
  alt_phone: ['alt', 'secondary', 'other'],
  amount_paid: ['paid', 'amountpaid'],
  classes_done: ['classesdone', 'completed', 'classes'],
  learners_passed_on: ['learner', 'llpass'],
  test_date: ['test'],
  total_fee: ['totalfee', 'fee'],
  licence_app_no: ['application', 'appno'],
  enrol_date: ['enrol', 'enroll', 'joining', 'admission', 'date'],
  instructor: ['instructor', 'trainer'],
  gender: ['gender', 'sex'],
  licence_class: ['licence', 'license', 'class', 'type'],
  whatsapp: ['whatsapp', 'mobile', 'phone', 'number'],
  name: ['name', 'student'],
  address: ['address'],
  dob: ['dob', 'birth'],
  notes: ['notes', 'note', 'remarks', 'remark'],
};

// Exact priority order specified by docs/04 BR-IMP-02.
const MATCH_ORDER: readonly ImportField[] = [
  'alt_phone',
  'amount_paid',
  'classes_done',
  'learners_passed_on',
  'test_date',
  'total_fee',
  'licence_app_no',
  'enrol_date',
  'instructor',
  'gender',
  'licence_class',
  'whatsapp',
  'name',
  'address',
  'dob',
  'notes',
];

function normalizeHeader(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Parses CSV text with quoted fields, commas and line breaks inside quotes,
 * doubled quotes, CRLF/LF line endings, optional UTF-8 BOM, and skips empty lines.
 */
export function parseCSVText(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      row.push(field);
      field = '';
      if (input[i + 1] === '\n') i += 1;
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) {
    rows.push(row);
  }

  return rows;
}

/**
 * Maps CSV/XLSX header labels to import fields using the exact synonym order of BR-IMP-02.
 */
export function autoMapHeaders(headers: string[]): Record<ImportField, number | null> {
  const result = {} as Record<ImportField, number | null>;
  for (const field of IMPORT_FIELDS) {
    result[field] = null;
  }

  const normalized = headers.map(normalizeHeader);
  const usedCols = new Set<number>();

  for (const field of MATCH_ORDER) {
    const synonyms = HEADER_SYNONYMS[field];
    for (let colIdx = 0; colIdx < normalized.length; colIdx++) {
      if (usedCols.has(colIdx)) continue;
      const h = normalized[colIdx];
      if (!h) continue;
      if (synonyms.some((syn) => h.includes(syn))) {
        result[field] = colIdx;
        usedCols.add(colIdx);
        break;
      }
    }
  }

  return result;
}

function escapeCSVField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

/**
 * Serializes rows to RFC-4180 CSV starting with a UTF-8 BOM (for Excel compatibility).
 */
export function toCSV(rows: string[][]): string {
  const body = rows.map((row) => row.map((cell) => escapeCSVField(cell ?? '')).join(',')).join('\r\n');
  return `\uFEFF${body}`;
}
