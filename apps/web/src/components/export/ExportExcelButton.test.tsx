import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { renderAt, setupMockApp } from '../../test-utils';
import * as csvExport from '../../lib/csv-export';

// T-XLS-08: the library is not loaded until "Download" is pressed.
const library = vi.hoisted(() => ({ loaded: 0 }));
vi.mock('write-excel-file/browser', () => {
  library.loaded += 1;
  return { default: () => ({ toBlob: async () => new Blob(['xlsx']) }) };
});

const STAFF = 'staff.a@test';
const BUTTON = { name: 'Download Excel' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T04:30:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Presses "Download Excel", then returns the popover. */
async function openControl(index = 0) {
  fireEvent.click((await screen.findAllByRole('button', BUTTON))[index]);
  return within(await screen.findByRole('dialog'));
}

describe('CMP-ExportExcel (F24-S03, T-XLS-08, T-XLS-09)', () => {
  setupMockApp('seed');

  it('T-XLS-08 loads the library only when "Download" is pressed, then saves the file', async () => {
    const save = vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/reports/collections', STAFF);
    expect(await screen.findByRole('heading', { name: 'Collections' })).toBeInTheDocument();
    expect(library.loaded).toBe(0);

    const popover = await openControl();
    expect(library.loaded).toBe(0);
    expect(popover.getByRole('radio', { name: 'Month' })).toBeInTheDocument();
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));

    expect(await screen.findByText('File saved.')).toBeInTheDocument();
    expect(library.loaded).toBe(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toBe('pulikkal-collections-2026-12-01-to-2026-12-31.xlsx');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('T-XLS-08 keeps the popover open and shows the error toast when the file fails', async () => {
    const save = vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/reports/collections', STAFF);
    const popover = await openControl();
    vi.spyOn(api, 'epRep01').mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));

    expect(await screen.findByText('Could not make the file.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await waitFor(() => expect(popover.getByRole('button', { name: 'Download' })).toBeEnabled());
  });

  it('T-XLS-09 starts at the page month, asks once for a whole year and carries the tab filters', async () => {
    vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/money?tab=vehicle-log&month=2026-11&vehicle_no=KL10AB1234', STAFF);
    const spy = vi.spyOn(api, 'epRep01');

    let popover = await openControl();
    expect(popover.getByLabelText('Month month')).toHaveValue('11');
    expect(popover.getByLabelText('Month year')).toHaveValue('2026');
    fireEvent.click(popover.getByRole('radio', { name: 'Whole year' }));
    expect(popover.getByLabelText('Year')).toHaveValue('2026');
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));
    await screen.findByText('File saved.');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('vehicle-log', {
      vehicle_no: 'KL10AB1234',
      from: '2026-01-01',
      to: '2026-12-31',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    popover = await openControl();
    expect(popover.getByLabelText('Month month')).toHaveValue('11');
    fireEvent.change(popover.getByLabelText('Month year'), { target: { value: '2028' } });
    fireEvent.change(popover.getByLabelText('Month month'), { target: { value: '02' } });
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1]).toEqual([
      'vehicle-log',
      { vehicle_no: 'KL10AB1234', from: '2028-02-01', to: '2028-02-29' },
    ]);
  });

  it('T-XLS-09 gives the Driver expense card its own control with the same filters', async () => {
    vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/money?tab=vehicle-log&month=2026-12', STAFF);
    await screen.findByRole('heading', { name: 'Driver expense' });
    const spy = vi.spyOn(api, 'epRep01');
    const buttons = await screen.findAllByRole('button', BUTTON);
    expect(buttons).toHaveLength(2);
    const popover = await openControl(1);
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy).toHaveBeenCalledWith('driver-expense', { from: '2026-12-01', to: '2026-12-31' });
  });

  it.each([
    ['/b/pulikkal/money', 'expenses', { from: '2026-12-01', to: '2026-12-31' }],
    ['/b/pulikkal/money?tab=petrol', 'petrol', { from: '2026-12-01', to: '2026-12-31' }],
    ['/b/pulikkal/money?tab=income', 'other-income', { from: '2026-12-01', to: '2026-12-31' }],
    ['/b/pulikkal/staff', 'salary', { from: '2026-12-01', to: '2026-12-31' }],
    ['/b/pulikkal/paperwork', 'paperwork', { from: '2026-12-01', to: '2026-12-31' }],
  ] as const)('%s offers the file of kind %s for the month', async (path, kind, query) => {
    vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt(path, STAFF);
    const spy = vi.spyOn(api, 'epRep01');
    const popover = await openControl();
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy).toHaveBeenCalledWith(kind, query);
  });

  it('carries the Expenses category filter', async () => {
    vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/money?category_id=2', STAFF);
    const spy = vi.spyOn(api, 'epRep01');
    const popover = await openControl();
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy).toHaveBeenLastCalledWith('expenses', {
      category_id: '2',
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('on the staff detail page defaults to the whole year and carries the staff member', async () => {
    vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/staff/1', STAFF);
    const spy = vi.spyOn(api, 'epRep01');
    await screen.findByRole('button', { name: 'Pay' });
    const popover = await openControl();
    expect(popover.getByRole('radio', { name: 'Whole year' })).toBeChecked();
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy).toHaveBeenLastCalledWith('salary', {
      staff_id: '1',
      from: '2026-01-01',
      to: '2026-12-31',
    });
  });

  it('on a report page of D-111 carries the kind filters and shows its own filters', async () => {
    vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/reports/vehicle-log?vehicle_no=KL10AB1234', STAFF);
    expect(await screen.findByLabelText('Driver')).toBeInTheDocument();
    expect(screen.getByLabelText('Vehicle')).toBeInTheDocument();
    const spy = vi.spyOn(api, 'epRep01');
    const popover = await openControl();
    fireEvent.click(popover.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy).toHaveBeenLastCalledWith('vehicle-log', {
      vehicle_no: 'KL10AB1234',
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('the report cards include the four kinds of D-111', async () => {
    vi.spyOn(csvExport, 'downloadBlob').mockImplementation(() => {});
    renderAt('/b/pulikkal/reports', STAFF);
    for (const title of ['Other income', 'Vehicle log', 'Driver expense', 'Paperwork']) {
      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    }
  });

  it('is not on an instructor or a Vehicle In-charge screen', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', BUTTON)).not.toBeInTheDocument();
  });

  it('is not on the Vehicle In-charge screen', async () => {
    renderAt('/b/pulikkal/vehicle-log', 'vehicle.a@test');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', BUTTON)).not.toBeInTheDocument();
  });
});
