import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

const RAVI = 'vehicle.a@test';

describe('SCR-VEHICLE-LOG and the Vehicle In-charge (F23-S05, D-109, D-110)', () => {
  // The seed dates its week of entries from the clock: L07 is "today − 1" = 19 Dec 2026.
  // Registered before setupMockApp, so the data is made with this date.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T04:30:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  setupMockApp('seed');

  async function openForm() {
    renderAt('/b/pulikkal', RAVI);
    const vehicle = await screen.findByLabelText(/Vehicle/);
    await waitFor(() =>
      expect(within(vehicle).getByRole('option', { name: 'Swift · KL10AB1234' })).toBeInTheDocument(),
    );
    return vehicle;
  }

  it('gives the in-charge one screen: no search, no alerts bell, no payment control, one navigation item', async () => {
    renderAt('/b/pulikkal?pay=1', RAVI);
    // renderAt installs the mock's fetch, so the spy is set after it: it sees every call the shell
    // and the screen make once the session is known.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    expect(await screen.findByRole('heading', { name: 'Vehicle log', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('To correct an entry, ask the office to cancel it. Then enter it again.')).toBeInTheDocument();

    const sidebar = screen.getByTestId('desktop-sidebar');
    const links = within(sidebar).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['Vehicle log']);
    expect(links[0]).toHaveAttribute('href', '/b/pulikkal');
    expect(within(sidebar).queryByRole('button', { name: 'Add student' })).not.toBeInTheDocument();
    expect(within(sidebar).getByText('Vehicle In-charge')).toBeInTheDocument();

    const bottom = within(screen.getByTestId('bottom-nav')).getAllByRole('button');
    expect(bottom.map((b) => b.textContent)).toEqual(['Vehicle log', 'More']);

    expect(screen.queryByTestId('topbar-search-trigger')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Search students' })).not.toBeInTheDocument();
    expect(screen.queryByText('Alerts')).not.toBeInTheDocument();
    expect(screen.queryByText(/Record payment/i)).not.toBeInTheDocument();
    // ?pay=1 opens the payment dialog for the office; here it opens nothing.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Ctrl+K does nothing: the command menu is not mounted.
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Search/i)).not.toBeInTheDocument();

    // The shell and the screen ask only for EP-VEH-01 and EP-VEH-02 (and EP-AUTH-04): no alerts,
    // no search, no settings, which the server would refuse.
    const paths = fetchSpy.mock.calls.map(([u]) => new URL(String(u), 'http://x').pathname);
    expect(paths).toContain('/api/vehicle-log');
    expect(
      paths.filter((p) => !['/api/me', '/api/vehicle-log', '/api/vehicle-log/vehicles'].includes(p)),
    ).toEqual([]);
  });

  it('returns home from every other address typed', async () => {
    for (const path of [
      '/b/pulikkal/students',
      '/b/pulikkal/students/1',
      '/b/pulikkal/my-students',
      '/b/pulikkal/money',
      '/b/pulikkal/dues',
      '/b/pulikkal/payments',
      '/b/pulikkal/paperwork',
      '/b/pulikkal/staff',
      '/b/pulikkal/settings',
      '/b/pulikkal/whatsapp/settings',
      '/b/pulikkal/audit',
      '/b/branch2',
      '/admin',
      '/admin/users',
    ]) {
      const app = renderAt(path, RAVI);
      await waitFor(() => expect(app.router.state.location.pathname).toBe('/b/pulikkal'));
      // Throws when the vehicle log is not what the address shows.
      await screen.findByRole('heading', { name: 'Vehicle log', level: 1 });
      app.unmount();
    }
  });

  it('lists only the in-charge’s own entries, a cancelled one muted with its reason', async () => {
    renderAt('/b/pulikkal', RAVI);
    const table = await screen.findByRole('table', { name: 'My entries' });
    // L01 to L07 are Ravi's (L03 cancelled); L08 is Suresh's Bolero entry.
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 7);
    expect(within(table).queryByText('Bolero')).not.toBeInTheDocument();
    expect(within(table).getByText('Cancelled: Entered twice')).toBeInTheDocument();
    expect(within(table).queryByRole('button')).not.toBeInTheDocument();
    // Totals of the six entries that count (docs/13 section 2).
    expect(screen.getByText('240 km')).toBeInTheDocument();
    expect(screen.getByText('₹2,050')).toBeInTheDocument();
    expect(screen.getByText('₹2,400')).toBeInTheDocument();
    expect(screen.queryByText('Suresh')).not.toBeInTheDocument();
    expect(screen.queryByText('Priya')).not.toBeInTheDocument();
  });

  it('checks the form before sending: vehicle, km, fuel with litres, an expense with its note', async () => {
    const vehicle = await openForm();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const save = screen.getByRole('button', { name: 'Save entry' });

    fireEvent.click(save);
    expect(await screen.findByText('Choose a vehicle.')).toBeInTheDocument();
    expect(screen.getAllByText('Enter a whole number of kilometres.')).toHaveLength(2);

    // Choosing a vehicle fills the start km with its last end km.
    fireEvent.change(vehicle, { target: { value: 'KL10AB1234' } });
    expect(screen.getByLabelText(/Start km/)).toHaveValue('45280');

    fireEvent.change(screen.getByLabelText(/End km/), { target: { value: '45000' } });
    fireEvent.click(save);
    expect(await screen.findByText('The end km cannot be less than the start km.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/End km/), { target: { value: '45330' } });
    expect(screen.getByText('Km run:').textContent).toBe('Km run: 50');

    // Fuel needs an amount and litres; an expense needs an amount and what it was for.
    fireEvent.click(screen.getByRole('switch', { name: 'Fuel bought today' }));
    expect(within(screen.getByRole('group', { name: 'Fuel' })).getByText('Petrol')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add expense' }));
    fireEvent.click(save);
    expect(await screen.findByText('Enter the litres (more than 0).')).toBeInTheDocument();
    expect(screen.getAllByText('Enter an amount above ₹0.')).toHaveLength(2);
    expect(screen.getByText('Say what the expense was for.')).toBeInTheDocument();

    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);

    // At most 10 other expenses.
    for (let i = 0; i < 9; i++) fireEvent.click(screen.getByRole('button', { name: 'Add expense' }));
    expect(screen.getAllByRole('group', { name: /^Expense \d+$/ })).toHaveLength(10);
    expect(screen.getByRole('button', { name: 'Add expense' })).toBeDisabled();
  });

  it('refuses a date that is no longer today or yesterday, without asking the server', async () => {
    const vehicle = await openForm();
    fireEvent.change(vehicle, { target: { value: 'KL10AB1234' } });
    fireEvent.change(screen.getByLabelText(/End km/), { target: { value: '45330' } });

    // The page stayed open for two days: the date chosen is now the day before yesterday.
    vi.setSystemTime(new Date('2026-12-22T04:30:00Z'));
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(
      await screen.findByText('An entry can be made for today or yesterday only.'),
    ).toBeInTheDocument();
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
  });

  it('saves an entry with fuel and an expense, then refuses a second one for the same vehicle and day', async () => {
    const vehicle = await openForm();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    expect(screen.queryByText(/Last entry|No earlier entry/)).not.toBeInTheDocument();
    fireEvent.change(vehicle, { target: { value: 'KL10AB1234' } });
    expect(screen.getByText('Last entry: 45,280 km on 19 Dec 2026')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/End km/), { target: { value: '45330' } });

    fireEvent.click(screen.getByRole('switch', { name: 'Fuel bought today' }));
    const fuel = within(screen.getByRole('group', { name: 'Fuel' }));
    fireEvent.change(fuel.getByLabelText(/Amount/), { target: { value: '1000' } });
    fireEvent.change(fuel.getByLabelText(/Litres/), { target: { value: '10' } });

    fireEvent.click(screen.getByRole('button', { name: 'Add expense' }));
    const expense = within(screen.getByRole('group', { name: 'Expense 1' }));
    fireEvent.change(expense.getByLabelText(/Amount/), { target: { value: '150' } });
    fireEvent.change(expense.getByLabelText(/What for/), { target: { value: 'Air and wash' } });
    expect(screen.getByText('Total today:').textContent).toBe('Total today: ₹1,150');

    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText('Entry saved. 50 km, ₹1,150.')).toBeInTheDocument();

    const post = fetchSpy.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(String(post?.[0])).toContain('/api/vehicle-log');
    expect(new Headers(post?.[1]?.headers).get('Idempotency-Key')).toBeTruthy();
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      log_date: '2026-12-20',
      vehicle_no: 'KL10AB1234',
      start_km: 45280,
      end_km: 45330,
      fuel: { amount_paise: 100000, litres_milli: 10000, method: 'cash' },
      other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' }],
    });

    // The form clears; the start km of that vehicle is now its new end km; the entry heads the list.
    await waitFor(() => expect(screen.getByLabelText(/Start km/)).toHaveValue('45330'));
    expect(screen.getByLabelText(/End km/)).toHaveValue('');
    expect(screen.queryByRole('group', { name: 'Expense 1' })).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'My entries' });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(1 + 8));
    expect(within(within(table).getAllByRole('row')[1]).getByText('20 Dec 2026')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/End km/), { target: { value: '45400' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(
      await screen.findByText(
        'This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong.',
      ),
    ).toBeInTheDocument();
  });

  it('asks before saving a start km that is not the last end km, and saves after "Continue anyway"', async () => {
    const vehicle = await openForm();
    fireEvent.change(vehicle, { target: { value: 'KL10CD5678' } });
    expect(screen.getByLabelText(/Start km/)).toHaveValue('82060');
    fireEvent.change(screen.getByLabelText(/Start km/), { target: { value: '82100' } });
    fireEvent.change(screen.getByLabelText(/End km/), { target: { value: '82150' } });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('Please confirm')).toBeInTheDocument();
    expect(
      within(confirm).getByText(
        'The start km is not the last end km of this vehicle (82,060 km on 19 Dec 2026). Save anyway?',
      ),
    ).toBeInTheDocument();

    fireEvent.click(within(confirm).getByRole('button', { name: 'Continue anyway' }));
    expect(await screen.findByText('Entry saved. 50 km, ₹0.')).toBeInTheDocument();
    const posts = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(JSON.parse(String(posts[1][1]?.body)).confirm).toEqual(['START_KM_MISMATCH']);
  });
});

describe('SCR-VEHICLE-LOG with no vehicle', () => {
  setupMockApp('empty');

  it('replaces the form with the empty state', async () => {
    renderAt('/b/pulikkal', RAVI);
    expect(
      await screen.findByText('No vehicles yet. Ask the office to add the vehicles in Settings.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save entry' })).not.toBeInTheDocument();
    expect(await screen.findByText('No entries this month.')).toBeInTheDocument();
  });
});
