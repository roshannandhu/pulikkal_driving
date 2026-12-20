import { formatINR } from '@pulikkal/shared/money';
import { TEMPLATE_DEFAULTS } from '@pulikkal/shared/template-defaults';
import { Bell, Eye, IndianRupee, MessageCircle, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import {
  formatStageBadge,
  OUTBOX_STATUS_BADGE,
  PAYMENT_STATUS_BADGE,
  type StudentStage,
} from './badge-tones';
import { Button, ButtonGroup } from './Button';
import { Card, CardBody, CardHeader, CardTitle } from './Card';
import { ConfirmDialog } from './ConfirmDialog';
import { DataTable, type DataTableColumn } from './DataTable';
import { Dialog, type DialogSize } from './Dialog';
import { Drawer } from './Drawer';
import { Dropzone } from './Dropzone';
import { FilterBar } from './FilterBar';
import { Gauge } from './Gauge';
import { Input } from './Input';
import { LaneDivider } from './LaneDivider';
import { LoadMore } from './LoadMore';
import { LPlate } from './LPlate';
import { ProgressBar } from './ProgressBar';
import { ProgressRing } from './ProgressRing';
import { QrCode, type QrCodeState } from './QrCode';
import { SegmentedControl } from './SegmentedControl';
import { Select } from './Select';
import { Stepper } from './Stepper';
import { Tabs } from './Tabs';
import { Timeline } from './Timeline';
import { toast } from './Toast';
import { WaPreview } from './WaPreview';

interface SampleStudentRow {
  id: string;
  code: string;
  name: string;
  category: 'learning' | 'licence_only';
  phone: string;
  stage: StudentStage;
  completed: number;
  total: number;
  balancePaise: number;
  paymentStatus: 'no_fee' | 'paid' | 'partial' | 'pending';
}

const SAMPLE_ROWS: SampleStudentRow[] = [
  { id: '1', code: 'PLK-001', name: 'Ameer Khan', category: 'learning', phone: '+91 98470 55001', stage: 'learners_passed', completed: 12, total: 25, balancePaise: 500000, paymentStatus: 'partial' },
  { id: '2', code: 'PLK-002', name: 'Ananya Menon', category: 'learning', phone: '+91 98470 55002', stage: 'test_scheduled', completed: 24, total: 25, balancePaise: 0, paymentStatus: 'paid' },
  { id: '3', code: 'PLK-003', name: 'Basil Joseph', category: 'licence_only', phone: '+91 98470 55003', stage: 'enrolled', completed: 0, total: 0, balancePaise: 250000, paymentStatus: 'pending' },
  { id: '4', code: 'PLK-004', name: 'Deepa Nair', category: 'learning', phone: '+91 98470 55004', stage: 'test_passed', completed: 25, total: 25, balancePaise: 0, paymentStatus: 'paid' },
  { id: '5', code: 'PLK-005', name: 'Fathima Beevi', category: 'learning', phone: '+91 98470 55005', stage: 'learners_applied', completed: 6, total: 25, balancePaise: 700000, paymentStatus: 'partial' },
  { id: '6', code: 'PLK-006', name: 'Thiruvananthapuram Ramachandran Subramanian', category: 'learning', phone: '+91 98470 55006', stage: 'test_failed', completed: 25, total: 25, balancePaise: 100000000, paymentStatus: 'pending' },
  { id: '7', code: 'PLK-007', name: 'Haneef Mohammed', category: 'learning', phone: '+91 98470 55007', stage: 'enrolled', completed: 0, total: 25, balancePaise: 1000000, paymentStatus: 'pending' },
  { id: '8', code: 'PLK-008', name: 'Isha Thomas', category: 'licence_only', phone: '+91 98470 55008', stage: 'licence_issued', completed: 0, total: 0, balancePaise: 0, paymentStatus: 'paid' },
  { id: '9', code: 'PLK-009', name: 'Jithin Raj', category: 'learning', phone: '+91 98470 55009', stage: 'learners_passed', completed: 18, total: 25, balancePaise: 200000, paymentStatus: 'partial' },
  { id: '10', code: 'PLK-010', name: 'Kavya Krishnan', category: 'learning', phone: '+91 98470 55010', stage: 'test_scheduled', completed: 22, total: 25, balancePaise: 300000, paymentStatus: 'partial' },
  { id: '11', code: 'PLK-011', name: 'Manu Varghese', category: 'learning', phone: '+91 98470 55011', stage: 'enrolled', completed: 3, total: 25, balancePaise: 0, paymentStatus: 'no_fee' },
  { id: '12', code: 'PLK-012', name: 'Neha Suresh', category: 'learning', phone: '+91 98470 55012', stage: 'learners_applied', completed: 10, total: 25, balancePaise: 450000, paymentStatus: 'partial' },
];

const IMPORT_STEPS = [
  { id: 'file', label: 'File' },
  { id: 'columns', label: 'Columns' },
  { id: 'check', label: 'Check' },
  { id: 'import', label: 'Import' },
];

const LICENCE_STAGES = [
  { id: 's1', label: 'Enrolled' },
  { id: 's2', label: "Learner's applied" },
  { id: 's3', label: "Learner's passed" },
  { id: 's4', label: 'Test scheduled' },
  { id: 's5', label: 'Test passed' },
  { id: 's6', label: 'Licence issued' },
];

/**
 * Stage F05 gallery section rendered inside `/dev/components`.
 * Shows overlays, toasts, data table (cards on phone), filter bar, tabs, stepper,
 * dropzone, signature ring/gauge, timeline, lane divider, WhatsApp preview, and QR code.
 */
export function GalleryPart2Section() {
  // Overlays
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogSize, setDialogSize] = useState<DialogSize>('md');
  const [dialogDirty, setDialogDirty] = useState(false);
  const [longFormOpen, setLongFormOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [softConfirmOpen, setSoftConfirmOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Data table & filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [sortBy, setSortBy] = useState<string>('code');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Tabs & stepper
  const [activeTab, setActiveTab] = useState('overview');
  const [stepIdx, setStepIdx] = useState(1);

  // QR states
  const [qrState, setQrState] = useState<QrCodeState>('showing');
  const [qrPayload, setQrPayload] = useState('pulikkal-demo-qr-payload-v1');
  const qrExpiry = useMemo(() => new Date(Date.now() + 48000).toISOString(), []);

  // File dropzone readout
  const [pickedFile, setPickedFile] = useState<string>('None selected yet');

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = SAMPLE_ROWS.filter((row) => {
      if (categoryFilter !== 'all' && row.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'balance') return (a.balancePaise - b.balancePaise) * mul;
      return a.code.localeCompare(b.code) * mul;
    });
  }, [search, categoryFilter, sortBy, sortDir]);

  const columns: DataTableColumn<SampleStudentRow>[] = [
    {
      id: 'name',
      header: 'Student',
      cardRole: 'title',
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2">
          <Avatar name={row.name} size={32} />
          <LPlate size={16} variant={row.category === 'learning' ? 'learning' : 'licence'} />
          <span className="min-w-0 break-words font-semibold text-text">{row.name}</span>
        </div>
      ),
    },
    {
      id: 'code',
      header: 'Code / phone',
      sortable: true,
      cardRole: 'subtitle',
      cell: (row) => (
        <span className="tabular text-[12px] text-text-muted">
          {row.code} · {row.phone}
        </span>
      ),
    },
    {
      id: 'progress',
      header: 'Classes',
      cardRole: 'meta',
      cell: (row) =>
        row.category === 'learning' ? (
          <ProgressRing completed={row.completed} total={row.total} size="sm" label={`${row.name} classes`} />
        ) : (
          <span className="text-[12px] text-text-muted">Licence Only</span>
        ),
    },
    {
      id: 'stage',
      header: 'Stage',
      cardRole: 'badge',
      cell: (row) => {
        const stage = formatStageBadge(row.stage, '27 Dec');
        const pay = PAYMENT_STATUS_BADGE[row.paymentStatus];
        return (
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={stage.tone}>{stage.label}</Badge>
            <Badge tone={pay.tone}>{pay.label}</Badge>
          </div>
        );
      },
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'right',
      sortable: true,
      cardRole: 'value',
      cell: (row) => (
        <span className={row.balancePaise > 0 ? 'tabular font-semibold text-danger-text' : 'tabular text-text-secondary'}>
          {formatINR(row.balancePaise)}
        </span>
      ),
    },
  ];

  const reportColumns: DataTableColumn<SampleStudentRow>[] = [
    { id: 'code', header: 'Code', cardRole: 'hidden', cell: (r) => <span className="tabular">{r.code}</span> },
    { id: 'name', header: 'Student name', cardRole: 'hidden', cell: (r) => r.name },
    { id: 'phone', header: 'Phone', cardRole: 'hidden', cell: (r) => <span className="tabular">{r.phone}</span> },
    { id: 'classes', header: 'Classes', align: 'right', cardRole: 'hidden', cell: (r) => `${r.completed}/${r.total}` },
    { id: 'balance', header: 'Balance', align: 'right', cardRole: 'hidden', cell: (r) => formatINR(r.balancePaise) },
  ];

  return (
    <div className="space-y-6">
      {/* Overlays & feedback */}
      <section aria-labelledby="sec-overlays" className="space-y-4">
        <h2 id="sec-overlays" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
          Dialogs, drawers &amp; toasts (CMP-Dialog, CMP-ConfirmDialog, CMP-Drawer, CMP-Toast)
        </h2>
        <Card>
          <CardBody className="flex flex-wrap gap-2">
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <Button
                key={sz}
                variant="secondary"
                onClick={() => {
                  setDialogSize(sz);
                  setDialogDirty(false);
                  setDialogOpen(true);
                }}
              >
                Open {sz} dialog
              </Button>
            ))}
            <Button
              variant="secondary"
              onClick={() => {
                setDialogSize('md');
                setDialogDirty(true);
                setLongFormOpen(true);
              }}
            >
              Open long dirty form sheet
            </Button>
            <Button variant="danger-outline" onClick={() => setConfirmOpen(true)}>
              Confirm with reason
            </Button>
            <Button variant="secondary" onClick={() => setSoftConfirmOpen(true)}>
              Soft-rule confirm
            </Button>
            <Button variant="dark" icon={<Bell className="h-4 w-4" />} onClick={() => setDrawerOpen(true)}>
              Open drawer
            </Button>
            <Button variant="primary" onClick={() => toast.success('Payment saved. Receipt PLK-R-000142.')}>
              Success toast
            </Button>
            <Button variant="secondary" onClick={() => toast.info('Reminder queued for 3 students.')}>
              Info toast
            </Button>
            <Button variant="danger-outline" onClick={() => toast.error('Could not reach the server. Try again.')}>
              Error toast
            </Button>
          </CardBody>
        </Card>
      </section>

      {/* Signature Rings, Bars, Gauges */}
      <section aria-labelledby="sec-signatures" className="space-y-4">
        <h2 id="sec-signatures" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
          Rings, progress bars &amp; gauges (CMP-ProgressRing, CMP-ProgressBar, CMP-Gauge)
        </h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Progress rings (0, 12, 25 of 25 · continuous 50 · spinner)</CardTitle>
            </CardHeader>
            <CardBody className="space-y-5">
              <div className="flex flex-wrap items-center justify-around gap-4">
                <ProgressRing completed={0} total={25} size="lg" label="0 of 25 classes" />
                <ProgressRing completed={12} total={25} size="lg" label="12 of 25 classes" />
                <ProgressRing completed={25} total={25} size="lg" label="25 of 25 classes" />
              </div>
              <div className="flex flex-wrap items-center gap-6 border-t border-border pt-4">
                <ProgressRing completed={8} total={25} size="sm" label="Small ring" />
                <ProgressRing completed={12} total={25} size="md" label="Medium ring" />
                <ProgressRing completed={30} total={50} size="lg" label="50 total continuous" />
                <ProgressRing variant="spinner" size="md" label="Loading session" />
              </div>
              <div className="space-y-3 border-t border-border pt-4">
                <ProgressBar value={50} max={100} label="Fee paid" valueText="₹5,000 of ₹10,000" />
                <ProgressBar value={100} max={100} size="lg" label="Completed fee" />
                <ProgressBar value={85} max={100} variant="usage" label="Hourly WhatsApp usage" />
              </div>
            </CardBody>
          </Card>

          <Card variant="dark">
            <CardHeader dark>
              <CardTitle className="text-white">Speedometer gauges (0%, 60%, 100%, usage)</CardTitle>
            </CardHeader>
            <CardBody className="flex flex-wrap items-center justify-around gap-6">
              <Gauge value={0} label="Collection" size="sm" />
              <Gauge value={60} label="Collection" size="md" />
              <Gauge value={100} label="Collection" size="md" />
              <Gauge value={82} label="Today (usage)" variant="usage" size="sm" />
              <Gauge value={100} label="Daily limit hit" variant="usage" size="sm" />
            </CardBody>
          </Card>
        </div>
      </section>

      {/* Tabs, Stepper, Dropzone */}
      <section aria-labelledby="sec-nav-parts" className="space-y-4">
        <h2 id="sec-nav-parts" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
          Tabs, stepper &amp; dropzone (CMP-Tabs, CMP-Stepper, CMP-Dropzone)
        </h2>
        <Card>
          <CardBody className="space-y-6">
            <Tabs
              aria-label="Student profile tabs"
              value={activeTab}
              onValueChange={setActiveTab}
              items={[
                { value: 'overview', label: 'Overview', content: <p className="text-[14px] text-text-secondary">Overview panel content.</p> },
                { value: 'payments', label: 'Payments', count: 4, content: <p className="text-[14px] text-text-secondary">Payments panel content.</p> },
                { value: 'classes', label: 'Classes', count: 12, content: <p className="text-[14px] text-text-secondary">Classes panel content.</p> },
                { value: 'documents', label: 'Documents', count: 2, content: <p className="text-[14px] text-text-secondary">Documents panel content.</p> },
                { value: 'messages', label: 'Messages', count: 7, content: <p className="text-[14px] text-text-secondary">Messages panel content.</p> },
                { value: 'history', label: 'History', content: <p className="text-[14px] text-text-secondary">History panel content.</p> },
              ]}
            />

            <LaneDivider />

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-text">Import wizard stepper</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setStepIdx((i) => Math.max(0, i - 1))}>
                    Previous
                  </Button>
                  <Button size="sm" variant="dark" onClick={() => setStepIdx((i) => Math.min(IMPORT_STEPS.length - 1, i + 1))}>
                    Next step
                  </Button>
                </div>
              </div>
              <Stepper steps={IMPORT_STEPS} currentIndex={stepIdx} />
              <p className="pt-2 text-[13px] font-semibold text-text">Read-only licence status stepper</p>
              <Stepper steps={LICENCE_STAGES} currentIndex={3} variant="status" />
            </div>

            <LaneDivider />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Dropzone
                accept="image/*"
                photoMode
                label="Drop bill photo or click to upload"
                caption="JPEG or PNG, resized before upload."
                onFileSelect={(file) => setPickedFile(`Photo: ${file.name}`)}
              />
              <Dropzone
                accept=".csv,.xlsx"
                label="Drop student spreadsheet (.csv or .xlsx)"
                caption="Up to 2,000 rows per import."
                onFileSelect={(file) => setPickedFile(`Spreadsheet: ${file.name}`)}
              />
            </div>
            <p className="text-[12px] text-text-muted">Last chosen file: {pickedFile}</p>
          </CardBody>
        </Card>
      </section>

      {/* DataTable + FilterBar + LoadMore */}
      <section aria-labelledby="sec-table" className="space-y-4">
        <h2 id="sec-table" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
          Data table &amp; filter bar (CMP-DataTable, CMP-FilterBar, CMP-LoadMore)
        </h2>
        <div className="space-y-3">
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search name, code or phone"
            activeCount={categoryFilter === 'all' ? 0 : 1}
            onClearAll={() => {
              setSearch('');
              setCategoryFilter('all');
            }}
            pinnedControls={
              <SegmentedControl
                aria-label="Student category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'learning', label: 'Learning' },
                  { value: 'licence_only', label: 'Licence' },
                ]}
              />
            }
            filters={
              <Select
                label="Sample stage filter"
                value="all"
                onChange={() => undefined}
                options={[
                  { value: 'all', label: 'Any stage' },
                  { value: 'learners_passed', label: "Learner's passed" },
                ]}
              />
            }
          />
          <DataTable
            aria-label="Sample students"
            columns={columns}
            rows={filteredRows}
            getRowId={(r) => r.id}
            sortBy={sortBy}
            sortDir={sortDir}
            onSortChange={(col) => {
              if (sortBy === col) {
                setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
              } else {
                setSortBy(col);
                setSortDir('asc');
              }
            }}
            selectable
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            bulkActions={
              <Button variant="whatsapp" size="sm" icon={<MessageCircle className="h-4 w-4" />} onClick={() => toast.info(`Would remind ${selectedIds.size} students.`)}>
                Remind
              </Button>
            }
            rowActions={(row) => [
              { id: 'view', label: 'View', icon: <Eye className="h-4 w-4" />, onClick: () => toast.info(`Opened ${row.code}`) },
              { id: 'pay', label: 'Pay', icon: <IndianRupee className="h-4 w-4" />, onClick: () => toast.info(`Record payment for ${row.name}`) },
              { id: 'archive', label: 'Archive', variant: 'danger-outline', icon: <Trash2 className="h-4 w-4" />, onClick: () => setConfirmOpen(true) },
            ]}
          />
          <LoadMore
            count={filteredRows.length}
            hasMore={filteredRows.length >= 12}
            onLoadMore={() => toast.info('All 12 sample rows are already loaded.')}
          />

          <p className="pt-2 text-[13px] font-semibold text-text-secondary">
            Report `scroll` variant (keeps columns on phones with sticky first column)
          </p>
          <DataTable
            aria-label="Sample report table"
            variant="scroll"
            columns={reportColumns}
            rows={SAMPLE_ROWS.slice(0, 5)}
            getRowId={(r) => `rep-${r.id}`}
          />
        </div>
      </section>

      {/* Timeline, WaPreview, QrCode */}
      <section aria-labelledby="sec-comms" className="space-y-4">
        <h2 id="sec-comms" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
          Timeline, WhatsApp preview &amp; QR code (CMP-Timeline, CMP-WaPreview, CMP-QrCode)
        </h2>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Timeline (lane-stripe spine)</CardTitle>
            </CardHeader>
            <CardBody>
              <Timeline
                items={[
                  { id: 't1', title: 'Course completed', meta: 'Arun Kumar · 20 Dec 2026, 4:15 pm', tone: 'success', note: '25 / 25 classes finished.' },
                  { id: 't2', title: 'Class corrected (−1)', meta: 'Priya Nair · 19 Dec 2026, 11:00 am', tone: 'warning', note: 'Marked by mistake on wrong student.', details: <p>Before: 25 · After: 24</p> },
                  { id: 't3', title: 'Payment recorded · ₹5,000', meta: 'Priya Nair · 18 Dec 2026, 2:30 pm', tone: 'default', details: <p>Receipt: PLK-R-000142 · UPI</p> },
                  { id: 't4', title: 'Student enrolled', meta: 'Priya Nair · 10 Dec 2026, 9:45 am', tone: 'neutral' },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>WhatsApp preview (Malayalam)</CardTitle>
            </CardHeader>
            <CardBody className="flex justify-center">
              <WaPreview
                branchName="Pulikkal Motor Driving School"
                body={TEMPLATE_DEFAULTS.welcome}
                statusBadge={OUTBOX_STATUS_BADGE.failed}
                manualLink="https://wa.me/919847055000?text=Hello"
                onCopy={() => toast.success('Message copied.')}
                onMarkSent={() => toast.success('Marked as sent by hand.')}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>QR linking &amp; pairing code</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(['waiting', 'showing', 'refreshed', 'timed_out', 'connected'] as const).map((st) => (
                  <Badge
                    key={st}
                    variant="chip"
                    active={qrState === st}
                    onClick={() => {
                      setQrState(st);
                      if (st === 'refreshed') {
                        setQrPayload(`pulikkal-demo-qr-${Date.now()}`);
                      }
                    }}
                  >
                    {st}
                  </Badge>
                ))}
              </div>
              <QrCode
                state={qrState}
                payload={qrPayload}
                expiresAt={qrExpiry}
                linkedPhone="+91 98470 55000"
                onRetry={() => setQrState('showing')}
              />
              <LaneDivider />
              <QrCode
                variant="code"
                state={qrState === 'waiting' ? 'waiting' : qrState === 'timed_out' ? 'timed_out' : qrState === 'connected' ? 'connected' : 'showing'}
                pairingCode="ABCD1234"
                linkedPhone="+91 98470 55000"
                onRetry={() => setQrState('showing')}
              />
            </CardBody>
          </Card>
        </div>
      </section>

      {/* Dialog instances */}
      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        size={dialogSize}
        dirty={dialogDirty}
        title={`Sample ${dialogSize.toUpperCase()} dialog`}
        description="Centered on tablet/desktop, bottom sheet below 768 px."
        footer={
          <ButtonGroup className="flex-col-reverse items-stretch gap-2 md:flex-row md:items-center md:justify-end">
            <Button variant="secondary" fullWidth={false} onClick={() => setDialogOpen(false)}>
              Close
            </Button>
            <Button variant="primary" onClick={() => { toast.success('Saved.'); setDialogOpen(false); }}>
              Save changes
            </Button>
          </ButtonGroup>
        }
      >
        <p className="text-[14px] leading-[1.5] text-text-secondary">
          Resize below 768 px to see this dialog slide up from the bottom edge as a sheet with a sticky footer.
        </p>
      </Dialog>

      <Dialog
        open={longFormOpen}
        onOpenChange={setLongFormOpen}
        dirty
        title="Long dirty form (sheet scroll check)"
        description="Closing asks Discard changes? because dirty is true."
        footer={
          <ButtonGroup className="flex-col-reverse items-stretch gap-2 md:flex-row md:items-center md:justify-end">
            <Button variant="secondary" onClick={() => setLongFormOpen(false)}>
              Close
            </Button>
            <Button variant="primary" onClick={() => { toast.success('Saved.'); setLongFormOpen(false); }}>
              Save student
            </Button>
          </ButtonGroup>
        }
      >
        <div className="space-y-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Input
              key={idx}
              label={`Field ${idx + 1}`}
              placeholder={`Sample input ${idx + 1}`}
            />
          ))}
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Cancel this payment?"
        consequence="The payment stays on record as Cancelled and the student's balance will return."
        confirmLabel="Cancel payment"
        confirmVariant="danger-outline"
        requireReason
        onConfirm={(reason) => {
          toast.success(`Cancelled: ${reason}`);
          setConfirmOpen(false);
        }}
      />

      <ConfirmDialog
        open={softConfirmOpen}
        onOpenChange={setSoftConfirmOpen}
        softRules={[
          { code: 'DUPLICATE_PHONE', message: 'Ameer Khan (PLK-001) already uses +91 98470 55001.' },
          { code: 'TEST_BEFORE_30_DAYS', message: 'Less than 30 days have passed since enrolment.' },
        ]}
        onConfirm={() => {
          toast.info('Continued anyway.');
          setSoftConfirmOpen(false);
        }}
      />

      <Drawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Alerts"
        description="Items needing attention in this branch."
      >
        <div className="space-y-3">
          <div className="rounded-sm border border-warning-border bg-warning-soft p-3 text-[13px] text-warning-text">
            3 students have their driving test within 7 days with fees due.
          </div>
          <div className="rounded-sm border border-red-border bg-red-soft p-3 text-[13px] text-danger-text">
            1 WhatsApp message failed and needs manual follow-up.
          </div>
        </div>
      </Drawer>
    </div>
  );
}
