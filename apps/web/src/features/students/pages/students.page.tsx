import {
  formatDate,
  formatINR,
  formatPhoneDisplay,
  type StudentCategory,
  type StudentListRow,
  type StudentStage,
  type StudentsQuery,
  categoryHasLicence,
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  studentMarkVariant,
} from '@pulikkal/shared';
import {
  Archive,
  BellOff,
  IndianRupee,
  Plus,
  TriangleAlert,
  UploadCloud,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Avatar } from '../../../components/ui/Avatar';
import { Badge } from '../../../components/ui/Badge';
import {
  PAYMENT_STATUS_BADGE,
  STAGE_BADGE,
  STUDENT_FLAG_BADGE,
} from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { LoadMore } from '../../../components/ui/LoadMore';
import { LPlate } from '../../../components/ui/LPlate';
import { ProgressRing } from '../../../components/ui/ProgressRing';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys } from '../../../lib/idempotency';
import { useGroups } from '../../groups/api';
import { AddToGroupDialog } from '../../groups/components/add-to-group.dialog';
import { GroupChip } from '../../groups/components/GroupChip';
import { RemindManyDialog } from '../../payments/components/remind-many.dialog';
import { useSettings } from '../../settings/api';
import { useStaff, useStudents } from '../api';
import { LearnersPassedDialog } from '../components/learners-passed.dialog';
import { useMoveToGroupPrompt } from '../components/move-to-group.prompt';
import { StudentFormDialog } from '../components/student-form.dialog';
import { TestDateDialog } from '../components/test-date.dialog';
import { formatDayMonth, licenceClassLabel, STAGE_LABELS, STAGE_ORDER } from '../labels';

const MAX_SELECTION = 200;

const FILTER_KEYS = [
  'q',
  'category',
  'payment',
  'stage',
  'instructor_id',
  'group_id',
  'learners',
  'safety',
  'test_from',
  'test_to',
  'wa',
  'status',
  'sort',
] as const;

