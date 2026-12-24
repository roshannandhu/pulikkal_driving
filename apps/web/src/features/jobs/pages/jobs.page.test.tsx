import { controls } from '@pulikkal/mock-api';
import type { ErrorCode } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// The seed of docs/13 section 2: J01 Anil Kumar (received, ₹1,500, nothing paid), J02 Beena Thomas
// (submitted, ₹1,000, paid ₹500), J03 Faisal K (finished, paid in full), J04 Gopi Nair (delivered),
// J05 Hari Das (cancelled, paid ₹200), J06 Jaya Menon (delivered, balance ₹200, one cancelled payment).
const PAPERWORK = '/b/pulikkal/paperwork';
const STAFF = 'staff.a@test';

function useSeedClock() {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T04:30:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

const rowOf = (name: string) => within(screen.getByText(name).closest('tr') as HTMLElement);
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const failSave = (code: ErrorCode) => controls.set({ failNext: { on: 'save', code } });

/** Opens a job by its address and answers its dialog. */
async function openJob(id: number, customer: string, extra = '') {
  const app = renderAt(`${PAPERWORK}?job=${id}${extra}`, STAFF);
  const dialog = await screen.findByRole('dialog', { name: customer });
  await within(dialog).findByRole('region', { name: 'Payments' });
  return { ...app, dialog, inDialog: within(dialog) };
}

async function giveReason(title: string, button: string, reason: string) {
  const dialog = await screen.findByRole('dialog', { name: title });
  type(within(dialog).getByLabelText(/Reason/), reason);
  fireEvent.click(within(dialog).getByRole('button', { name: button }));
  return dialog;
}

describe('SCR-JOBS (F23-S07, D-108)', () => {
  useSeedClock();
  setupMockApp('seed');

  it('lists the jobs newest first with the totals strip, badges and row actions', async () => {
    renderAt(PAPERWORK, STAFF);
    const table = await screen.findByRole('table', { name: 'Paperwork jobs' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(1 + 6);
    expect(rows[1]).toHaveTextContent('Anil Kumar');
    expect(screen.getByText('6 loaded')).toBeInTheDocument();

    // Totals of docs/13: agreed 4,800 (the cancelled J05 left out), paid 2,800, balance 2,200.
    expect(screen.getByText('₹4,800')).toBeInTheDocument();
    expect(screen.getByText('₹2,800')).toBeInTheDocument();
    expect(screen.getByText('₹2,200')).toBeInTheDocument();

    const beena = rowOf('Beena Thomas');
    expect(beena.getByText('9847000102')).toBeInTheDocument();
    expect(beena.getByText('RC work')).toBeInTheDocument();
    expect(beena.getByText('Submitted at RTO')).toBeInTheDocument();
    expect(beena.getByRole('button', { name: 'Take payment' })).toBeInTheDocument();
    expect(rowOf('Hari Das').getByText('Cancelled')).toBeInTheDocument();

    // "Take payment" is hidden when the balance is 0 or the job is cancelled.
    for (const name of ['Faisal K', 'Gopi Nair', 'Hari Das']) {
      expect(rowOf(name).getByRole('button', { name: 'Open' })).toBeInTheDocument();
      expect(rowOf(name).queryByRole('button', { name: 'Take payment' })).not.toBeInTheDocument();
    }
    expect(rowOf('Jaya Menon').getByRole('button', { name: 'Take payment' })).toBeInTheDocument();
  });

  it('filters from the URL, and the strip follows the filter', async () => {
    const { router } = renderAt(`${PAPERWORK}?status=delivered`, STAFF);
    const table = await screen.findByRole('table', { name: 'Paperwork jobs' });
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 2);
    expect(screen.getByText('₹1,300')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('delivered');

    type(screen.getByRole('combobox', { name: 'Kind' }), 'BRAKE');
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'Paperwork jobs' })).getAllByRole('row'),
      ).toHaveLength(1 + 1),
    );
    expect(router.state.location.search).toContain('kind=BRAKE');

    type(screen.getByRole('combobox', { name: 'Kind' }), 'RC');
    expect(await screen.findByText('No jobs match these filters.')).toBeInTheDocument();
    // The filter bar has its own "Clear filters"; this is the one of the empty state.
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1)!);
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'Paperwork jobs' })).getAllByRole('row'),
      ).toHaveLength(1 + 6),
    );
    expect(router.state.location.search).toBe('');
  });

  it('refuses a date range that ends before it starts', async () => {
    renderAt(`${PAPERWORK}?from=2026-12-19&to=2026-12-01`, STAFF);
    expect(
      await screen.findByText('The end date must be on or after the start date.'),
    ).toBeInTheDocument();
  });

  it('says "Could not load the jobs." with "Try again"', async () => {
    renderAt(PAPERWORK, STAFF);
    await screen.findByRole('table', { name: 'Paperwork jobs' });
    // The next read is the list of the new filter.
    controls.set({ failNext: { on: 'load', code: 'INTERNAL' } });
    type(screen.getByRole('combobox', { name: 'Kind' }), 'RC');
    expect(await screen.findByText('Could not load the jobs.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    const table = await screen.findByRole('table', { name: 'Paperwork jobs' });
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 1);
  });

  it('opens the job, and the job with the payment dialog, from a row', async () => {
    const { router } = renderAt(PAPERWORK, STAFF);
    await screen.findByRole('table', { name: 'Paperwork jobs' });
    fireEvent.click(rowOf('Beena Thomas').getByRole('button', { name: 'Take payment' }));
    await waitFor(() => expect(router.state.location.search).toBe('?job=2&take=1'));
    const pay = await screen.findByRole('dialog', { name: 'Take payment' });
    // The amount is filled with the balance.
    expect(within(pay).getByLabelText(/Amount/)).toHaveValue('500');
  });

  it('shows the item in the sidebar, and sends an instructor to My students', async () => {
    const staff = renderAt(PAPERWORK, STAFF);
    expect((await screen.findAllByRole('link', { name: 'Paperwork' })).length).toBeGreaterThan(0);
    staff.unmount();

    const { router } = renderAt(PAPERWORK, 'instructor.a@test');
    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal/my-students'));
  });
});

