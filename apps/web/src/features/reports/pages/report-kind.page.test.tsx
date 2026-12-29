import { todayIST } from '@pulikkal/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';
import { computeRangeDates } from '../labels';

describe('SCR-REPORTS detail (F12-S13)', () => {
  setupMockApp('demo');

  it('sends Monday of this IST week to today when This week is selected', async () => {
    const { router } = renderAt('/b/pulikkal/reports/collections', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Collections' })).toBeInTheDocument();

    const spy = vi.spyOn(api, 'epRep01');
    try {
      const rangeSelect = screen.getByLabelText('Range');
      fireEvent.change(rangeSelect, { target: { value: 'this_week' } });

      const expected = computeRangeDates('this_week', todayIST());
      await waitFor(() => {
        expect(router.state.location.search).toContain('range=this_week');
        expect(spy).toHaveBeenCalledWith(
          'collections',
          expect.objectContaining({
            from: expected.from,
            to: expected.to,
          }),
        );
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('shows validation error and sends nothing when Custom end date is before start date', async () => {
    renderAt('/b/pulikkal/reports/collections', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Collections' })).toBeInTheDocument();

    const rangeSelect = screen.getByLabelText('Range');
    fireEvent.change(rangeSelect, { target: { value: 'custom' } });

    const fromInput = screen.getByLabelText('From');
    const toInput = screen.getByLabelText('To');

    const spy = vi.spyOn(api, 'epRep01');
    try {
      fireEvent.change(fromInput, { target: { value: '2026-12-20' } });
      fireEvent.change(toInput, { target: { value: '2026-12-10' } });

      expect(
        (await screen.findAllByText('The end date must be on or after the start date.')).length,
      ).toBeGreaterThanOrEqual(1);

      const invalidCalls = spy.mock.calls.filter(
        ([, q]) => q?.from === '2026-12-20' && q?.to === '2026-12-10',
      );
      expect(invalidCalls).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('renders money columns formatted as rupees with the bold totals row from the API', async () => {
    const spy = vi.spyOn(api, 'epRep01').mockResolvedValue({
      kind: 'collections',
      from: '2026-12-01',
      to: '2026-12-21',
      columns: [
        { key: 'date', label: 'Date', type: 'date' },
        { key: 'receipt_no', label: 'Receipt', type: 'text' },
        { key: 'amount_paise', label: 'Amount', type: 'money' },
      ],
      rows: [{ date: '2026-12-20', receipt_no: 'PLK-0001', amount_paise: 500050 }],
      totals: { date: null, receipt_no: 'Total', amount_paise: 500050 },
    });

    try {
      renderAt('/b/pulikkal/reports/collections', 'staff.a@test');
      expect(await screen.findByText('20 Dec 2026')).toBeInTheDocument();
      expect(screen.getAllByText('₹5,000.50').length).toBe(2);
      expect(screen.getByText('Total').closest('tr')).toHaveClass('font-bold');
    } finally {
      spy.mockRestore();
    }
  });

  it('shows Page not found for an unknown report kind', async () => {
    renderAt('/b/pulikkal/reports/does-not-exist', 'staff.a@test');
    expect(await screen.findByText(/Page not found/i)).toBeInTheDocument();
  });

  it('omits date controls on dues and renders Group and Category filters', async () => {
    renderAt('/b/pulikkal/reports/dues', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Dues' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Range')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Group')).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toBeInTheDocument();
  });

  it('exports CSV without making a network request and calls window.print on Print', async () => {
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const createUrlMock = vi.fn(() => 'blob:mock-csv');
    const revokeUrlMock = vi.fn();
    URL.createObjectURL = createUrlMock;
    URL.revokeObjectURL = revokeUrlMock;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    try {
      renderAt('/b/pulikkal/reports/collections', 'staff.a@test');
      expect(await screen.findByRole('heading', { name: 'Collections' })).toBeInTheDocument();
      const exportBtn = screen.getByRole('button', { name: 'Export CSV' });
      await waitFor(() => expect(exportBtn).not.toBeDisabled());

      const repSpy = vi.spyOn(api, 'epRep01');
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      try {
        fireEvent.click(exportBtn);
        expect(createUrlMock).toHaveBeenCalledTimes(1);
        expect(clickSpy).toHaveBeenCalledTimes(1);
        // The address is released 30 s later (downloadBlob, lib/csv-export.test.ts).
        expect(revokeUrlMock).not.toHaveBeenCalled();
        expect(repSpy).toHaveBeenCalledTimes(0);
        expect(fetchSpy).toHaveBeenCalledTimes(0);
        expect(await screen.findByText('File saved.')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Print' }));
        expect(printSpy).toHaveBeenCalledTimes(1);
      } finally {
        repSpy.mockRestore();
        fetchSpy.mockRestore();
      }
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      clickSpy.mockRestore();
      printSpy.mockRestore();
    }
  });
});
