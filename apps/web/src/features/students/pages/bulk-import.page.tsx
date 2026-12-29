import {
  autoMapHeaders,
  toCSV,
  type BulkValidateResponse,
  type ImportRow,
  type ImportRowStatus,
  type StudentCategory,
  DEFAULT_STUDENT_CATEGORY,
  STUDENT_CATEGORIES,
  studentCategoryLabel,
} from '@pulikkal/shared';
import { Download, UploadCloud } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { Button, ButtonGroup } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { Dropzone } from '../../../components/ui/Dropzone';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Stepper } from '../../../components/ui/Stepper';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useIsOffline } from '../../../lib/app-status';
import { BackButton, usePageLeaveBlocker } from '../../../lib/back-navigation';
import { downloadBlob } from '../../../lib/csv-export';
import { createIdempotencyKey } from '../../../lib/idempotency';
import { useWaEstimate } from '../../whatsapp/api';
import { formatEstimateDuration, formatEstimateFinishTime } from '../../whatsapp/labels';
import { useCommitImport, useValidateImport } from '../api';
import { readImportFile } from '../lib/read-import-file';

interface ImportFieldDef {
  key: Exclude<keyof ImportRow, 'row_no'>;
  label: string;
  required?: boolean;
  openingOnly?: boolean;
}

const IMPORT_FIELDS: ImportFieldDef[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'whatsapp', label: 'WhatsApp number', required: true },
  { key: 'gender', label: 'Gender' },
  { key: 'licence_class', label: 'Licence class' },
  { key: 'enrol_date', label: 'Enrolment date' },
  { key: 'instructor', label: 'Instructor' },
  { key: 'total_fee', label: 'Total fee' },
  { key: 'alt_phone', label: 'Alternative phone' },
  { key: 'dob', label: 'Date of birth' },
  { key: 'licence_app_no', label: 'Licence application no.' },
  { key: 'address', label: 'Address' },
  { key: 'notes', label: 'Notes' },
  { key: 'amount_paid', label: 'Amount paid', openingOnly: true },
  { key: 'classes_done', label: 'Classes done', openingOnly: true },
  { key: 'learners_passed_on', label: "Learner's passed on", openingOnly: true },
  { key: 'test_date', label: 'Test date', openingOnly: true },
];

const STATUS_BADGE_TONE: Record<ImportRowStatus, 'success' | 'warning' | 'info' | 'danger'> = {
  valid: 'success',
  warning: 'warning',
  duplicate: 'info',
  invalid: 'danger',
};

const VALIDATE_CHUNK_SIZE = 200;
const COMMIT_CHUNK_SIZE = 50;
const RETRY_DELAYS_MS = [2000, 5000, 10000];

