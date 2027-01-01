import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-MONEY (F12-S06)', () => {
  // The sample rows are dated from the clock; these tests read December 2026, so the date is pinned.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T04:30:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  setupMockApp('demo');

  it('shows tab from URL, Petrol columns only on Petrol tab, and API totals strip', async () => {
    renderAt('/b/pulikkal/money?tab=petrol&month=2026-12', 'staff.a@test');

    expect(await screen.findByRole('button', { name: 'Add petrol bill' })).toBeInTheDocument();
    expect(await screen.findByText('14.5 L')).toBeInTheDocument();
    expect(screen.getAllByText('KL10AB1234').length).toBeGreaterThan(0);
    expect(screen.getByText('12,200 km')).toBeInTheDocument();
    // Two petrol bills of the demo rows (₹3,300) and the three linked fuel rows of the seed's
    // vehicle log that count (₹3,850).
    expect(screen.getByText('₹7,150')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Expenses' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Expenses' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Add expense' })).toBeInTheDocument();
    });
    expect(screen.queryByText('14.5 L')).not.toBeInTheDocument();
  });

  it('cancels an entry with a reason and shows its amount struck through', async () => {
    renderAt('/b/pulikkal/money?tab=expenses&month=2026-12', 'staff.a@test');
    // A linked row (vehicle log, paperwork) has no "Cancel": the first button is an ordinary row's.
    const cancelBtns = await screen.findAllByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelBtns[0]);

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel entry' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'Wrong amount typed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel entry' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Show cancelled'));
    expect(await screen.findByText(/Cancelled: Wrong amount typed/i)).toBeInTheDocument();
  });
});

describe('SCR-MONEY: the Vehicle log tab and linked rows (F23-S06, D-110)', () => {
  // The seed dates its entries from the clock; with this date all of them are in December 2026.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T04:30:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  setupMockApp('seed');

  it('shows the month totals, by vehicle, driver expense and the entries; no "Add entry" button', async () => {
    renderAt('/b/pulikkal/money?tab=vehicle-log', 'staff.a@test');
    const entries = await screen.findByRole('table', { name: 'Vehicle log entries' });

    // Figures of docs/13 section 2, without the cancelled L03.
    expect(within(entries).getAllByRole('row')).toHaveLength(1 + 7);
    expect(screen.getByText('300 km')).toBeInTheDocument();
    expect(screen.getByText('₹3,850 · 40.5 L')).toBeInTheDocument();
    expect(screen.getAllByText('₹4,200').length).toBeGreaterThan(0);
    expect(screen.getByText('₹14')).toBeInTheDocument();

    const byVehicle = within(screen.getByRole('table', { name: 'By vehicle' }));
    const swift = within(byVehicle.getByText('Swift').closest('tr') as HTMLElement);
    expect(swift.getByText('240 km')).toBeInTheDocument();
    expect(swift.getByText('₹2,400')).toBeInTheDocument();
    expect(swift.getByText('₹10')).toBeInTheDocument();
    const bolero = within(byVehicle.getByText('Bolero').closest('tr') as HTMLElement);
    expect(bolero.getByText('₹30')).toBeInTheDocument();

    const byDriver = within(screen.getByRole('table', { name: 'Driver expense' }));
    expect(
      within(byDriver.getByText('Ravi').closest('tr') as HTMLElement).getByText('₹2,400'),
    ).toBeInTheDocument();
    expect(
      within(byDriver.getByText('Suresh').closest('tr') as HTMLElement).getAllByText('₹1,800').length,
    ).toBeGreaterThan(0);

    // Only the in-charge adds an entry; the vehicle filter lists the switched-off vehicle too.
    expect(
      screen.queryByRole('button', { name: /^Add (expense|petrol bill|income)$/ }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByLabelText('Vehicle')).getByRole('option', { name: 'Old Alto · KL10EF9012' }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Vehicle'), { target: { value: 'KL10CD5678' } });
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'Vehicle log entries' })).getAllByRole('row'),
      ).toHaveLength(1 + 1),
    );
    expect(screen.getAllByText('60 km').length).toBeGreaterThan(0);
  });

  it('cancels an entry with a reason: the entry is muted and the month totals fall', async () => {
    renderAt('/b/pulikkal/money?tab=vehicle-log&vehicle_no=KL10CD5678', 'staff.a@test');
    const entries = await screen.findByRole('table', { name: 'Vehicle log entries' });
    fireEvent.click(within(entries).getByRole('button', { name: 'Cancel' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Cancel the entry of Bolero for 19 Dec 2026?' }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Its fuel and other expenses (₹1,800) are cancelled with it and leave all totals.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel entry' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Wrong vehicle' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel entry' }));

    expect(await screen.findByText('Vehicle log entry cancelled.')).toBeInTheDocument();
    expect(await screen.findByText('No vehicle log entries this month.')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Show cancelled'));
    expect(await screen.findByText('Cancelled: Wrong vehicle')).toBeInTheDocument();
    expect(
      within(screen.getByRole('table', { name: 'Vehicle log entries' })).queryByRole('button', {
        name: 'Cancel',
      }),
    ).not.toBeInTheDocument();

    // Its Petrol row was cancelled with it: the month's petrol falls from ₹3,850 to ₹2,050.
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Petrol' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Petrol' }));
    expect(await screen.findByText('₹2,050')).toBeInTheDocument();
  });

  it('shows a "Vehicle log" badge in place of Edit and Cancel on a linked row, and opens the tab from it', async () => {
    const { router } = renderAt('/b/pulikkal/money?tab=petrol', 'staff.a@test');
    // Every money row of the seed is linked: three Petrol rows that count.
    const badges = await screen.findAllByRole('button', { name: 'Vehicle log' });
    expect(badges).toHaveLength(3);
    expect(screen.getByText('₹3,850')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();

    fireEvent.click(badges[0]);
    await waitFor(() => expect(router.state.location.search).toContain('tab=vehicle-log'));
    expect(await screen.findByRole('table', { name: 'Vehicle log entries' })).toBeInTheDocument();
  });

  it('shows a "Paperwork" badge on a job payment under Other income and opens the job from it', async () => {
    const { router } = renderAt('/b/pulikkal/money?tab=income', 'staff.a@test');
    const badges = await screen.findAllByRole('button', { name: 'Paperwork' });
    expect(badges.length).toBeGreaterThan(0);
    expect(screen.getByText('₹2,800')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();

    fireEvent.click(badges[0]);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/paperwork');
      expect(router.state.location.search).toMatch(/^\?job=\d+$/);
    });
  });
});
