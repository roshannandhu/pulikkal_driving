import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import * as csvExport from '../../../lib/csv-export';
import { renderAt, setupMockApp } from '../../../test-utils';
import { pastStudentsRows } from '../past-students-export';

// The Excel library is replaced, so the test only looks at what is handed to it.
const sheet = vi.hoisted(() => ({ data: null as unknown }));
vi.mock('write-excel-file/browser', () => ({
  default: (data: unknown) => {
    sheet.data = data;
    return { toBlob: async () => new Blob(['xlsx']) };
  },
}));

// The seed holds three past students (D-091): A14 (Learning + Licence, licence KL1020260001234, Arun),
// A15 (Licence Only, licence KL1020260000777, no instructor) and A16 (Learning, all classes done, Arun).

describe('SCR-PAST-STUDENTS (F20, D-091)', () => {
  setupMockApp('seed');

  it('lists the finished students with one folder for each instructor', async () => {
    renderAt('/b/pulikkal/past-students', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Past students' })).toBeInTheDocument();

    const table = within(await screen.findByRole('table', { name: 'Past students list' }));
    expect(table.getByText('KL1020260001234')).toBeInTheDocument();
    expect(table.getByText('KL1020260000777')).toBeInTheDocument();
    // No daily-list student is here.
    expect(table.queryByText('Aarav Nair')).not.toBeInTheDocument();

    const folders = within(screen.getByRole('navigation', { name: 'Folders' }));
    expect(folders.getByRole('button', { name: /^All\s*3$/ })).toBeInTheDocument();
    expect(folders.getByRole('button', { name: /^Arun\s*2$/ })).toBeInTheDocument();
    expect(folders.getByRole('button', { name: /^No instructor\s*1$/ })).toBeInTheDocument();
  });

  it('finds one student by licence number, and narrows the list by folder', async () => {
    renderAt('/b/pulikkal/past-students', 'staff.a@test');
    // The table is drawn again after each search, so it is looked up each time.
    const table = () => within(screen.getByRole('table', { name: 'Past students list' }));
    await waitFor(() => expect(table().getByText('KL1020260000777')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText(/licence number/i), {
      target: { value: 'KL1020260001234' },
    });
    await waitFor(() => {
      expect(table().queryByText('KL1020260000777')).not.toBeInTheDocument();
      expect(table().getByText('KL1020260001234')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/licence number/i), { target: { value: '' } });
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Folders' })).getByRole('button', {
        name: /^No instructor/,
      }),
    );
    await waitFor(() => {
      expect(table().queryByText('KL1020260001234')).not.toBeInTheDocument();
      expect(table().getByText('KL1020260000777')).toBeInTheDocument();
    });
  });

  it('an instructor never reaches it (BR-STU-16)', async () => {
    const { router } = renderAt('/b/pulikkal/past-students', 'instructor.a@test');
    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal/my-students'));
  });
});

describe('SCR-PAST-STUDENTS "Download Excel" (D-126)', () => {
  setupMockApp('seed');
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T04:30:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('saves every student of the chosen folder, with the filters of the page', async () => {
    const save = vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/past-students?instructor=none', 'staff.a@test');
    const spy = vi.spyOn(api, 'epStu01');
    await screen.findByText('KL1020260000777');

    fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    expect(await screen.findByText('File saved.')).toBeInTheDocument();

    // The page's own list asks for 50 at a time; the file asks once for pages of 200.
    const fileCalls = spy.mock.calls.filter(([q]) => q?.limit === '200');
    expect(fileCalls).toHaveLength(1);
    expect(fileCalls[0][0]).toMatchObject({ past: 'yes', instructor_id: 'none' });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toBe('pulikkal-past-students-2026-12-29.xlsx');

    // Row 1 is the heading, row 2 the labels, then one row for the one student without an instructor.
    // An empty cell is null in the sheet data.
    const rows = sheet.data as ({ value: unknown } | null)[][];
    expect(String(rows[0][0]?.value)).toContain('Past students (filtered)');
    expect(rows[1].map((c) => c?.value)).toContain('Licence number');
    expect(rows).toHaveLength(3);
    expect(rows[2].map((c) => c?.value)).toContain('KL1020260000777');
  });

  it('shows an error toast and saves nothing when the list cannot be loaded', async () => {
    const save = vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/past-students', 'staff.a@test');
    await screen.findByText('KL1020260000777');
    vi.spyOn(api, 'epStu01').mockRejectedValueOnce(new Error('offline'));

    fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    expect(await screen.findByText('Could not make the file.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('turns a student into one row: money in paise, the type and class as words, empty as null', () => {
    const [row] = pastStudentsRows([
      {
        id: 1,
        code: 'A1',
        category: 'licence_only',
        name: 'Test Student',
        whatsapp: '9000000001',
        gender: null,
        licence_class: 'LMV',
        stage: 'licence_issued',
        test_date: null,
        learners_test_date: null,
        learners_passed_on: null,
        instructor: null,
        licence_no: null,
        licence_issued_on: null,
        money: { total_fee_paise: 500000, paid_paise: 300000, balance_paise: 200000, payment_status: 'partial' },
        classes: null,
        past: true,
        wa_invalid: false,
        wa_blocked: false,
        status: 'active',
        enrol_date: '2026-01-05',
      },
    ]);
    expect(row).toMatchObject({
      code: 'A1',
      type: 'Licence Only',
      licence_class: 'LMV',
      instructor: null,
      licence_no: null,
      total_fee: 500000,
      paid: 300000,
      balance: 200000,
    });
  });
});