function isStudentRow(val: unknown): val is StudentListRow {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

/**
 * SCR-STUDENTS (docs/09 §5): Student list, URL-backed filters, three states, and row selection.
 */
export function StudentsPage() {
  const createKeys = useRef<IdempotencyKeys>(new Map());
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [localNewOpen, setLocalNewOpen] = useState(false);
  const [learnersOpen, setLearnersOpen] = useState(false);
  const [testDateOpen, setTestDateOpen] = useState(false);
  const [learnersDateOpen, setLearnersDateOpen] = useState(false);
  const [addToGroupOpen, setAddToGroupOpen] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const isOffline = useIsOffline();
  const isPhone = useIsPhone();

  const filters = useMemo<Omit<StudentsQuery, 'cursor'>>(() => {
    const q: Omit<StudentsQuery, 'cursor'> = {};
    const search = searchParams.get('q');
    if (search) q.q = search;
    const cat = searchParams.get('category');
    if (cat === 'learning_licence' || cat === 'learning' || cat === 'licence_only') q.category = cat;
    const payment = searchParams.get('payment');
    if (payment === 'due' || payment === 'paid' || payment === 'pending' || payment === 'partial') {
      q.payment = payment;
    }
    const stage = searchParams.get('stage');
    if (stage && STAGE_ORDER.includes(stage as StudentStage)) q.stage = stage as StudentStage;
    const inst = searchParams.get('instructor_id');
    if (inst) q.instructor_id = inst;
    const grp = searchParams.get('group_id');
    if (grp) q.group_id = grp;
    const learners = searchParams.get('learners');
    if (learners === 'passed' || learners === 'pending') q.learners = learners;
    const safety = searchParams.get('safety');
    if (safety === 'attended' || safety === 'pending') q.safety = safety;
    const testFrom = searchParams.get('test_from');
    if (testFrom) q.test_from = testFrom;
    const testTo = searchParams.get('test_to');
    if (testTo) q.test_to = testTo;
    const wa = searchParams.get('wa');
    if (wa === 'invalid' || wa === 'blocked') q.wa = wa;
    const status = searchParams.get('status');
    if (status === 'active' || status === 'archived' || status === 'all') q.status = status;
    const sort = searchParams.get('sort');
    if (sort === 'recent' || sort === 'name' || sort === 'test_date' || sort === 'balance') {
      q.sort = sort;
    }
    return q;
  }, [searchParams]);

  const filterKeyString = useMemo(() => JSON.stringify(filters), [filters]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [filterKeyString]);

  const studentsQuery = useStudents(slug, filters);
  const instructorsQuery = useStaff(slug, { instructors: '1' });
  const groupsQuery = useGroups(slug, false);
  const settingsQuery = useSettings(slug);
  const movePrompt = useMoveToGroupPrompt(slug);

  const rows = useMemo<StudentListRow[]>(() => {
    const pages = studentsQuery.data?.pages ?? [];
    const list: StudentListRow[] = [];
    for (const page of pages) {
      for (const item of page.items) {
        if (isStudentRow(item)) list.push(item);
      }
    }
    return list;
  }, [studentsQuery.data]);

  const activeNonSearchCount = useMemo(() => {
    let count = 0;
    for (const key of FILTER_KEYS) {
      if (key === 'q') continue;
      if (searchParams.get(key)) count += 1;
    }
    return count;
  }, [searchParams]);

  const hasAnyFilter = activeNonSearchCount > 0 || Boolean(filters.q);

  function updateFilter(key: (typeof FILTER_KEYS)[number], value: string) {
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

  function openNewDialog() {
    setLocalNewOpen(true);
  }

  function closeFormDialog() {
    setLocalNewOpen(false);
    if (searchParams.has('new') || searchParams.has('edit')) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('new');
          next.delete('edit');
          return next;
        },
        { replace: true },
      );
    }
  }

  function handleSelectionChange(next: Set<string>) {
    if (next.size >= MAX_SELECTION && selectedIds.size < next.size && rows.length > MAX_SELECTION) {
      toast.info(`At most ${MAX_SELECTION} students can be selected at once.`);
    }
    setSelectedIds(next);
  }

  const isUrlNewOpen = searchParams.get('new') === '1';
  const isNewOpen = localNewOpen || isUrlNewOpen;
  const editParam = searchParams.get('edit');
  const editId = editParam && /^[1-9]\d*$/.test(editParam) ? Number(editParam) : null;

  const licenceClasses = settingsQuery.data?.licence_classes;

  const columns: DataTableColumn<StudentListRow>[] = [
    {
      id: 'student',
      header: 'Student',
      cardRole: 'title',
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2 md:max-w-[148px] 2xl:max-w-[200px]">
          <Avatar name={row.name} size={32} className="shrink-0 md:hidden 2xl:inline-flex" />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1">
              <LPlate size={16} variant={studentMarkVariant(row.category)} />
              <span className="truncate text-[13px] font-semibold text-text">{row.name}</span>
              {row.status === 'archived' && (
                <Badge tone={STUDENT_FLAG_BADGE.archived.tone}>
                  {STUDENT_FLAG_BADGE.archived.label}
                </Badge>
              )}
            </div>
            <p className="tabular text-[11px] text-text-muted">{row.code}</p>
            {/* BR-GRP-17, D-129: under the name at every width, because it is not a column. */}
            <div className="mt-1">
              <GroupChip
                state={row.group?.state ?? 'no_group'}
                studentGender={row.gender}
                wrongGender={row.group?.wrong_gender}
                groupName={row.group?.name}
              />
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'whatsapp',
      header: 'WhatsApp',
      cardRole: 'subtitle',
      hideBelow: 'xl',
      cell: (row) => (
        <div className="flex items-center gap-1">
          <span className="tabular whitespace-nowrap text-[12px] text-text">
            {formatPhoneDisplay(row.whatsapp)}
          </span>
          {row.wa_invalid && (
            <span
              role="img"
              title={STUDENT_FLAG_BADGE.wa_invalid.label}
              aria-label={STUDENT_FLAG_BADGE.wa_invalid.label}
              className="inline-flex text-warning-text"
            >
              <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
          {row.wa_blocked && (
            <span
              role="img"
              title={STUDENT_FLAG_BADGE.wa_blocked.label}
              aria-label={STUDENT_FLAG_BADGE.wa_blocked.label}
              className="inline-flex text-text-muted"
            >
              <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      ),
    },
    {
      id: 'class_stage',
      header: 'Class & stage',
      cardRole: 'meta',
      cell: (row) => {
        const sb = STAGE_BADGE[row.stage];
        return (
          <div className="flex max-w-[104px] flex-col items-start gap-1">
            <span className="text-[12px] font-medium leading-[1.25] text-text">
              {licenceClassLabel(row.licence_class, licenceClasses)}
            </span>
            {/* A Learning student has no licence stages (D-090). */}
            {categoryHasLicence(row.category) && <Badge tone={sb.tone}>{sb.label}</Badge>}
          </div>
        );
      },
    },
    {
      id: 'progress',
      header: 'Progress',
      cardRole: 'meta',
      hideBelow: '2xl',
      cell: (row) =>
        row.classes ? (
          <div className="flex flex-col items-center gap-0.5 md:w-fit">
            <ProgressRing
              size="sm"
              completed={row.classes.completed_classes}
              total={row.classes.total_classes}
              label={`Class progress for ${row.name}`}
            />
            <span className="tabular text-[11px] font-semibold text-text">
              {row.classes.completed_classes}/{row.classes.total_classes}
            </span>
          </div>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
    {
      id: 'test_date',
      header: 'Test date',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => (
        <div className="flex flex-col">
          <span className="tabular whitespace-nowrap text-[12px] text-text">
            {isPhone
              ? row.test_date
                ? `Test ${formatDate(row.test_date)}`
                : 'No test date'
              : row.test_date
                ? formatDate(row.test_date)
                : '—'}
          </span>
          {/* D-106: the learner's test date, until the pass date is recorded. */}
          {row.learners_test_date && !row.learners_passed_on && (
            <span className="tabular whitespace-nowrap text-[11px] text-text-muted">
              Learner&apos;s test {formatDayMonth(row.learners_test_date)}
            </span>
          )}
        </div>
      ),
    },
    {
      id: 'fee',
      header: 'Fee',
      align: 'right',
      cardRole: 'value',
      cell: (row) => (
        <div className="flex flex-col items-end">
          <span className="tabular whitespace-nowrap text-[12px] text-text">
            {formatINR(row.money.paid_paise)} of {formatINR(row.money.total_fee_paise)}
          </span>
          {row.money.balance_paise > 0 && (
            <span className="tabular whitespace-nowrap text-[11px] font-semibold text-danger-text">
              Due {formatINR(row.money.balance_paise)}
            </span>
          )}
        </div>
      ),
    },
    {
      id: 'payment_status',
      header: 'Status',
      cardRole: 'badge',
      cell: (row) => {
        const pb = PAYMENT_STATUS_BADGE[row.money.payment_status];
        return <Badge tone={pb.tone}>{pb.label}</Badge>;
      },
    },
  ];

  const instructorOptions = [
    { value: '', label: 'All instructors' },
    { value: 'none', label: 'Not assigned' },
    ...(instructorsQuery.data?.items ?? []).map((s) => ({
      value: String(s.id),
      label: s.name,
    })),
  ];

  const groupOptions = [
    { value: '', label: 'All groups' },
    { value: 'none', label: 'Passed with no group' },
    ...(groupsQuery.data?.items ?? []).map((g) => ({
      value: String(g.id),
      label: g.name,
    })),
  ];

  const tickedStudentIds = useMemo(
    () => [...selectedIds].map(Number).filter((n) => Number.isFinite(n) && n > 0),
    [selectedIds],
  );
  const tickedPassedStudents = useMemo(() => tickedStudentIds.map((id) => ({ id })), [tickedStudentIds]);

  const filterControls = (
    <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
      <Select
        label="Payment"
        value={filters.payment ?? ''}
        onChange={(v) => updateFilter('payment', v)}
        options={[
          { value: '', label: 'All' },
          { value: 'due', label: 'Due' },
          { value: 'paid', label: 'Paid' },
          { value: 'pending', label: 'Pending' },
          { value: 'partial', label: 'Partially paid' },
        ]}
        wrapperClassName="md:w-[140px]"
      />
      <Select
        label="Stage"
        value={filters.stage ?? ''}
        onChange={(v) => updateFilter('stage', v)}
        options={[
          { value: '', label: 'All stages' },
          ...STAGE_ORDER.map((s) => ({ value: s, label: STAGE_LABELS[s] })),
        ]}
        wrapperClassName="md:w-[160px]"
      />
      <Select
        label="Instructor"
        value={filters.instructor_id ?? ''}
        onChange={(v) => updateFilter('instructor_id', v)}
        options={instructorOptions}
        wrapperClassName="md:w-[160px]"
      />
      <Select
        label="Group"
        value={filters.group_id ?? ''}
        onChange={(v) => updateFilter('group_id', v)}
        options={groupOptions}
        wrapperClassName="md:w-[180px]"
      />
      <Select
        label="Learner's test"
        value={filters.learners ?? ''}
        onChange={(v) => updateFilter('learners', v)}
        options={[
          { value: '', label: 'All' },
          { value: 'passed', label: 'Passed' },
          { value: 'pending', label: 'Pending' },
        ]}
        wrapperClassName="md:w-[130px]"
      />
      <Select
        label="Road Safety"
        value={filters.safety ?? ''}
        onChange={(v) => updateFilter('safety', v)}
        options={[
          { value: '', label: 'All' },
          { value: 'attended', label: 'Attended' },
          { value: 'pending', label: 'Pending' },
        ]}
        wrapperClassName="md:w-[130px]"
      />
      <DateField
        label="Test from"
        value={filters.test_from ?? ''}
        onChange={(v) => updateFilter('test_from', v)}
        wrapperClassName="md:w-[150px]"
      />
      <DateField
        label="Test to"
        value={filters.test_to ?? ''}
        onChange={(v) => updateFilter('test_to', v)}
        wrapperClassName="md:w-[150px]"
      />
      <Select
        label="WhatsApp"
        value={filters.wa ?? ''}
        onChange={(v) => updateFilter('wa', v)}
        options={[
          { value: '', label: 'All' },
          { value: 'invalid', label: 'Not on WhatsApp' },
          { value: 'blocked', label: 'Do not message' },
        ]}
        wrapperClassName="md:w-[155px]"
      />
      <Select
        label="Status"
        value={filters.status ?? ''}
        onChange={(v) => updateFilter('status', v)}
        options={[
          { value: '', label: 'Active' },
          { value: 'archived', label: 'Archived' },
          { value: 'all', label: 'All' },
        ]}
        wrapperClassName="md:w-[120px]"
      />
      <Select
        label="Sort"
        value={filters.sort ?? ''}
        onChange={(v) => updateFilter('sort', v)}
        options={[
          { value: '', label: 'Newest' },
          { value: 'name', label: 'Name' },
          { value: 'test_date', label: 'Test date' },
          { value: 'balance', label: 'Balance' },
        ]}
        wrapperClassName="md:w-[130px]"
      />
    </div>
  );

  // D-090: three types, Learning + Licence first. Four choices do not fit a phone, so it is a select there.
  const categoryControl = isPhone ? (
    <Select
      label="Type"
      value={filters.category ?? ''}
      onChange={(v) => updateFilter('category', v as StudentCategory | '')}
      options={[
        { value: '', label: 'All types' },
        ...STUDENT_CATEGORIES.map((c) => ({ value: c, label: studentCategoryLabel(c) })),
      ]}
    />
  ) : (
    <SegmentedControl
      aria-label="Type"
      value={filters.category ?? 'all'}
      onChange={(v) => updateFilter('category', v === 'all' ? '' : (v as StudentCategory))}
      options={[
        { value: 'all', label: 'All' },
        ...STUDENT_CATEGORIES.map((c) => ({ value: c, label: studentCategoryLabel(c) })),
      ]}
    />
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            Students
          </h1>
          {!studentsQuery.isLoading && !studentsQuery.isError && (
            <span className="tabular text-[14px] font-medium text-text-secondary">
              {rows.length} loaded
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            icon={<Archive className="h-4 w-4" />}
            onClick={() => navigate(`/b/${slug}/past-students`)}
          >
            Past students
          </Button>
          <Button
            variant="secondary"
            icon={<UploadCloud className="h-4 w-4" />}
            onClick={() => navigate(`/b/${slug}/students/import`)}
          >
            Import
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={openNewDialog}
          >
            Add student
          </Button>
        </div>
      </div>

      <FilterBar
        searchValue={filters.q ?? ''}
        onSearchChange={(next) => updateFilter('q', next.trim())}
        searchPlaceholder="Search name, code or phone…"
        activeCount={activeNonSearchCount}
        onClearAll={hasAnyFilter ? clearAllFilters : undefined}
        pinnedControls={categoryControl}
        filters={filterControls}
      />

      {studentsQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : studentsQuery.isError ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          message="Could not load students."
          primaryAction={{
            label: 'Try again',
            onClick: () => void studentsQuery.refetch(),
          }}
        />
      ) : rows.length === 0 ? (
        hasAnyFilter ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            message="No students match these filters."
            primaryAction={{
              label: 'Clear filters',
              onClick: clearAllFilters,
            }}
          />
        ) : (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            message="No students yet. Add your first student or import a list."
            primaryAction={{
              label: 'Add student',
              icon: <Plus className="h-4 w-4" />,
              onClick: openNewDialog,
            }}
            secondaryAction={{
              label: 'Import',
              icon: <UploadCloud className="h-4 w-4" />,
              onClick: () => navigate(`/b/${slug}/students/import`),
            }}
          />
        )
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(r) => String(r.id)}
            selectable
            selectedIds={selectedIds}
            onSelectionChange={handleSelectionChange}
            maxSelection={MAX_SELECTION}
            bulkActions={
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isOffline}
                  onClick={() => setLearnersDateOpen(true)}
                >
                  Set learner&apos;s test date
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isOffline}
                  onClick={() => setLearnersOpen(true)}
                >
                  Mark learner&apos;s test passed
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isOffline}
                  onClick={() => setTestDateOpen(true)}
                >
                  Set test date
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isOffline}
                  onClick={() => setAddToGroupOpen(true)}
                >
                  Add to group
                </Button>
                <Button
                  variant="whatsapp"
                  size="sm"
                  disabled={isOffline}
                  onClick={() => setRemindOpen(true)}
                >
                  Remind
                </Button>
              </>
            }
            onRowClick={(r) => navigate(`/b/${slug}/students/${r.id}`)}
            rowActions={(r) => [
              {
                id: 'view',
                label: 'View',
                variant: 'ghost',
                onClick: () => navigate(`/b/${slug}/students/${r.id}`),
              },
              {
                id: 'pay',
                label: 'Pay',
                variant: 'ghost',
                title: 'Record payment',
                iconOnly: true,
                icon: <IndianRupee className="h-4 w-4" />,
                onClick: () =>
                  setSearchParams(
                    (prev) => {
                      const next = new URLSearchParams(prev);
                      next.set('pay', String(r.id));
                      return next;
                    },
                    { replace: true },
                  ),
              },
            ]}
            aria-label="Students list"
          />

          <LoadMore
            count={rows.length}
            hasMore={Boolean(studentsQuery.hasNextPage)}
            loading={studentsQuery.isFetchingNextPage}
            onLoadMore={() => void studentsQuery.fetchNextPage()}
          />
        </>
      )}

      {(isNewOpen || editId !== null) && (
        <StudentFormDialog
          open={isNewOpen || editId !== null}
          keys={createKeys.current}
          onOpenChange={(open) => {
            if (!open) closeFormDialog();
          }}
          slug={slug}
          mode={editId !== null ? 'edit' : 'create'}
          studentId={editId}
          replaceOnCreate={isUrlNewOpen}
          onGroupMismatch={movePrompt.offer}
        />
      )}
      {movePrompt.dialog}

      <LearnersPassedDialog
        slug={slug}
        students={tickedPassedStudents}
        open={learnersOpen}
        onOpenChange={setLearnersOpen}
        onDone={() => setSelectedIds(new Set())}
      />

      <TestDateDialog
        slug={slug}
        studentIds={tickedStudentIds}
        open={testDateOpen}
        onOpenChange={setTestDateOpen}
        onDone={() => setSelectedIds(new Set())}
      />

      <TestDateDialog
        slug={slug}
        kind="learners"
        studentIds={tickedStudentIds}
        open={learnersDateOpen}
        onOpenChange={setLearnersDateOpen}
        onDone={() => setSelectedIds(new Set())}
      />

      <AddToGroupDialog
        slug={slug}
        studentIds={tickedStudentIds}
        open={addToGroupOpen}
        onOpenChange={setAddToGroupOpen}
        onDone={() => setSelectedIds(new Set())}
      />

      <RemindManyDialog
        slug={slug}
        studentIds={tickedStudentIds}
        fixedScopeToStudents
        open={remindOpen}
        onOpenChange={setRemindOpen}
        onDone={() => setSelectedIds(new Set())}
      />
    </div>
  );
}
