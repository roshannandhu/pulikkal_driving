import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import { ConfirmDialog } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { Dialog } from './Dialog';
import { Drawer } from './Drawer';
import { Dropzone } from './Dropzone';
import { FilterBar } from './FilterBar';
import { Gauge } from './Gauge';
import { LaneDivider } from './LaneDivider';
import { LoadMore } from './LoadMore';
import { ProgressBar } from './ProgressBar';
import { ProgressRing } from './ProgressRing';
import { QrCode } from './QrCode';
import { Stepper } from './Stepper';
import { Tabs } from './Tabs';
import { Timeline } from './Timeline';
import { WaPreview } from './WaPreview';

let mockIsPhone = false;

beforeAll(() => {
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('max-width: 767px') ? mockIsPhone : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

afterEach(() => {
  mockIsPhone = false;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function renderUI(ui: React.ReactElement, reduceMotion = false) {
  if (reduceMotion) {
    localStorage.setItem('pm.reduceMotion', '1');
  } else {
    localStorage.removeItem('pm.reduceMotion');
  }
  return render(
    <MemoryRouter>
      <MotionProvider>{ui}</MotionProvider>
    </MemoryRouter>,
  );
}

const ROWS = [
  { id: '1', name: 'Ameer Khan', code: 'PLK-001', balance: '₹5,000' },
  { id: '2', name: 'Ananya Menon', code: 'PLK-002', balance: '₹0' },
];

const COLUMNS = [
  { id: 'name', header: 'Name', cardRole: 'title' as const, cell: (r: (typeof ROWS)[number]) => r.name },
  { id: 'code', header: 'Code', cardRole: 'subtitle' as const, cell: (r: (typeof ROWS)[number]) => r.code },
  { id: 'balance', header: 'Balance', align: 'right' as const, cardRole: 'value' as const, cell: (r: (typeof ROWS)[number]) => r.balance },
];

describe('CMP-DataTable (T-UI-05)', () => {
  it('renders a semantic table at desktop width', () => {
    mockIsPhone = false;
    renderUI(
      <DataTable aria-label="Students" columns={COLUMNS} rows={ROWS} getRowId={(r) => r.id} />,
    );
    expect(screen.getByRole('table', { name: 'Students' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')).toHaveLength(3);
  });

  it('renders role="list" cards below 768 px, except variant="scroll"', () => {
    mockIsPhone = true;
    const { rerender } = renderUI(
      <DataTable aria-label="Students" columns={COLUMNS} rows={ROWS} getRowId={(r) => r.id} />,
    );
    expect(screen.getByRole('list', { name: 'Students' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <MotionProvider>
          <DataTable
            aria-label="Report"
            variant="scroll"
            columns={COLUMNS}
            rows={ROWS}
            getRowId={(r) => r.id}
          />
        </MotionProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('table', { name: 'Report' })).toBeInTheDocument();
  });

  it('makes scroll-variant DataTable frame keyboard-focusable with region role (D-071)', () => {
    mockIsPhone = false;
    const { rerender } = renderUI(
      <DataTable
        aria-label="Sample"
        variant="scroll"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(r) => r.id}
      />,
    );
    const region = screen.getByRole('region', { name: 'Sample' });
    expect(region).toHaveAttribute('tabindex', '0');

    rerender(
      <MemoryRouter>
        <MotionProvider>
          <DataTable
            aria-label="Sample"
            columns={COLUMNS}
            rows={ROWS}
            getRowId={(r) => r.id}
          />
        </MotionProvider>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('region', { name: 'Sample' })).not.toBeInTheDocument();
  });
});

describe('CMP-Dialog and CMP-ConfirmDialog (T-UI-06, T-UI-09)', () => {
  it('renders as bottom sheet below 768 px, closes on Esc, and handles dirty confirm', () => {
    mockIsPhone = true;
    const onOpenChange = vi.fn();
    const { rerender } = renderUI(
      <Dialog open onOpenChange={onOpenChange} title="Edit student">
        <input aria-label="Student name" />
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('data-sheet', 'true');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);

    onOpenChange.mockClear();
    rerender(
      <MemoryRouter>
        <MotionProvider>
          <Dialog open dirty onOpenChange={onOpenChange} title="Edit student">
            <input aria-label="Student name" />
          </Dialog>
        </MotionProvider>
      </MemoryRouter>,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByText('Discard changes?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('moves focus into ConfirmDialog, returns it to the opener on Esc, and to the next control when the opener is gone (D-139)', async () => {
    function Rows() {
      const [rows, setRows] = useState(['a', 'b']);
      const [target, setTarget] = useState<string | null>(null);
      return (
        <>
          <button type="button">Page start</button>
          {rows.map((r) => (
            <button key={r} type="button" onClick={() => setTarget(r)}>
              Approve {r}
            </button>
          ))}
          <ConfirmDialog
            open={target !== null}
            onOpenChange={(open) => !open && setTarget(null)}
            title="Approve?"
            confirmLabel="Approve"
            onConfirm={() => {
              setRows((list) => list.filter((x) => x !== target));
              setTarget(null);
            }}
          />
        </>
      );
    }
    renderUI(<Rows />, true);
    const approveA = screen.getByRole('button', { name: 'Approve a' });
    approveA.focus();
    fireEvent.click(approveA);
    const goBack = await screen.findByRole('button', { name: 'Go back' });
    await waitFor(() => expect(document.activeElement).toBe(goBack));

    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(approveA));

    // The row leaves the list on Approve: focus goes to the next control, not to the page body.
    fireEvent.click(approveA);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Approve b' })));
  });

  it('validates reason length in ConfirmDialog and renders soft-rule defaults', () => {
    const onConfirm = vi.fn();
    const { rerender } = renderUI(
      <ConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Cancel this payment?"
        consequence="Balance will return."
        confirmLabel="Cancel payment"
        requireReason
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel payment' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a reason between 5 and 200 characters.');
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Entered wrong student' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel payment' }));
    expect(onConfirm).toHaveBeenCalledWith('Entered wrong student');

    rerender(
      <MemoryRouter>
        <MotionProvider>
          <ConfirmDialog
            open
            onOpenChange={() => undefined}
            softRules={[{ code: 'DUPLICATE_PHONE', message: 'Number already exists.' }]}
            onConfirm={onConfirm}
          />
        </MotionProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('Please confirm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue anyway' })).toBeInTheDocument();
  });
});

describe('ProgressRing, ProgressBar, Gauge ARIA and reduced motion', () => {
  it('exposes exact ARIA roles/values and honours reduced motion', () => {
    renderUI(
      <div>
        <ProgressRing completed={12} total={25} size="lg" label="Driving classes" />
        <ProgressBar value={50} max={100} label="Fee paid" />
        <Gauge value={60} label="Collection" />
      </div>,
      true,
    );

    const bars = screen.getAllByRole('progressbar');
    expect(bars[0]).toHaveAttribute('aria-valuenow', '12');
    expect(bars[0]).toHaveAttribute('aria-valuemax', '25');
    expect(bars[1]).toHaveAttribute('aria-valuenow', '50');
    expect(bars[1]).toHaveAttribute('aria-valuemax', '100');

    const meter = screen.getByRole('meter', { name: 'Collection' });
    expect(meter).toHaveAttribute('aria-valuenow', '60');
    expect(meter).toHaveAttribute('aria-valuemin', '0');
    expect(meter).toHaveAttribute('aria-valuemax', '100');

    expect(meter.querySelector('[data-reduced="true"]')).toBeInTheDocument();
  });
});

describe('Tabs, Stepper, Dropzone, WaPreview, QrCode', () => {
  it('renders Tabs with tablist/tab/tabpanel roles and Stepper phone summary', () => {
    mockIsPhone = true;
    renderUI(
      <div>
        <Tabs
          value="a"
          onValueChange={() => undefined}
          items={[
            { value: 'a', label: 'Overview', content: <p>Overview body</p> },
            { value: 'b', label: 'Payments', count: 2, content: <p>Payments body</p> },
          ]}
        />
        <Stepper
          steps={[
            { id: '1', label: 'File' },
            { id: '2', label: 'Columns' },
          ]}
          currentIndex={1}
        />
      </div>,
    );
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByText('Step 2 of 2 · Columns')).toBeInTheDocument();
  });

  it('shows two buttons for photo Dropzone and one for spreadsheet on phones', () => {
    mockIsPhone = true;
    const { rerender } = renderUI(
      <Dropzone accept="image/*" photoMode onFileSelect={() => undefined} />,
    );
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <MotionProvider>
          <Dropzone accept=".csv,.xlsx" onFileSelect={() => undefined} />
        </MotionProvider>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: 'Take photo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();
  });

  it('renders WaPreview with lang="ml" and QrCode SVG + pairing code states', async () => {
    renderUI(
      <div>
        <WaPreview
          branchName="Pulikkal"
          body="നമസ്കാരം"
          manualLink="https://wa.me/919847055000?text=test"
          onCopy={() => undefined}
        />
        <QrCode state="showing" payload="test-qr-payload" />
        <QrCode variant="code" state="showing" pairingCode="ABCD1234" />
      </div>,
    );
    expect(screen.getByText('നമസ്കാരം')).toHaveAttribute('lang', 'ml');
    expect(screen.getByText('ABCD 1234')).toBeInTheDocument();
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'WhatsApp linking QR code' })).toBeInTheDocument();
    });
  });

  it('restores focus to opener on controlled Dialog close and avoids dirty popstate race', async () => {
    mockIsPhone = true;
    function Harness() {
      const [open, setOpen] = useState(false);
      const [dirty, setDirty] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open sheet
          </button>
          <Dialog open={open} dirty={dirty} onOpenChange={setOpen} title="Sheet form">
            <input
              aria-label="Name"
              onChange={(e) => setDirty(e.target.value.length > 0)}
            />
          </Dialog>
        </div>
      );
    }
    renderUI(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open sheet' });
    opener.focus();
    fireEvent.click(opener);
    const input = screen.getByLabelText('Name');
    fireEvent.change(input, { target: { value: 'A' } });
    // Typing must NOT trigger "Discard changes?"
    expect(screen.queryByText('Discard changes?')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByText('Discard changes?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() => {
      expect(opener).toHaveFocus();
    });
  });

  it('covers ConfirmDialog loading Esc block, FilterBar debounce/sheet, Drawer, LoadMore, Timeline, LaneDivider', () => {
    vi.useFakeTimers();
    const onConfirmOpen = vi.fn();
    const onSearch = vi.fn();
    const onLoadMore = vi.fn();
    mockIsPhone = true;
    const { unmount } = renderUI(
      <ConfirmDialog
        open
        loading
        onOpenChange={onConfirmOpen}
        title="Delete?"
        consequence="Permanent."
        onConfirm={() => undefined}
      />,
    );
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onConfirmOpen).not.toHaveBeenCalled();
    unmount();

    const { unmount: unmountDrawer } = renderUI(
      <Drawer open onOpenChange={() => undefined} title="Alerts">
        <p>Drawer body</p>
      </Drawer>,
    );
    expect(screen.getByText('Drawer body')).toBeInTheDocument();
    unmountDrawer();

    renderUI(
      <div>
        <FilterBar
          searchValue=""
          onSearchChange={onSearch}
          activeCount={2}
          filters={<div>Stage select</div>}
        />
        <LoadMore count={12} hasMore onLoadMore={onLoadMore} />
        <LaneDivider />
        <Timeline
          items={[
            { id: '1', title: 'Payment', meta: 'Priya · today', details: <p>Receipt PLK-1</p> },
          ]}
        />
      </div>,
    );

    const searchInput = screen.getByLabelText('Search…');
    fireEvent.change(searchInput, { target: { value: 'Ameer' } });
    expect(onSearch).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onSearch).toHaveBeenCalledWith('Ameer');

    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
    expect(screen.getByText('Showing 12')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByText('Receipt PLK-1')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('supports DataTable aria-sort, selection bar, and segmented vs continuous ProgressRing', () => {
    const onSort = vi.fn();
    const onSelect = vi.fn();
    mockIsPhone = false;
    renderUI(
      <div>
        <DataTable
          aria-label="Sortable"
          columns={[
            { id: 'name', header: 'Name', sortable: true, cardRole: 'title', cell: (r) => r.name },
            { id: 'balance', header: 'Balance', align: 'right', cardRole: 'value', cell: (r) => r.balance },
          ]}
          rows={ROWS}
          getRowId={(r) => r.id}
          sortBy="name"
          sortDir="asc"
          onSortChange={onSort}
          selectable
          selectedIds={new Set(['1'])}
          onSelectionChange={onSelect}
          rowActions={() => [
            { id: 'a1', label: 'View', onClick: () => undefined },
            { id: 'a2', label: 'Pay', onClick: () => undefined },
            { id: 'a3', label: 'Archive', onClick: () => undefined },
          ]}
        />
        <ProgressRing completed={10} total={25} size="lg" label="Segmented" />
        <ProgressRing completed={10} total={50} size="lg" label="Continuous" />
        <ProgressRing variant="spinner" size="sm" label="Spinning" />
      </div>,
    );
    const nameHeader = screen.getByRole('columnheader', { name: 'Name' });
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSort).toHaveBeenCalledWith('name');
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'More actions' })).toHaveLength(2);
    expect(screen.getByRole('status', { name: 'Spinning' })).toBeInTheDocument();
    const seg = screen.getByRole('progressbar', { name: 'Segmented' });
    expect(seg.querySelectorAll('path').length).toBeGreaterThan(25);
    const cont = screen.getByRole('progressbar', { name: 'Continuous' });
    expect(cont.querySelectorAll('circle').length).toBe(2);
  });
});
