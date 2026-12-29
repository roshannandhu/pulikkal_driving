import {
  formatDate,
  formatINR,
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  studentMarkVariant,
  type StudentCategory,
  type StudentRow,
  type StudentsQuery,
} from '@pulikkal/shared';
import { Archive, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Avatar } from '../../../components/ui/Avatar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../components/ui/cn';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { LoadMore } from '../../../components/ui/LoadMore';
import { LPlate } from '../../../components/ui/LPlate';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { BackButton } from '../../../lib/back-navigation';
import { useMe } from '../../auth/api';
import { useSettings } from '../../settings/api';
import { usePastFolders, useStudents } from '../api';
import { licenceClassLabel } from '../labels';
import { downloadPastStudentsExcel, isStudentRow } from '../past-students-export';

const FILTER_KEYS = [
  'q',
  'instructor',
  'category',
  'licence_class',
  'gender',
  'enrol_from',
  'enrol_to',
  'licence_from',
  'licence_to',
] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

/**
 * SCR-PAST-STUDENTS (docs/09 §5, BR-STU-15, BR-STU-16, D-091): finished students, found years later by
 * licence number, joining date, instructor and other filters. One folder for each instructor.
 */
export function PastStudentsPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const [searchParams, setSearchParams] = useSearchParams();

  const foldersQuery = usePastFolders(slug);
  const settingsQuery = useSettings(slug);
  const licenceClasses = settingsQuery.data?.licence_classes;

  const folder = searchParams.get('instructor') ?? 'all';

  const filters = useMemo<Omit<StudentsQuery, 'cursor'>>(() => {
    const q: Omit<StudentsQuery, 'cursor'> = { past: 'yes', sort: 'licence_date' };
    const search = searchParams.get('q');
    if (search) q.q = search;
    const inst = searchParams.get('instructor');
    if (inst === 'none' || (inst && /^[1-9]\d*$/.test(inst))) q.instructor_id = inst;
    const cat = searchParams.get('category');
    if (cat === 'learning_licence' || cat === 'learning' || cat === 'licence_only') {
      q.category = cat;
    }
    const cls = searchParams.get('licence_class');
    if (cls) q.licence_class = cls;
    const gender = searchParams.get('gender');
    if (gender === 'male' || gender === 'female') q.gender = gender;
    for (const key of ['enrol_from', 'enrol_to', 'licence_from', 'licence_to'] as const) {
      const v = searchParams.get(key);
      if (v) q[key] = v;
    }
    return q;
  }, [searchParams]);

  const studentsQuery = useStudents(slug, filters);
  const branchName = useMe().data?.branches.find((b) => b.slug === slug)?.name ?? slug;
  const [saving, setSaving] = useState(false);
  const rows = useMemo<StudentRow[]>(() => {
    const list: StudentRow[] = [];
    for (const page of studentsQuery.data?.pages ?? []) {
      for (const item of page.items) if (isStudentRow(item)) list.push(item);
    }
    return list;
  }, [studentsQuery.data]);

  const activeNonSearchCount = FILTER_KEYS.filter(
    (k) => k !== 'q' && k !== 'instructor' && searchParams.get(k),
  ).length;
  const hasAnyFilter = activeNonSearchCount > 0 || Boolean(filters.q) || folder !== 'all';

  function updateFilter(key: FilterKey, value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value && !(key === 'instructor' && value === 'all')) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function clearAllFilters() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of FILTER_KEYS) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  // "Download Excel": every student the filters match, not only the rows loaded so far (D-126).
  async function downloadExcel() {
    setSaving(true);
    try {
      await downloadPastStudentsExcel({
        slug,
        branchName,
        filters,
        filtered: hasAnyFilter,
        classes: licenceClasses,
      });
      toast.success('File saved.');
    } catch {
      toast.error('Could not make the file.');
    } finally {
      setSaving(false);
    }
  }

  const folders = foldersQuery.data;
  const folderCards: { id: string; label: string; count: number }[] = folders
    ? [
        { id: 'all', label: 'All', count: folders.total },
        ...folders.items.map((f) => ({
          id: f.instructor ? String(f.instructor.id) : 'none',
          label: f.instructor ? f.instructor.name : 'No instructor',
          count: f.count,
        })),
      ]
    : [];

  const columns: DataTableColumn<StudentRow>[] = [
    {
      id: 'student',
      header: 'Student',
      cardRole: 'title',
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2 md:max-w-[200px]">
          <Avatar name={row.name} size={32} className="shrink-0 md:hidden 2xl:inline-flex" />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1">
              <LPlate size={16} variant={studentMarkVariant(row.category)} />
              <span className="truncate text-[13px] font-semibold text-text">{row.name}</span>
            </div>
            <p className="tabular text-[11px] text-text-muted">{row.code}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'licence_no',
      header: 'Licence number',
      cardRole: 'subtitle',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[12px] text-text">
          {row.licence_no ?? '—'}
        </span>
      ),
    },
    {
      id: 'licence_issued_on',
      header: 'Licence issued',
      cardRole: 'meta',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[12px] text-text">
          {isPhone ? 'Issued ' : ''}
          {row.licence_issued_on ? formatDate(row.licence_issued_on) : '—'}
        </span>
      ),
    },
    {
      id: 'enrol_date',
      header: 'Joined',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[12px] text-text">
          {isPhone ? 'Joined ' : ''}
          {formatDate(row.enrol_date)}
        </span>
      ),
    },
    {
      id: 'type',
      header: 'Type and class',
      cardRole: 'badge',
      hideBelow: 'xl',
      cell: (row) => (
        <div className="flex max-w-[140px] flex-col items-start gap-1">
          <Badge tone="neutral">{studentCategoryLabel(row.category)}</Badge>
          <span className="text-[12px] font-medium leading-[1.25] text-text">
            {licenceClassLabel(row.licence_class, licenceClasses)}
          </span>
        </div>
      ),
    },
    {
      id: 'instructor',
      header: 'Instructor',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => (
        <span className="text-[12px] text-text">
          {isPhone ? 'Instructor ' : ''}
          {row.instructor?.name ?? (isPhone ? 'none' : '—')}
        </span>
      ),
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'right',
      cardRole: 'value',
      cell: (row) => (
        <span
          className={cn(
            'tabular whitespace-nowrap text-[12px]',
            row.money.balance_paise > 0 ? 'font-semibold text-danger-text' : 'text-text-muted',
          )}
        >
          {formatINR(row.money.balance_paise)}
        </span>
      ),
    },
  ];

  const filterControls = (
    <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
      <Select
        label="Type"
        value={filters.category ?? ''}
        onChange={(v) => updateFilter('category', v as StudentCategory | '')}
        options={[
          { value: '', label: 'All' },
          ...STUDENT_CATEGORIES.map((c) => ({ value: c, label: studentCategoryLabel(c) })),
        ]}
        wrapperClassName="md:w-[170px]"
      />
      <Select
        label="Licence class"
        value={filters.licence_class ?? ''}
        onChange={(v) => updateFilter('licence_class', v)}
        options={[
          { value: '', label: 'All' },
          ...(licenceClasses ?? []).map((c) => ({ value: c.code, label: c.label })),
        ]}
        wrapperClassName="md:w-[170px]"
      />
      <Select
        label="Gender"
        value={filters.gender ?? ''}
        onChange={(v) => updateFilter('gender', v)}
        options={[
          { value: '', label: 'All' },
          { value: 'male', label: 'Boys' },
          { value: 'female', label: 'Girls' },
        ]}
        wrapperClassName="md:w-[120px]"
      />
      <DateField
        label="Joined from"
        value={filters.enrol_from ?? ''}
        onChange={(v) => updateFilter('enrol_from', v)}
        wrapperClassName="md:w-[150px]"
      />
      <DateField
        label="Joined to"
        value={filters.enrol_to ?? ''}
        onChange={(v) => updateFilter('enrol_to', v)}
        wrapperClassName="md:w-[150px]"
      />
      <DateField
        label="Licence issued from"
        value={filters.licence_from ?? ''}
        onChange={(v) => updateFilter('licence_from', v)}
        wrapperClassName="md:w-[160px]"
      />
      <DateField
        label="Licence issued to"
        value={filters.licence_to ?? ''}
        onChange={(v) => updateFilter('licence_to', v)}
        wrapperClassName="md:w-[160px]"
      />
    </div>
  );

  return (
    <div className="space-y-5">
      <BackButton fallback={`/b/${slug}/students`} fallbackLabel="Back to students" />

      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Past students
        </h1>
        {!studentsQuery.isLoading && !studentsQuery.isError && (
          <span className="tabular text-[14px] font-medium text-text-secondary">
            {rows.length} found
          </span>
        )}
        {rows.length > 0 && (
          <Button
            variant="secondary"
            icon={<FileSpreadsheet className="h-4 w-4" />}
            className="ml-auto md:h-9"
            loading={saving}
            onClick={() => void downloadExcel()}
          >
            Download Excel
          </Button>
        )}
      </div>

      {/* Folders: one for each instructor, in a bar of their own that scrolls on a phone. */}
      <nav aria-label="Folders" className="-mx-1 flex max-w-full gap-2 overflow-x-auto px-1 pb-1">
        {foldersQuery.isLoading ? (
          <Skeleton shape="stat" />
        ) : (
          folderCards.map((card) => {
            const selected = folder === card.id;
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={selected}
                onClick={() => updateFilter('instructor', card.id)}
                className={cn(
                  'flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors',
                  selected
                    ? 'border-black bg-black text-white'
                    : 'border-border bg-surface text-text hover:border-border-strong',
                )}
              >
                <span className="text-[13px] font-semibold">{card.label}</span>
                <span
                  className={cn(
                    'tabular rounded-full px-2 text-[12px] font-bold',
                    selected ? 'bg-white text-black' : 'bg-muted text-text-secondary',
                  )}
                >
                  {card.count}
                </span>
              </button>
            );
          })
        )}
      </nav>

      <FilterBar
        searchValue={filters.q ?? ''}
        onSearchChange={(next) => updateFilter('q', next.trim())}
        searchPlaceholder="Name, phone, code or licence number"
        searchClassName="md:max-w-[400px]"
        activeCount={activeNonSearchCount}
        onClearAll={hasAnyFilter ? clearAllFilters : undefined}
        filters={filterControls}
      />

      {studentsQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : studentsQuery.isError ? (
        <EmptyState
          icon={<Archive className="h-6 w-6" />}
          message="Could not load students."
          primaryAction={{ label: 'Try again', onClick: () => void studentsQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        hasAnyFilter ? (
          <EmptyState
            icon={<Archive className="h-6 w-6" />}
            message="No past student matches these filters."
            primaryAction={{ label: 'Clear filters', onClick: clearAllFilters }}
          />
        ) : (
          <EmptyState
            icon={<Archive className="h-6 w-6" />}
            message="No past students yet. A student appears here when the licence is issued, or when a Learning student finishes all classes."
          />
        )
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(r) => String(r.id)}
            onRowClick={(r) => navigate(`/b/${slug}/students/${r.id}`)}
            rowActions={(r) => [
              {
                id: 'view',
                label: 'View',
                variant: 'ghost',
                onClick: () => navigate(`/b/${slug}/students/${r.id}`),
              },
            ]}
            aria-label="Past students list"
          />
          <LoadMore
            count={rows.length}
            hasMore={Boolean(studentsQuery.hasNextPage)}
            loading={studentsQuery.isFetchingNextPage}
            onLoadMore={() => void studentsQuery.fetchNextPage()}
          />
        </>
      )}
    </div>
  );
}
