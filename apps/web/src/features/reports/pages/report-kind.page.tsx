import {
  formatDate,
  formatINR,
  reportKindSchema,
  todayIST,
  type EpRep01Query,
  type ReportRow,
} from '@pulikkal/shared';
import { Download, FileBarChart2, Printer } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router';
import { ExportExcelButton } from '../../../components/export/ExportExcelButton';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { androidPrintHtml, isAndroidApp } from '../../../lib/android';
import { BackButton } from '../../../lib/back-navigation';
import { downloadCsv, reportCsvFilename, reportToCsv } from '../../../lib/csv-export';
import { useMe } from '../../auth/api';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { useGroups } from '../../groups/api';
import { useCategories, useVehicles } from '../../money/api';
import { useStaffList } from '../../staff/api';
import { useSettings } from '../../settings/api';
import { useReport } from '../api';
import {
  CATEGORY_FILTER_OPTIONS,
  computeRangeDates,
  getReportMeta,
  METHOD_FILTER_OPTIONS,
  REPORT_RANGE_OPTIONS,
  type ReportRangePreset,
} from '../labels';

interface DisplayReportRow {
  _id: string;
  _isTotal?: boolean;
  data: ReportRow;
}

const VALID_PRESETS = new Set<ReportRangePreset>([
  'today',
  'this_week',
  'this_month',
  'last_month',
  'custom',
]);

function parsePreset(raw: string | null): ReportRangePreset {
  if (raw && VALID_PRESETS.has(raw as ReportRangePreset)) {
    return raw as ReportRangePreset;
  }
  return 'this_month';
}

/**
 * SCR-REPORTS detail view (/b/:slug/reports/:kind, docs/09 §5).
 * No animation inside report tables. Scrolls inside its own box on phones.
 */
