/**
 * P8-T10 / BR-IMP-07 Opening-Mode Migration Helper.
 * Parses the school's existing student CSV, normalises fields, checks per-row opening rules
 * (fee, paid, classes done), builds 50-row idempotent import chunks (V-2), and calculates
 * branch totals so the owner can reconcile against the original Excel sheet before go-live.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { autoMapHeaders, parseCSVText, toCSV, type ImportField } from '../../packages/shared/src/csv';
import { cleanIndianPhone, isValidIndianPhone } from '../../packages/shared/src/phone';

export const IMPORT_CHUNK_SIZE = 50; // Settled by V-2 in P2-T07

export interface PreparedOpeningRow {
  row_no: number;
  name: string;
  whatsapp: string;
  gender?: string;
  alt_phone?: string;
  licence_class?: string;
  enrol_date?: string;
  instructor?: string;
  total_fee?: string;
  amount_paid?: string;
  classes_done?: string;
  learners_passed_on?: string;
  test_date?: string;
  licence_app_no?: string;
  address?: string;
  dob?: string;
  notes?: string;
}

export interface SkippedOpeningRow {
  row_no: number;
  name: string;
  whatsapp: string;
  reason: string;
}

export interface OpeningTotalsSummary {
  branch_slug: string;
  total_data_rows: number;
  accepted_rows: number;
  skipped_rows: number;
  chunk_count: number;
  sum_total_fee_paise: number;
  sum_amount_paid_paise: number;
  sum_classes_done: number;
}

export interface PrepareOpeningImportResult {
  headers: string[];
  mapping: Record<ImportField, number | null>;
  accepted: PreparedOpeningRow[];
  chunks: PreparedOpeningRow[][];
  skipped: SkippedOpeningRow[];
  totals: OpeningTotalsSummary;
}

function parseRupeesToPaise(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return 0;
  const cleaned = raw.replace(/[₹,\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

function parseNonNegativeInt(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return 0;
  const cleaned = raw.trim();
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

export function prepareOpeningImportCsv(
  csvText: string,
  options: { branchSlug: string; defaultFeePaise?: number; maxClasses?: number },
): PrepareOpeningImportResult {
  const matrix = parseCSVText(csvText);
  if (matrix.length === 0) {
    throw new Error('CSV file has no header row or data.');
  }

  const headers = matrix[0] ?? [];
  const dataRows = matrix.slice(1);
  if (dataRows.length > 2000) {
    throw new Error(`Sheet has ${dataRows.length} rows (maximum allowed is 2,000 per BR-IMP-01).`);
  }

  const mapping = autoMapHeaders(headers);
  const cell = (row: string[], field: ImportField): string => {
    const col = mapping[field];
    return col !== null && col !== undefined ? (row[col] ?? '').trim() : '';
  };

  const accepted: PreparedOpeningRow[] = [];
  const skipped: SkippedOpeningRow[] = [];
  const seenPhones = new Set<string>();

  let sumFeePaise = 0;
  let sumPaidPaise = 0;
  let sumClassesDone = 0;

  for (let i = 0; i < dataRows.length; i += 1) {
    const rowNo = i + 2; // 1-based header = row 1, first data row = row 2
    const raw = dataRows[i];
    const name = cell(raw, 'name');
    const rawPhone = cell(raw, 'whatsapp');
    const cleanPhone = cleanIndianPhone(rawPhone);

    if (name.length < 2) {
      skipped.push({ row_no: rowNo, name, whatsapp: rawPhone, reason: 'Name is missing or shorter than 2 chars' });
      continue;
    }

    if (!isValidIndianPhone(rawPhone)) {
      skipped.push({ row_no: rowNo, name, whatsapp: rawPhone, reason: 'Invalid 10-digit Indian mobile number' });
      continue;
    }

    if (seenPhones.has(cleanPhone)) {
      skipped.push({
        row_no: rowNo,
        name,
        whatsapp: cleanPhone,
        reason: 'Duplicate mobile number earlier in the sheet',
      });
      continue;
    }

    const totalFeeRaw = cell(raw, 'total_fee');
    const feePaise =
      totalFeeRaw !== '' ? parseRupeesToPaise(totalFeeRaw) : (options.defaultFeePaise ?? 0);
    if (feePaise === null || feePaise < 0) {
      skipped.push({ row_no: rowNo, name, whatsapp: cleanPhone, reason: `Invalid total fee "${totalFeeRaw}"` });
      continue;
    }

    const paidRaw = cell(raw, 'amount_paid');
    const paidPaise = parseRupeesToPaise(paidRaw);
    if (paidPaise === null || paidPaise < 0) {
      skipped.push({ row_no: rowNo, name, whatsapp: cleanPhone, reason: `Invalid amount paid "${paidRaw}"` });
      continue;
    }

    if (paidPaise > feePaise && (totalFeeRaw !== '' || options.defaultFeePaise !== undefined)) {
      skipped.push({
        row_no: rowNo,
        name,
        whatsapp: cleanPhone,
        reason: `Amount paid (${paidPaise / 100}) exceeds total fee (${feePaise / 100})`,
      });
      continue;
    }

    const classesRaw = cell(raw, 'classes_done');
    const classesDone = parseNonNegativeInt(classesRaw);
    if (classesDone === null) {
      skipped.push({ row_no: rowNo, name, whatsapp: cleanPhone, reason: `Invalid classes done "${classesRaw}"` });
      continue;
    }
    if (options.maxClasses !== undefined && classesDone > options.maxClasses) {
      skipped.push({
        row_no: rowNo,
        name,
        whatsapp: cleanPhone,
        reason: `Classes done (${classesDone}) exceeds course total (${options.maxClasses})`,
      });
      continue;
    }

    seenPhones.add(cleanPhone);
    sumFeePaise += feePaise;
    sumPaidPaise += paidPaise;
    sumClassesDone += classesDone;

    const prepared: PreparedOpeningRow = {
      row_no: rowNo,
      name,
      whatsapp: cleanPhone,
    };
    for (const optionalField of [
      'gender',
      'alt_phone',
      'licence_class',
      'enrol_date',
      'instructor',
      'total_fee',
      'amount_paid',
      'classes_done',
      'learners_passed_on',
      'test_date',
      'licence_app_no',
      'address',
      'dob',
      'notes',
    ] as const) {
      const val = cell(raw, optionalField);
      if (val !== '') {
        prepared[optionalField] = val;
      }
    }
    accepted.push(prepared);
  }

  const chunks: PreparedOpeningRow[][] = [];
  for (let start = 0; start < accepted.length; start += IMPORT_CHUNK_SIZE) {
    chunks.push(accepted.slice(start, start + IMPORT_CHUNK_SIZE));
  }

  return {
    headers,
    mapping,
    accepted,
    chunks,
    skipped,
    totals: {
      branch_slug: options.branchSlug,
      total_data_rows: dataRows.length,
      accepted_rows: accepted.length,
      skipped_rows: skipped.length,
      chunk_count: chunks.length,
      sum_total_fee_paise: sumFeePaise,
      sum_amount_paid_paise: sumPaidPaise,
      sum_classes_done: sumClassesDone,
    },
  };
}

function runCli(): void {
  const args = process.argv.slice(2);
  let inputFile = '';
  let branchSlug = 'pulikkal';
  let outDir = '';
  let defaultFeePaise: number | undefined;
  let maxClasses: number | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const cur = args[i];
    if (cur === '--input' && args[i + 1]) inputFile = args[++i];
    else if (cur === '--branch' && args[i + 1]) branchSlug = args[++i];
    else if (cur === '--out' && args[i + 1]) outDir = args[++i];
    else if (cur === '--default-fee-paise' && args[i + 1]) defaultFeePaise = Number(args[++i]);
    else if (cur === '--max-classes' && args[i + 1]) maxClasses = Number(args[++i]);
  }

  if (!inputFile) {
    console.error(
      'Usage: node ops/migration/prepare-opening-import.ts --input <sheet.csv> --branch <pulikkal|branch2> [--out <dir>]',
    );
    process.exit(1);
  }

  const csvText = fs.readFileSync(inputFile, 'utf8');
  const result = prepareOpeningImportCsv(csvText, { branchSlug, defaultFeePaise, maxClasses });
  const targetDir = outDir || path.join(path.dirname(inputFile), `${branchSlug}-opening-out`);
  fs.mkdirSync(targetDir, { recursive: true });

  fs.writeFileSync(
    path.join(targetDir, 'cleaned-chunks.json'),
    JSON.stringify({ branch: branchSlug, mode: 'opening', chunks: result.chunks }, null, 2),
  );
  fs.writeFileSync(path.join(targetDir, 'totals-report.json'), JSON.stringify(result.totals, null, 2));
  fs.writeFileSync(
    path.join(targetDir, 'skipped.csv'),
    toCSV([
      ['row_no', 'name', 'whatsapp', 'reason'],
      ...result.skipped.map((s) => [String(s.row_no), s.name, s.whatsapp, s.reason]),
    ]),
  );

  console.log(JSON.stringify(result.totals, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}