function downloadCsv(fileName: string, rows: string[][]): Promise<void> {
  const csv = toCSV(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  return Promise.resolve(downloadBlob(fileName, blob));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface BulkImportPageProps {
  /** Override retry delays in tests so retry/resume flows finish immediately. */
  retryDelaysMs?: number[];
}

/**
 * SCR-BULK-IMPORT (docs/09 §5): 4-step student spreadsheet import.
 */
export function BulkImportPage({ retryDelaysMs = RETRY_DELAYS_MS }: BulkImportPageProps = {}) {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const isOffline = useIsOffline();
  const isPhone = useIsPhone();
  const validateMutation = useValidateImport(slug);
  const commitMutation = useCommitImport(slug);

  const [step, setStep] = useState(0); // 0 File, 1 Columns, 2 Check, 3 Import
  const [category, setCategory] = useState<StudentCategory>(DEFAULT_STUDENT_CATEGORY);
  const [opening, setOpening] = useState(false);

  // Step 1
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [readingFile, setReadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // Step 2
  const [mapping, setMapping] = useState<Record<string, number | null>>({});

  // Step 3
  const [validating, setValidating] = useState(false);
  const [validatedCount, setValidatedCount] = useState(0);
  const [validateStopped, setValidateStopped] = useState(false);
  const [validateResults, setValidateResults] = useState<BulkValidateResponse['rows']>([]);
  const [statusFilter, setStatusFilter] = useState<ImportRowStatus | 'all'>('all');
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [sendWelcome, setSendWelcome] = useState(true);
  const validateIndexRef = useRef(0);

  // Step 4
  const [importUid, setImportUid] = useState('');
  const [importing, setImporting] = useState(false);
  const [importPaused, setImportPaused] = useState(false);
  const [importDone, setImportDone] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  const [queuedCount, setQueuedCount] = useState(0);
  const [skippedRows, setSkippedRows] = useState<{ row_no: number; reason: string }[]>([]);
  const [currentChunk, setCurrentChunk] = useState(0);
  const [totalChunks, setTotalChunks] = useState(0);
  const commitIndexRef = useRef(0);
  const commitRowsRef = useRef<ImportRow[]>([]);

  const visibleFields = useMemo(
    () => IMPORT_FIELDS.filter((f) => (f.openingOnly ? opening : true)),
    [opening],
  );

  // Warn before closing tab while importing
  useEffect(() => {
    if (!importing) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'The import is still running. Leave this page?';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [importing]);

  const blocker = usePageLeaveBlocker(importing);

  function handleDownloadTemplate() {
    const baseCols = [
      'Name',
      'WhatsApp',
      'Gender',
      'Licence Class',
      'Enrol Date',
      'Total Fee',
      'Alt Phone',
      'DOB',
      'Licence App No',
      'Address',
      'Notes',
    ];
    const openingCols = ['Amount Paid', 'Classes Done', 'Learners Passed On', 'Test Date'];
    const cols = opening ? [...baseCols, ...openingCols] : baseCols;
    void downloadCsv('students-import-template.csv', [cols])
      .then(() => {
        toast.success('Template downloaded.');
      })
      .catch(() => {
        toast.error('Could not open the file. Try again.');
      });
  }

  async function handleFileSelect(file: File) {
    setFileError(null);
    setReadingFile(true);
    try {
      const parsed = await readImportFile(file);
      setFileName(file.name);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoMapHeaders(parsed.headers));
    } catch (err) {
      setFileName('');
      setHeaders([]);
      setRawRows([]);
      setFileError(err instanceof Error ? err.message : 'Could not read the file.');
    } finally {
      setReadingFile(false);
    }
  }

  const nameMapped = mapping.name !== undefined && mapping.name !== null;
  const whatsappMapped = mapping.whatsapp !== undefined && mapping.whatsapp !== null;
  const canProceedColumns = nameMapped && whatsappMapped;

  function buildImportRows(): ImportRow[] {
    return rawRows.map((cells, idx) => {
      const row: ImportRow = {
        row_no: idx + 1,
        name: mapping.name != null ? (cells[mapping.name] ?? '') : '',
        whatsapp: mapping.whatsapp != null ? (cells[mapping.whatsapp] ?? '') : '',
      };
      for (const f of visibleFields) {
        if (f.key === 'name' || f.key === 'whatsapp') continue;
        const colIdx = mapping[f.key];
        if (colIdx !== undefined && colIdx !== null) {
          const val = cells[colIdx];
          if (val !== undefined && val !== '') {
            row[f.key] = val;
          }
        }
      }
      return row;
    });
  }

  async function runValidation(fromIndex: number, accumulated: BulkValidateResponse['rows']) {
    const allRows = buildImportRows();
    setValidating(true);
    setValidateStopped(false);

    let cursor = fromIndex;
    const collected = [...accumulated];

    while (cursor < allRows.length) {
      const chunk = allRows.slice(cursor, cursor + VALIDATE_CHUNK_SIZE);
      let succeeded = false;
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
        try {
          const res = await validateMutation.mutateAsync({
            category,
            opening,
            rows: chunk,
          });
          collected.push(...res.rows);
          setValidateResults([...collected]);
          cursor += chunk.length;
          validateIndexRef.current = cursor;
          setValidatedCount(cursor);
          succeeded = true;
          break;
        } catch {
          if (attempt < retryDelaysMs.length) {
            await sleep(retryDelaysMs[attempt]);
          }
        }
      }
      if (!succeeded) {
        setValidating(false);
        setValidateStopped(true);
        return;
      }
    }

    setValidating(false);
  }

  function handleStartCheck() {
    setStep(2);
    setValidateResults([]);
    setValidatedCount(0);
    validateIndexRef.current = 0;
    setStatusFilter('all');
    void runValidation(0, []);
  }

  const summary = useMemo(() => {
    const s = { valid: 0, warning: 0, duplicate: 0, invalid: 0 };
    for (const r of validateResults) s[r.status] += 1;
    return s;
  }, [validateResults]);

  const rowsToImport = useMemo(() => {
    return validateResults
      .filter((r) => {
        if (r.status === 'valid' || r.status === 'warning') return true;
        if (r.status === 'duplicate' && includeDuplicates) return true;
        return false;
      })
      .map((r) => r.normalised);
  }, [validateResults, includeDuplicates]);

  const estimateQuery = useWaEstimate(
    slug,
    rowsToImport.length,
    step === 2 && !opening && sendWelcome && rowsToImport.length > 0,
  );

  const filteredResults = useMemo(() => {
    if (statusFilter === 'all') return validateResults;
    return validateResults.filter((r) => r.status === statusFilter);
  }, [validateResults, statusFilter]);

  async function runCommit(uid: string, startIndex: number) {
    const rows = commitRowsRef.current;
    const chunksTotal = Math.max(1, Math.ceil(rows.length / COMMIT_CHUNK_SIZE));
    setTotalChunks(chunksTotal);
    setImporting(true);
    setImportPaused(false);

    let cursor = startIndex;
    while (cursor < rows.length) {
      const chunkNum = Math.floor(cursor / COMMIT_CHUNK_SIZE) + 1;
      setCurrentChunk(chunkNum);
      const chunk = rows.slice(cursor, cursor + COMMIT_CHUNK_SIZE);

      let succeeded = false;
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
        try {
          const res = await commitMutation.mutateAsync({
            import_uid: uid,
            file_name: fileName || 'import.csv',
            category,
            opening,
            send_welcome: opening ? false : sendWelcome,
            include_duplicates: includeDuplicates,
            total_rows: rows.length,
            rows: chunk,
          });
          setImportedCount((c) => c + res.imported);
          setQueuedCount((q) => q + res.queued);
          if (res.skipped.length > 0) {
            setSkippedRows((prev) => [...prev, ...res.skipped]);
          }
          cursor += chunk.length;
          commitIndexRef.current = cursor;
          succeeded = true;
          break;
        } catch {
          if (attempt < retryDelaysMs.length) {
            await sleep(retryDelaysMs[attempt]);
          }
        }
      }
      if (!succeeded) {
        setImporting(false);
        setImportPaused(true);
        return;
      }
    }

    setImporting(false);
    setImportDone(true);
  }

  function handleStartImport() {
    const uid = createIdempotencyKey();
    setImportUid(uid);
    commitRowsRef.current = rowsToImport;
    commitIndexRef.current = 0;
    setImportedCount(0);
    setQueuedCount(0);
    setSkippedRows([]);
    setImportDone(false);
    setImportPaused(false);
    setStep(3);
    void runCommit(uid, 0);
  }

  function resetAll() {
    setStep(0);
    setFileName('');
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setValidateResults([]);
    setValidatedCount(0);
    setImportDone(false);
    setImportPaused(false);
    setImportedCount(0);
    setQueuedCount(0);
    setSkippedRows([]);
    setFileError(null);
  }

  const checkColumns: DataTableColumn<BulkValidateResponse['rows'][number]>[] = [
    {
      id: 'row',
      header: 'Row',
      cardRole: 'meta',
      cell: (r) => <span className="tabular text-text-muted">{r.row_no}</span>,
    },
    {
      id: 'name',
      header: 'Name',
      cardRole: 'title',
      cell: (r) => <span className="font-semibold text-text">{r.normalised.name || '—'}</span>,
    },
    {
      id: 'whatsapp',
      header: 'WhatsApp',
      cardRole: 'subtitle',
      cell: (r) => <span className="tabular text-text">{r.normalised.whatsapp || '—'}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      cardRole: 'badge',
      cell: (r) => (
        <Badge tone={STATUS_BADGE_TONE[r.status]}>
          {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
        </Badge>
      ),
    },
    {
      id: 'notes',
      header: 'Notes',
      cardRole: 'meta',
      cell: (r) => (
        <span className="text-[13px] text-text-secondary">
          {r.messages.length > 0 ? r.messages.join(' ') : '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <BackButton fallback={`/b/${slug}/students`} fallbackLabel="Back to students" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Import students
        </h1>
      </div>

      <Stepper
        currentIndex={step}
        steps={[
          { id: 'file', label: 'File' },
          { id: 'columns', label: 'Columns' },
          { id: 'check', label: 'Check' },
          { id: 'import', label: 'Import' },
        ]}
      />

      {/* Step 1: File */}
      {step === 0 && (
        <Card>
          <CardHeader>
            <CardTitle as="h2">Choose your file</CardTitle>
          </CardHeader>
          <CardBody className="space-y-5">
            <div className="space-y-2">
              <span className="block text-[13px] font-semibold text-text">Type of every row</span>
              {isPhone ? (
                <Select
                  label="Type"
                  value={category}
                  onChange={(v) => setCategory(v as StudentCategory)}
                  options={STUDENT_CATEGORIES.map((c) => ({ value: c, label: studentCategoryLabel(c) }))}
                />
              ) : (
                <SegmentedControl
                  aria-label="Type"
                  value={category}
                  onChange={(v) => setCategory(v as StudentCategory)}
                  options={STUDENT_CATEGORIES.map((c) => ({ value: c, label: studentCategoryLabel(c) }))}
                />
              )}
            </div>

            <div className="rounded-sm bg-subtle p-4">
              <Switch
                checked={opening}
                onCheckedChange={setOpening}
                label="These are existing students (opening figures)"
                description="Use this when you start using the software. Amounts already paid and classes already done are brought in as opening figures. No WhatsApp message is sent."
              />
            </div>

            <div className="space-y-2">
              <Dropzone
                accept=".csv,.xlsx"
                label={
                  readingFile
                    ? 'Reading file…'
                    : fileName
                      ? `${fileName} (${rawRows.length} rows)`
                      : 'Choose a .csv or .xlsx file (up to 2,000 rows)'
                }
                onFileSelect={(f) => void handleFileSelect(f)}
              />
              {readingFile && (
                <p className="text-[13px] text-text-secondary">Reading file…</p>
              )}
              {fileError && (
                <p role="alert" className="text-[13px] font-medium text-danger-text">
                  {fileError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button
                variant="secondary"
                icon={<Download className="h-4 w-4" />}
                onClick={handleDownloadTemplate}
              >
                Download template
              </Button>
              <Button
                variant="primary"
                disabled={rawRows.length === 0 || readingFile}
                onClick={() => setStep(1)}
              >
                Next
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Step 2: Columns */}
      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle as="h2">Match columns</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="divide-y divide-border">
              {visibleFields.map((field) => {
                const selectedIdx = mapping[field.key];
                const sampleValues =
                  selectedIdx !== undefined && selectedIdx !== null
                    ? rawRows.slice(0, 3).map((r) => r[selectedIdx] ?? '').filter(Boolean)
                    : [];
                return (
                  <div
                    key={field.key}
                    className="grid grid-cols-1 gap-2 py-3 md:grid-cols-3 md:items-center md:gap-4"
                  >
                    <div className="text-[14px] font-semibold text-text">
                      {field.label}
                      {field.required && <span className="ml-1 text-red">*</span>}
                    </div>
                    <Select
                      aria-label={field.label}
                      value={selectedIdx !== undefined && selectedIdx !== null ? String(selectedIdx) : ''}
                      onChange={(v) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: v === '' ? null : Number(v),
                        }))
                      }
                      options={[
                        { value: '', label: 'Ignore' },
                        ...headers.map((h, i) => ({ value: String(i), label: h })),
                      ]}
                    />
                    <p className="truncate text-[12px] text-text-muted">
                      {sampleValues.length > 0 ? sampleValues.join(' · ') : '—'}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button variant="ghost" onClick={() => setStep(0)}>
                Back
              </Button>
              <div className="flex flex-wrap items-center gap-3">
                {!canProceedColumns && (
                  <p className="text-[13px] font-medium text-danger-text">
                    Choose the columns for Name and WhatsApp number.
                  </p>
                )}
                <Button
                  variant="primary"
                  disabled={!canProceedColumns || isOffline}
                  onClick={handleStartCheck}
                >
                  Next
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Step 3: Check */}
      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle as="h2">Check rows</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            {validating && (
              <div className="space-y-2">
                <p className="tabular text-[13px] font-medium text-text-secondary">
                  Checked {validatedCount} of {rawRows.length}
                </p>
                <ProgressBar
                  value={validatedCount}
                  max={rawRows.length}
                  label="Validation progress"
                />
              </div>
            )}

            {validateStopped && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-red-border bg-red-soft px-4 py-3">
                <p className="text-[13px] font-medium text-danger-text">
                  Checking stopped. Check the internet.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void runValidation(validateIndexRef.current, validateResults)}
                >
                  Continue
                </Button>
              </div>
            )}

            {!validating && validateResults.length > 0 && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-sm bg-success-soft p-3">
                    <p className="text-[12px] font-medium text-success-text">Valid</p>
                    <p className="tabular text-[22px] font-bold text-success-text">
                      {summary.valid}
                    </p>
                  </div>
                  <div className="rounded-sm bg-warning-soft p-3">
                    <p className="text-[12px] font-medium text-warning-text">Warnings</p>
                    <p className="tabular text-[22px] font-bold text-warning-text">
                      {summary.warning}
                    </p>
                  </div>
                  <div className="rounded-sm bg-info-soft p-3">
                    <p className="text-[12px] font-medium text-info">Duplicates</p>
                    <p className="tabular text-[22px] font-bold text-info">
                      {summary.duplicate}
                    </p>
                  </div>
                  <div className="rounded-sm bg-red-soft p-3">
                    <p className="text-[12px] font-medium text-danger-text">Invalid</p>
                    <p className="tabular text-[22px] font-bold text-danger-text">
                      {summary.invalid}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['all', `All (${validateResults.length})`],
                      ['valid', `Valid (${summary.valid})`],
                      ['warning', `Warnings (${summary.warning})`],
                      ['duplicate', `Duplicates (${summary.duplicate})`],
                      ['invalid', `Invalid (${summary.invalid})`],
                    ] as const
                  ).map(([val, label]) => (
                    <Badge
                      key={val}
                      variant="chip"
                      active={statusFilter === val}
                      onClick={() => setStatusFilter(val)}
                    >
                      {label}
                    </Badge>
                  ))}
                </div>

                <div className="max-h-[420px] overflow-y-auto">
                  <DataTable
                    columns={checkColumns}
                    rows={filteredResults}
                    getRowId={(r) => String(r.row_no)}
                    aria-label="Import validation preview"
                  />
                </div>

                <div className="space-y-3 rounded-sm bg-subtle p-4">
                  <Checkbox
                    checked={includeDuplicates}
                    onCheckedChange={setIncludeDuplicates}
                    label="Also import duplicates"
                  />
                  {!opening && (
                    <div className="space-y-1.5">
                      <Checkbox
                        checked={sendWelcome}
                        onCheckedChange={setSendWelcome}
                        label="Send the welcome message to these students"
                      />
                      {sendWelcome && rowsToImport.length > 0 && estimateQuery.data && (
                        <p className="pl-7 text-[13px] text-text-secondary">
                          {estimateQuery.data.minutes === -1
                            ? 'Sending is paused. The messages will wait.'
                            : `${estimateQuery.data.count} ${estimateQuery.data.count === 1 ? 'message' : 'messages'}. They will take about ${formatEstimateDuration(estimateQuery.data.minutes)} and finish around ${formatEstimateFinishTime(estimateQuery.data.finishes_at)}.`}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <Button variant="ghost" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    icon={<UploadCloud className="h-4 w-4" />}
                    disabled={rowsToImport.length === 0 || isOffline}
                    onClick={handleStartImport}
                  >
                    Import {rowsToImport.length} students
                  </Button>
                </div>
              </>
            )}
          </CardBody>
        </Card>
      )}

      {/* Step 4: Import */}
      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle as="h2">{importDone ? 'Import complete' : 'Importing students'}</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            {!importDone && (
              <div className="space-y-2">
                <p className="tabular text-[13px] font-medium text-text-secondary">
                  Imported {importedCount} of {commitRowsRef.current.length} (part {currentChunk}{' '}
                  of {totalChunks})
                </p>
                <ProgressBar
                  value={commitIndexRef.current}
                  max={Math.max(1, commitRowsRef.current.length)}
                  label="Import progress"
                />
              </div>
            )}

            {importPaused && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-red-border bg-red-soft px-4 py-3">
                <p className="text-[13px] font-medium text-danger-text">
                  Import paused. Check the internet.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void runCommit(importUid, commitIndexRef.current)}
                >
                  Resume
                </Button>
              </div>
            )}

            {importDone && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-sm bg-success-soft p-4">
                    <p className="text-[12px] font-medium text-success-text">Imported</p>
                    <p className="tabular text-[26px] font-bold text-success-text">
                      {importedCount}
                    </p>
                  </div>
                  <div className="rounded-sm bg-muted p-4">
                    <p className="text-[12px] font-medium text-text-secondary">Skipped</p>
                    <p className="tabular text-[26px] font-bold text-text">{skippedRows.length}</p>
                  </div>
                  <div className="rounded-sm bg-info-soft p-4">
                    <p className="text-[12px] font-medium text-info">Messages queued</p>
                    <p className="tabular text-[26px] font-bold text-info">{queuedCount}</p>
                  </div>
                </div>

                {skippedRows.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[14px] font-semibold text-text">Skipped rows</h3>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Download className="h-4 w-4" />}
                        onClick={() => {
                          void downloadCsv('skipped-rows.csv', [
                            ['Row', 'Reason'],
                            ...skippedRows.map((s) => [String(s.row_no), s.reason]),
                          ]).catch(() => {
                            toast.error('Could not open the file. Try again.');
                          });
                        }}
                      >
                        Download skipped rows
                      </Button>
                    </div>
                    <DataTable
                      columns={[
                        {
                          id: 'row',
                          header: 'Row',
                          cardRole: 'title',
                          cell: (r) => <span className="tabular">{r.row_no}</span>,
                        },
                        {
                          id: 'reason',
                          header: 'Reason',
                          cardRole: 'subtitle',
                          cell: (r) => <span>{r.reason}</span>,
                        },
                      ]}
                      rows={skippedRows}
                      getRowId={(r) => String(r.row_no)}
                      aria-label="Skipped rows"
                    />
                  </div>
                )}

                <ButtonGroup>
                  <Button variant="secondary" onClick={resetAll}>
                    Import another file
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => navigate(`/b/${slug}/students`, { replace: true })}
                  >
                    View students
                  </Button>
                </ButtonGroup>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(next) => {
          if (!next && blocker.state === 'blocked') blocker.reset();
        }}
        title="The import is still running. Leave this page?"
        confirmLabel="Leave page"
        confirmVariant="danger-outline"
        onConfirm={() => {
          if (blocker.state === 'blocked') blocker.proceed();
        }}
      />
    </div>
  );
}