export function ReportKindPage() {
  const { slug = '', kind: rawKind = '' } = useParams<{ slug: string; kind: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const meQuery = useMe();
  const branchName = meQuery.data?.branches.find((b) => b.slug === slug)?.name ?? slug;

  const parsedKind = reportKindSchema.safeParse(rawKind);
  const kind = parsedKind.success ? parsedKind.data : null;
  const meta = kind ? getReportMeta(kind) : undefined;

  const preset = parsePreset(searchParams.get('range'));
  const defaultBounds = computeRangeDates('this_month');
  const effectiveBounds =
    preset === 'custom'
      ? {
          from: searchParams.get('from') ?? defaultBounds.from,
          to: searchParams.get('to') ?? defaultBounds.to,
        }
      : computeRangeDates(preset);

  const method = searchParams.get('method') ?? '';
  const groupId = searchParams.get('group_id') ?? '';
  const category = searchParams.get('category') ?? '';
  const categoryId = searchParams.get('category_id') ?? '';
  const staffId = searchParams.get('staff_id') ?? '';
  const vehicleNo = searchParams.get('vehicle_no') ?? '';
  const instructorId = searchParams.get('instructor_id') ?? '';

  const isVehicleLogKind = kind === 'vehicle-log' || kind === 'driver-expense';

  const isDateRangeInvalid =
    Boolean(meta?.hasDates) &&
    Boolean(effectiveBounds.from) &&
    Boolean(effectiveBounds.to) &&
    effectiveBounds.to < effectiveBounds.from;

  // The kind's own filters; the Excel file carries them too (D-111).
  const filters: Omit<EpRep01Query, 'from' | 'to'> = {
    ...(kind === 'collections' && method ? { method: method as EpRep01Query['method'] } : {}),
    ...(kind === 'dues' && groupId ? { group_id: groupId } : {}),
    ...((kind === 'dues' || kind === 'students') && category
      ? { category: category as EpRep01Query['category'] }
      : {}),
    ...((kind === 'expenses' || kind === 'other-income') && categoryId
      ? { category_id: categoryId }
      : {}),
    ...((kind === 'salary' || isVehicleLogKind) && staffId ? { staff_id: staffId } : {}),
    ...((kind === 'petrol' || isVehicleLogKind) && vehicleNo ? { vehicle_no: vehicleNo } : {}),
    ...(kind === 'classes' && instructorId ? { instructor_id: instructorId } : {}),
  };
  const query: EpRep01Query = {
    ...(meta?.hasDates ? { from: effectiveBounds.from, to: effectiveBounds.to } : {}),
    ...filters,
  };

  const reportQuery = useReport(slug, kind, query, kind !== null && !isDateRangeInvalid);

  // Filter option sources (enabled only for the matching report kind)
  const groupsQuery = useGroups(kind === 'dues' ? slug : '', false);
  const categoriesQuery = useCategories(kind === 'expenses' || kind === 'other-income' ? slug : '');
  const staffQuery = useStaffList(
    kind === 'salary' || kind === 'classes' || isVehicleLogKind ? slug : '',
    kind === 'classes' ? { instructors: '1' } : undefined,
  );
  const settingsQuery = useSettings(isVehicleLogKind ? slug : '');
  const vehiclesQuery = useVehicles(kind === 'petrol' ? slug : '', kind === 'petrol');

  if (!kind || !meta) {
    return <NotFoundPage />;
  }

  function updateParam(key: string, value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function handleRangeChange(nextRange: string) {
    const parsed = parsePreset(nextRange);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (parsed === 'this_month') next.delete('range');
        else next.set('range', parsed);

        if (parsed === 'custom') {
          next.set('from', effectiveBounds.from);
          next.set('to', effectiveBounds.to);
        } else {
          next.delete('from');
          next.delete('to');
        }
        return next;
      },
      { replace: true },
    );
  }

  const report = reportQuery.data;
  const columns: DataTableColumn<DisplayReportRow>[] = (report?.columns ?? []).map((col, idx) => ({
    id: col.key,
    header: col.label,
    align: col.type === 'money' || col.type === 'number' ? 'right' : 'left',
    cardRole: idx === 0 ? 'title' : 'meta',
    cell: (row) => {
      const val = row.data[col.key];
      if (val === null || val === undefined || val === '') {
        return row._isTotal ? '' : '—';
      }
      let display: string;
      if (col.type === 'money') {
        display = formatINR(Number(val));
      } else if (col.type === 'date') {
        display = formatDate(String(val));
      } else {
        display = String(val);
      }
      return <span className="whitespace-nowrap">{display}</span>;
    },
  }));

  const displayRows: DisplayReportRow[] = [];
  if (report && report.rows.length > 0) {
    report.rows.forEach((row, idx) => {
      displayRows.push({ _id: `r-${idx}`, data: row });
    });
    if (report.totals !== null) {
      displayRows.push({ _id: '__totals__', _isTotal: true, data: report.totals });
    }
  }

  const groupOptions = [
    { value: '', label: 'All groups' },
    { value: 'none', label: 'No group' },
    ...(groupsQuery.data?.items ?? []).map((g) => ({ value: String(g.id), label: g.name })),
  ];

  const expenseCategoryOptions = [
    { value: '', label: 'All categories' },
    ...(categoriesQuery.data?.items ?? [])
      .filter((c) => c.type === (kind === 'other-income' ? 'income' : 'expense'))
      .map((c) => ({ value: String(c.id), label: c.name })),
  ];

  const staffOptions = [
    {
      value: '',
      label: kind === 'classes' ? 'All instructors' : isVehicleLogKind ? 'All drivers' : 'All staff',
    },
    ...(staffQuery.data?.items ?? []).map((s) => ({ value: String(s.id), label: s.name })),
  ];

  const vehicleOptions = [
    { value: '', label: 'All vehicles' },
    ...(isVehicleLogKind
      ? (settingsQuery.data?.vehicles ?? [])
      : (vehiclesQuery.data?.items ?? [])
    ).map((v) => ({ value: v.vehicle_no, label: v.vehicle_no })),
  ];

  async function handleExportCsv() {
    if (!report || !kind) return;
    const csv = reportToCsv(report.columns, report.rows);
    try {
      await downloadCsv(reportCsvFilename(slug, kind, report.from, report.to), csv);
      toast.success('File saved.');
    } catch {
      toast.error('Could not open the file. Try again.');
    }
  }

  function escapeHtml(raw: string): string {
    return raw
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function buildAndroidReportPrintHtml(): string {
    if (!report || !meta) return '';
    const cols = report.columns;
    const headerCells = cols
      .map(
        (c) =>
          `<th style="text-align:${c.type === 'money' || c.type === 'number' ? 'right' : 'left'}">${escapeHtml(c.label)}</th>`,
      )
      .join('');
    const bodyRows = displayRows
      .map((row) => {
        const cls = row._isTotal ? ' class="total"' : '';
        const cells = cols
          .map((c) => {
            const val = row.data[c.key];
            let text = '';
            if (val === null || val === undefined || val === '') {
              text = row._isTotal ? '' : '—';
            } else if (c.type === 'money') {
              text = formatINR(Number(val));
            } else if (c.type === 'date') {
              text = formatDate(String(val));
            } else {
              text = String(val);
            }
            const align = c.type === 'money' || c.type === 'number' ? 'right' : 'left';
            return `<td style="text-align:${align}">${escapeHtml(text)}</td>`;
          })
          .join('');
        return `<tr${cls}>${cells}</tr>`;
      })
      .join('');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
      @page { size: A4 landscape; margin: 10mm; }
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111318; font-size: 12px; margin: 0; }
      h1 { font-size: 18px; margin: 0 0 2px; }
      .meta { color: #4b5563; font-size: 11px; margin: 0 0 12px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border: 1px solid #d1d5db; padding: 6px 8px; }
      th { background: #f3f4f6; font-weight: 600; }
      tr.total td { font-weight: 700; background: #f9fafb; border-top: 2px solid #111318; }
    </style></head><body>
      <h1>Pulikkal Motor Driving School — ${escapeHtml(branchName)}</h1>
      <p class="meta">${escapeHtml(meta.title)} · ${escapeHtml(periodLine)} · Printed ${escapeHtml(printTimeText)}</p>
      <table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>
    </body></html>`;
  }

  function handlePrint() {
    if (isAndroidApp()) {
      if (!report) return;
      void androidPrintHtml(buildAndroidReportPrintHtml()).catch(() => {
        toast.error('Could not print the report. Try again.');
      });
      return;
    }
    window.print();
  }

  const actionsDisabled = !report || reportQuery.isLoading || isDateRangeInvalid;
  const printTimeText = `${formatDate(todayIST())} ${new Date().toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })}`;
  const periodLine =
    report?.from && report?.to
      ? `${formatDate(report.from)} – ${formatDate(report.to)}`
      : `As of ${formatDate(todayIST())}`;

  return (
    <div className="min-w-0 space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <BackButton fallback={`/b/${slug}/reports`} fallbackLabel="Back to reports" />
          <h1 className="mt-1 font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            {meta.title}
          </h1>
          <p className="mt-0.5 text-[14px] text-text-secondary">{meta.line}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            icon={<Download className="h-4 w-4" />}
            disabled={actionsDisabled}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
          <ExportExcelButton
            slug={slug}
            kind={kind}
            filters={filters}
            defaultPeriod={{ mode: 'month', month: effectiveBounds.from.slice(0, 7) }}
          />
          <Button
            variant="secondary"
            icon={<Printer className="h-4 w-4" />}
            disabled={actionsDisabled}
            onClick={handlePrint}
          >
            Print
          </Button>
        </div>
      </div>

      <Card className="no-print p-4">
        <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
          {meta.hasDates && (
            <>
              <Select
                label="Range"
                value={preset}
                onChange={handleRangeChange}
                options={REPORT_RANGE_OPTIONS}
                wrapperClassName="w-full md:w-[170px]"
              />
              <DateField
                label="From"
                value={effectiveBounds.from}
                disabled={preset !== 'custom'}
                onChange={(v) => updateParam('from', v)}
                wrapperClassName="w-full md:w-[170px]"
              />
              <DateField
                label="To"
                value={effectiveBounds.to}
                disabled={preset !== 'custom'}
                onChange={(v) => updateParam('to', v)}
                error={
                  isDateRangeInvalid
                    ? 'The end date must be on or after the start date.'
                    : undefined
                }
                wrapperClassName="w-full md:w-[170px]"
              />
            </>
          )}

          {kind === 'collections' && (
            <Select
              label="Method"
              value={method}
              onChange={(v) => updateParam('method', v)}
              options={METHOD_FILTER_OPTIONS}
              wrapperClassName="w-full md:w-[170px]"
            />
          )}

          {kind === 'dues' && (
            <Select
              label="Group"
              value={groupId}
              onChange={(v) => updateParam('group_id', v)}
              options={groupOptions}
              wrapperClassName="w-full md:w-[200px]"
            />
          )}

          {(kind === 'dues' || kind === 'students') && (
            <Select
              label="Category"
              value={category}
              onChange={(v) => updateParam('category', v)}
              options={CATEGORY_FILTER_OPTIONS}
              wrapperClassName="w-full md:w-[180px]"
            />
          )}

          {(kind === 'expenses' || kind === 'other-income') && (
            <Select
              label="Category"
              value={categoryId}
              onChange={(v) => updateParam('category_id', v)}
              options={expenseCategoryOptions}
              wrapperClassName="w-full md:w-[200px]"
            />
          )}

          {(kind === 'salary' || isVehicleLogKind) && (
            <Select
              label={isVehicleLogKind ? 'Driver' : 'Staff member'}
              value={staffId}
              onChange={(v) => updateParam('staff_id', v)}
              options={staffOptions}
              wrapperClassName="w-full md:w-[200px]"
            />
          )}

          {(kind === 'petrol' || isVehicleLogKind) && (
            <Select
              label="Vehicle"
              value={vehicleNo}
              onChange={(v) => updateParam('vehicle_no', v)}
              options={vehicleOptions}
              wrapperClassName="w-full md:w-[190px]"
            />
          )}

          {kind === 'classes' && (
            <Select
              label="Instructor"
              value={instructorId}
              onChange={(v) => updateParam('instructor_id', v)}
              options={staffOptions}
              wrapperClassName="w-full md:w-[200px]"
            />
          )}
        </div>
      </Card>

      {isDateRangeInvalid ? (
        <EmptyState
          icon={<FileBarChart2 className="h-6 w-6" />}
          message="The end date must be on or after the start date."
        />
      ) : reportQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : reportQuery.isError ? (
        <EmptyState
          icon={<FileBarChart2 className="h-6 w-6" />}
          message="Could not load the report."
          primaryAction={{ label: 'Try again', onClick: () => void reportQuery.refetch() }}
        />
      ) : report ? (
        <div className="print-report">
          <div className="mb-4 hidden border-b border-border pb-2 print:block">
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
              {branchName}
            </p>
            <h2 className="font-display text-[22px] font-bold uppercase leading-[1.15] text-text">
              {meta.title}
            </h2>
            <p className="mt-0.5 text-[12px] text-text-secondary">
              {periodLine} · Printed {printTimeText}
            </p>
          </div>
          <DataTable
            variant="scroll"
            aria-label={meta.title}
            columns={columns}
            rows={displayRows}
            getRowId={(r) => r._id}
            getRowClassName={(r) =>
              r._isTotal ? 'bg-subtle font-bold border-t-2 border-border hover:bg-subtle' : undefined
            }
            emptyState={
              <EmptyState
                icon={<FileBarChart2 className="h-6 w-6" />}
                message="Nothing to show for this period."
              />
            }
          />
        </div>
      ) : null}
    </div>
  );
}