describe('SCR-JOBS: empty states', () => {
  setupMockApp('empty');

  it('says "No paperwork jobs yet." with "Add job"', async () => {
    renderAt(PAPERWORK, STAFF);
    expect(await screen.findByText('No paperwork jobs yet.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add job' })).toHaveLength(2);
  });

  it('disables "Add job" with a hint when no kind is active', async () => {
    const res = await globalThis.fetch('/api/settings/paperwork_kinds', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer mock.staff.a@test',
        'Content-Type': 'application/json',
        'X-Requested-With': 'pulikkal',
      },
      body: JSON.stringify([{ code: 'RC', label: 'RC work', fee_paise: 100000, active: false }]),
    });
    expect(res.ok).toBe(true);

    renderAt(`${PAPERWORK}?new=1`, STAFF);
    expect(await screen.findByText('Add a kind of paperwork in Settings first.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add job' })).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('SCR-JOB-FORM: a new job (BR-JOB-02, BR-JOB-03)', () => {
  useSeedClock();
  setupMockApp('seed');

  it('shows the validation messages, fills the agreed fee from the kind and saves with a first payment', async () => {
    renderAt(`${PAPERWORK}?new=1`, STAFF);
    const dialog = await screen.findByRole('dialog', { name: 'Add job' });
    const d = within(dialog);
    await d.findByRole('option', { name: 'RC work' });

    fireEvent.click(d.getByRole('button', { name: 'Save job' }));
    expect(d.getByText("Enter the customer's name (2 to 80 characters).")).toBeInTheDocument();
    expect(d.getByText('Enter a 10-digit mobile number.')).toBeInTheDocument();
    expect(d.getByText('Choose the kind of work.')).toBeInTheDocument();
    expect(d.getByText('Enter 0 or more.')).toBeInTheDocument();

    type(d.getByLabelText(/Customer name/), 'Kiran Raj');
    type(d.getByLabelText(/Phone/), '9847000107');
    type(d.getByLabelText(/Vehicle number/), 'kl 10');
    expect(d.getByLabelText(/Vehicle number/)).toHaveValue('KL10');
    type(d.getByLabelText(/Vehicle number/), 'kl1');
    type(d.getByLabelText(/Kind/), 'RC');
    expect(d.getByLabelText(/Agreed fee/)).toHaveValue('1,000');
    type(d.getByLabelText(/Received on/), '2026-12-21');

    // A payment above the agreed fee, a short vehicle number and a date after today are refused.
    type(d.getByLabelText(/Amount/), '2000');
    fireEvent.click(d.getByRole('button', { name: 'Save job' }));
    expect(d.getByText('The amount is more than the balance of ₹1,000.')).toBeInTheDocument();
    expect(d.getByText('The date cannot be after today.')).toBeInTheDocument();
    expect(
      d.getByText('Enter the vehicle number (4 to 12 letters and digits), or leave it empty.'),
    ).toBeInTheDocument();

    type(d.getByLabelText(/Vehicle number/), 'kl 10 zz 9999');
    type(d.getByLabelText(/Received on/), '2026-12-20');
    type(d.getByLabelText(/Amount/), '400');
    expect(d.getByText('Balance after this: ₹600')).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(d.getByRole('button', { name: 'Save job' }));
    expect(await screen.findByText('Job saved. ₹400 received.')).toBeInTheDocument();
    const post = fetchSpy.mock.calls.find(
      ([u, init]) => String(u) === '/api/jobs' && init?.method === 'POST',
    );
    expect(JSON.parse(String(post![1]?.body))).toEqual({
      customer_name: 'Kiran Raj',
      phone: '9847000107',
      vehicle_no: 'KL10ZZ9999',
      kind: 'RC',
      agreed_fee_paise: 100000,
      received_on: '2026-12-20',
      payment: { amount_paise: 40000, method: 'cash' },
    });
    fetchSpy.mockRestore();

    // The dialog closes, the job heads the list and the strip follows: 4,800 + 1,000 and 2,800 + 400.
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'Paperwork jobs' })).getAllByRole('row')[1],
      ).toHaveTextContent('Kiran Raj'),
    );
    expect(screen.getByText('₹5,800')).toBeInTheDocument();
    expect(screen.getByText('₹3,200')).toBeInTheDocument();
  });

  it('shows the server text when the first payment is above the balance', async () => {
    renderAt(`${PAPERWORK}?new=1`, STAFF);
    const d = within(await screen.findByRole('dialog', { name: 'Add job' }));
    await d.findByRole('option', { name: 'RC work' });
    type(d.getByLabelText(/Customer name/), 'Kiran Raj');
    type(d.getByLabelText(/Phone/), '9847000107');
    type(d.getByLabelText(/Kind/), 'RC');
    failSave('AMOUNT_EXCEEDS_BALANCE');
    fireEvent.click(d.getByRole('button', { name: 'Save job' }));
    expect(await d.findByText('The amount is more than the balance of ₹1,000.')).toBeInTheDocument();
    // Without a payment the toast is the short one.
    fireEvent.click(d.getByRole('button', { name: 'Save job' }));
    expect(await screen.findByText('Job saved.')).toBeInTheDocument();
  });
});

