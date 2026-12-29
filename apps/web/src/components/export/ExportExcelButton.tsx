import * as Popover from '@radix-ui/react-popover';
import { monthOf, todayIST, type EpRep01Query, type ReportKind } from '@pulikkal/shared';
import { FileSpreadsheet } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useMe } from '../../features/auth/api';
import { getReportMeta } from '../../features/reports/labels';
import { api } from '../../lib/api';
import { buildReportTable, downloadBlob } from '../../lib/csv-export';
import {
  excelHeading,
  excelPeriodBounds,
  excelPeriodLabel,
  reportTableToXlsx,
  reportXlsxFilename,
  type ExcelPeriod,
} from '../../lib/xlsx-export';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { Dialog } from '../ui/Dialog';
import { Select } from '../ui/Select';
import { SegmentedControl } from '../ui/SegmentedControl';
import { toast } from '../ui/Toast';

export interface ExportExcelButtonProps {
  kind: ReportKind;
  slug: string;
  /** The filters of the page that the kind supports, without `from` and `to`. */
  filters?: Omit<EpRep01Query, 'from' | 'to'>;
  /** The month or year the page is showing; this month when omitted. */
  defaultPeriod?: ExcelPeriod;
}

const PHONE_QUERY = '(max-width: 639px)';

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(PHONE_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

/** True below 640 px, where the control opens as a dialog (docs/07 §5.4). */
function useBelow640(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

/**
 * CMP-ExportExcel (docs/07 §5.4, D-111): "Download Excel" with a period choice, then the
 * `.xlsx` file of `docs/09` SCR-REPORTS "Export Excel", built in the browser from EP-REP-01.
 * The `dues` kind has no dates and no period choice.
 */
export function ExportExcelButton({ kind, slug, filters, defaultPeriod }: ExportExcelButtonProps) {
  const meta = getReportMeta(kind);
  const hasDates = meta?.hasDates ?? true;
  const title = meta?.title ?? kind;
  const branchName = useMe().data?.branches.find((b) => b.slug === slug)?.name ?? slug;
  const below640 = useBelow640();
  const anchorRef = useRef<HTMLSpanElement>(null);

  const today = todayIST();
  const thisYear = Number(today.slice(0, 4));
  const initial: ExcelPeriod = defaultPeriod ?? { mode: 'month', month: monthOf(today) };
  const initialMonth = initial.mode === 'month' ? initial.month : `${initial.year}-${today.slice(5, 7)}`;
  const initialYear = initial.mode === 'year' ? initial.year : Number(initial.month.slice(0, 4));

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<ExcelPeriod['mode']>(initial.mode);
  const [month, setMonth] = useState(initialMonth);
  const [year, setYear] = useState(initialYear);

  function openChange(next: boolean) {
    if (next) {
      setMode(initial.mode);
      setMonth(initialMonth);
      setYear(initialYear);
    }
    setOpen(next);
  }

  async function download() {
    setBusy(true);
    try {
      const period: ExcelPeriod = mode === 'year' ? { mode, year } : { mode, month };
      const bounds = hasDates ? excelPeriodBounds(period) : null;
      const report = await api.epRep01(kind, { ...filters, ...bounds });
      const table = buildReportTable(
        report.columns,
        report.rows,
        report.totals,
        excelHeading(branchName, title, excelPeriodLabel(hasDates ? period : null, today)),
      );
      const blob = await reportTableToXlsx(table, title);
      await downloadBlob(reportXlsxFilename(slug, kind, bounds?.from ?? null, bounds?.to ?? null), blob);
      toast.success('File saved.');
      setOpen(false);
    } catch {
      toast.error('Could not make the file.');
    } finally {
      setBusy(false);
    }
  }

  const firstYear = Math.min(thisYear - 4, year);
  const yearOptions = Array.from({ length: Math.max(thisYear, year) - firstYear + 1 }, (_, i) => {
    const y = String(Math.max(thisYear, year) - i);
    return { value: y, label: y };
  });

  const trigger = (
    <Button
      variant="secondary"
      icon={<FileSpreadsheet className="h-4 w-4" />}
      className="md:h-9"
      disabled={busy}
      loading={busy && !hasDates}
      onClick={() => (hasDates ? openChange(!open) : void download())}
    >
      Download Excel
    </Button>
  );

  if (!hasDates) return trigger;

  const fields = (
    <div className="space-y-3">
      <SegmentedControl
        aria-label="Period"
        fullWidth
        value={mode}
        onChange={(v) => setMode(v as ExcelPeriod['mode'])}
        options={[
          { value: 'month', label: 'Month' },
          { value: 'year', label: 'Whole year' },
        ]}
      />
      {mode === 'month' ? (
        <DateField
          variant="month"
          label="Month"
          value={month}
          minYear={thisYear - 5}
          maxYear={thisYear + 5}
          onChange={setMonth}
        />
      ) : (
        <Select
          label="Year"
          value={String(year)}
          onChange={(v) => setYear(Number(v))}
          options={yearOptions}
        />
      )}
    </div>
  );
  const downloadButton = (
    <Button variant="primary" fullWidth loading={busy} onClick={() => void download()}>
      Download
    </Button>
  );

  if (below640) {
    return (
      <>
        {trigger}
        <Dialog
          open={open}
          onOpenChange={openChange}
          title="Download Excel"
          size="sm"
          footer={downloadButton}
        >
          {fields}
        </Dialog>
      </>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={openChange}>
      <Popover.Anchor asChild>
        <span ref={anchorRef} className="inline-flex">
          {trigger}
        </span>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          onInteractOutside={(e) => {
            if (anchorRef.current?.contains(e.target as Node)) e.preventDefault();
          }}
          className="z-(--z-dropdown) w-[280px] space-y-4 rounded-sm border border-border bg-surface p-4 shadow-md"
        >
          {fields}
          {downloadButton}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