describe('SCR-JOB-FORM: an existing job (BR-JOB-03 to 06)', () => {
  useSeedClock();
  setupMockApp('seed');

  it('shows the head, the fields and the payments; "Save changes" appears when something changed', async () => {
    const { inDialog } = await openJob(2, 'Beena Thomas');
    expect(inDialog.getByRole('listitem', { current: 'step' })).toHaveTextContent('Submitted at RTO');
    for (const label of ['Agreed', 'Paid', 'Balance']) {
      expect(inDialog.getByText(label, { selector: 'dt' })).toBeInTheDocument();
    }
    expect(inDialog.getByLabelText(/Agreed fee/)).toHaveValue('1,000');
    expect(within(inDialog.getByRole('region', { name: 'Payments' })).getByText('₹500')).toBeInTheDocument();
    expect(inDialog.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();

    // The agreed fee cannot go below what is paid.
    type(inDialog.getByLabelText(/Agreed fee/), '400');
    fireEvent.click(inDialog.getByRole('button', { name: 'Save changes' }));
    expect(
      inDialog.getByText('The agreed fee cannot be less than the ₹500 already paid.'),
    ).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    type(inDialog.getByLabelText(/Agreed fee/), '1200');
    fireEvent.click(inDialog.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    const patch = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
    // Only the changed field is sent.
    expect(JSON.parse(String(patch![1]?.body))).toEqual({ agreed_fee_paise: 120000 });
    fetchSpy.mockRestore();
    await waitFor(() =>
      expect(inDialog.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument(),
    );
    expect(inDialog.getByText('₹700')).toBeInTheDocument();
  });

  it('offers only the allowed status moves, and the badge follows a move', async () => {
    const { inDialog } = await openJob(1, 'Anil Kumar');
    const status = within(inDialog.getByRole('region', { name: 'Status' }));
    expect(status.getByRole('button', { name: 'Mark as submitted at RTO' })).toBeInTheDocument();
    expect(status.getByRole('button', { name: 'Later steps' })).toBeInTheDocument();
    expect(status.getByRole('button', { name: 'Cancel job' })).toBeInTheDocument();

    fireEvent.click(status.getByRole('button', { name: 'Mark as submitted at RTO' }));
    expect(await screen.findByText('Marked as Submitted at RTO.')).toBeInTheDocument();
    // The next step is offered; the one just taken, and any step back, is not.
    expect(await status.findByRole('button', { name: 'Mark as finished' })).toBeInTheDocument();
    expect(status.queryByRole('button', { name: 'Mark as submitted at RTO' })).not.toBeInTheDocument();
    expect(inDialog.getByRole('listitem', { current: 'step' })).toHaveTextContent('Submitted at RTO');
  });

  it('a delivered job has no status move and no "Cancel job"', async () => {
    const { inDialog } = await openJob(4, 'Gopi Nair');
    const status = within(inDialog.getByRole('region', { name: 'Status' }));
    expect(status.queryByRole('button')).not.toBeInTheDocument();
    // It is not cancelled, so its details can still be changed (BR-JOB-04).
    expect(inDialog.getByLabelText(/Customer name/)).toBeEnabled();
  });

  it('a cancelled job is read-only except cancelling its payments', async () => {
    const { inDialog } = await openJob(5, 'Hari Das', '&take=1');
    expect(inDialog.getByText('Cancelled: Customer took the papers back')).toBeInTheDocument();
    for (const label of [/Customer name/, /Phone/, /Vehicle number/, /Kind/, /Agreed fee/, /Received on/, /Note/]) {
      expect(inDialog.getByLabelText(label)).toBeDisabled();
    }
    expect(inDialog.queryByRole('region', { name: 'Status' })).not.toBeInTheDocument();
    expect(inDialog.queryByRole('button', { name: /Mark as|Cancel job|Save changes|Take payment/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Take payment' })).not.toBeInTheDocument();

    fireEvent.click(inDialog.getByRole('button', { name: 'Cancel payment' }));
    await giveReason('Cancel this payment of ₹200?', 'Cancel payment', 'Money given back');
    expect(await screen.findByText('Payment cancelled.')).toBeInTheDocument();
    expect(await inDialog.findByText('Cancelled: Money given back')).toBeInTheDocument();
    expect(inDialog.queryByRole('button', { name: 'Cancel payment' })).not.toBeInTheDocument();
  });

  it('refuses a payment above the balance and saves one up to it', async () => {
    const { inDialog } = await openJob(2, 'Beena Thomas');
    fireEvent.click(inDialog.getByRole('button', { name: 'Take payment' }));
    const pay = within(await screen.findByRole('dialog', { name: 'Take payment' }));
    expect(pay.getByLabelText(/Amount/)).toHaveValue('500');

    type(pay.getByLabelText(/Amount/), '600');
    type(pay.getByLabelText(/Date/), '2026-12-21');
    fireEvent.click(pay.getByRole('button', { name: 'Save' }));
    expect(pay.getByText('The amount is more than the balance of ₹500.')).toBeInTheDocument();
    expect(pay.getByText('The date cannot be after today.')).toBeInTheDocument();
    type(pay.getByLabelText(/Amount/), '0');
    fireEvent.click(pay.getByRole('button', { name: 'Save' }));
    expect(pay.getByText('Enter an amount above ₹0.')).toBeInTheDocument();

    type(pay.getByLabelText(/Amount/), '500');
    type(pay.getByLabelText(/Date/), '2026-12-20');
    fireEvent.click(pay.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('₹500 received. Balance ₹0.')).toBeInTheDocument();
    // Paid in full: no further payment is offered.
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Take payment' })).not.toBeInTheDocument(),
    );
  });

  it('cancels a payment with a reason: it is struck through and Paid and Balance follow', async () => {
    const { inDialog } = await openJob(2, 'Beena Thomas');
    fireEvent.click(inDialog.getByRole('button', { name: 'Cancel payment' }));
    const reason = await screen.findByRole('dialog', { name: 'Cancel this payment of ₹500?' });
    expect(
      within(reason).getByText('It stays in the list as cancelled and leaves the totals.'),
    ).toBeInTheDocument();
    fireEvent.click(within(reason).getByRole('button', { name: 'Cancel payment' }));
    expect(within(reason).getByText('Give a reason of at least 5 characters.')).toBeInTheDocument();
    await giveReason('Cancel this payment of ₹500?', 'Cancel payment', 'Entered twice');

    expect(await screen.findByText('Payment cancelled.')).toBeInTheDocument();
    expect(await inDialog.findByText('Cancelled: Entered twice')).toBeInTheDocument();
    // The job's dialog is reachable again once the question has left.
    const payments = within(await inDialog.findByRole('region', { name: 'Payments' }));
    expect(payments.getByText('₹500')).toHaveClass('line-through');
    expect(inDialog.getByText('₹0')).toBeInTheDocument();
    expect(inDialog.getAllByText('₹1,000').length).toBeGreaterThan(0);
  });

  it('cancels a job with a reason: it reads "Cancelled" and is read-only', async () => {
    const { inDialog } = await openJob(1, 'Anil Kumar');
    fireEvent.click(inDialog.getByRole('button', { name: 'Cancel job' }));
    const reason = await screen.findByRole('dialog', { name: 'Cancel this job?' });
    expect(
      within(reason).getByText(
        'Its payments stay as they are. Cancel a payment only if the money is given back.',
      ),
    ).toBeInTheDocument();
    await giveReason('Cancel this job?', 'Cancel job', 'Customer changed mind');

    expect(await screen.findByText('Job cancelled.')).toBeInTheDocument();
    expect(await inDialog.findByText('Cancelled: Customer changed mind')).toBeInTheDocument();
    expect(inDialog.getByLabelText(/Customer name/)).toBeDisabled();
    expect(inDialog.queryByRole('button', { name: /Mark as|Cancel job/ })).not.toBeInTheDocument();
  });

  it('shows each documented server text', async () => {
    // Save changes: FEE_BELOW_PAID, then WRONG_STATUS.
    const edit = await openJob(2, 'Beena Thomas');
    type(edit.inDialog.getByLabelText(/Note/), 'Papers complete');
    failSave('FEE_BELOW_PAID');
    fireEvent.click(edit.inDialog.getByRole('button', { name: 'Save changes' }));
    expect(
      await edit.inDialog.findByText('The agreed fee cannot be less than the ₹500 already paid.'),
    ).toBeInTheDocument();
    failSave('WRONG_STATUS');
    fireEvent.click(edit.inDialog.getByRole('button', { name: 'Save changes' }));
    expect(await edit.inDialog.findByText('A cancelled job cannot be changed.')).toBeInTheDocument();

    // Mark as …: WRONG_STATUS.
    failSave('WRONG_STATUS');
    fireEvent.click(edit.inDialog.getByRole('button', { name: 'Mark as finished' }));
    expect(
      await edit.inDialog.findByText('This job has moved on. Reload and try again.'),
    ).toBeInTheDocument();

    // Cancel job: WRONG_STATUS.
    fireEvent.click(edit.inDialog.getByRole('button', { name: 'Cancel job' }));
    failSave('WRONG_STATUS');
    const cancelJob = await giveReason('Cancel this job?', 'Cancel job', 'Customer changed mind');
    expect(
      await within(cancelJob).findByText('A delivered job cannot be cancelled.'),
    ).toBeInTheDocument();
    fireEvent.click(within(cancelJob).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(cancelJob).not.toBeInTheDocument());

    // Cancel payment: ALREADY_VOIDED.
    fireEvent.click(edit.inDialog.getByRole('button', { name: 'Cancel payment' }));
    failSave('ALREADY_VOIDED');
    const cancelPay = await giveReason('Cancel this payment of ₹500?', 'Cancel payment', 'Entered twice');
    expect(
      await within(cancelPay).findByText('This payment is already cancelled.'),
    ).toBeInTheDocument();
    fireEvent.click(within(cancelPay).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(cancelPay).not.toBeInTheDocument());

    // Take payment: AMOUNT_EXCEEDS_BALANCE, then WRONG_STATUS.
    fireEvent.click(edit.inDialog.getByRole('button', { name: 'Take payment' }));
    const pay = within(await screen.findByRole('dialog', { name: 'Take payment' }));
    failSave('AMOUNT_EXCEEDS_BALANCE');
    fireEvent.click(pay.getByRole('button', { name: 'Save' }));
    expect(await pay.findByText('The amount is more than the balance of ₹500.')).toBeInTheDocument();
    failSave('WRONG_STATUS');
    fireEvent.click(pay.getByRole('button', { name: 'Save' }));
    expect(await pay.findByText('A cancelled job takes no payment.')).toBeInTheDocument();
  });

  it('closes with "This record no longer exists." for a job that is not there', async () => {
    const { router } = renderAt(`${PAPERWORK}?job=999`, STAFF);
    expect(await screen.findByText('This record no longer exists.')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toBe(''));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
