import { controls } from '@pulikkal/mock-api';
import { ApiError } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

// "To approve" on SCR-PAYMENTS (docs/09, BR-FEE-19, D-133). The demo data has two requests of Arun
// waiting: ₹1,000 in cash asked yesterday and ₹500 by UPI asked today (docs/17 section 2.5).
describe('ToApproveCard (D-133)', () => {
  setupMockApp('demo');

  it('lists the waiting requests oldest first, approves cash with its confirm text, and tells what happened', async () => {
    renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');

    const card = await screen.findByTestId('to-approve-card');
    const inCard = within(card);
    expect(inCard.getByRole('heading', { name: /To approve/ })).toHaveTextContent('2');
    const rows = inCard.getAllByTestId(/^to-approve-\d+$/);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('₹1,000');
    expect(rows[0]).toHaveTextContent('Collected by Arun');
    expect(rows[0]).toHaveTextContent('Cash');
    expect(rows[0]).toHaveTextContent(/Requested \d{2} \w{3} \d{4}/);
    expect(rows[0]).toHaveTextContent(/Balance now ₹/);
    expect(rows[1]).toHaveTextContent('₹500');
    expect(rows[1]).toHaveTextContent('UPI (UPI-DEMO-02)');
    // The student's name opens the profile.
    expect(within(rows[0]).getByRole('link').getAttribute('href')).toMatch(/^\/b\/pulikkal\/students\/\d+$/);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Approve' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent(/^Approve ₹1,000 from .+\?/);
    expect(confirm).toHaveTextContent(
      'The money will count, a receipt will be made and the student will be told on WhatsApp. The cash is recorded as received from Arun.',
    );
    // "Cancel" changes nothing.
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('/approve'))).toBe(false);

    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Approve' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve' }));
    expect(
      await screen.findByText(
        /^Approved\. Receipt PLK-R-\d{6}\. The student has been told\. Cash recorded as received from Arun\.$/,
      ),
    ).toBeInTheDocument();
    const call = fetchSpy.mock.calls.find(([u]) => String(u).includes('/approve'));
    expect(call?.[1]?.method).toBe('POST');
    expect(call?.[1]?.body).toBeUndefined();
    expect(new Headers(call?.[1]?.headers).get('Idempotency-Key')).toBeTruthy();

    // The row leaves the card; the UPI one is still there.
    await waitFor(() => expect(within(screen.getByTestId('to-approve-card')).getAllByTestId(/^to-approve-\d+$/)).toHaveLength(1));
    fetchSpy.mockRestore();
  });

  it('rejects with a reason of at least 5 characters, and the card goes when nothing waits', async () => {
    renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');
    const card = await screen.findByTestId('to-approve-card');

    for (const left of [1, 0]) {
      const row = within(screen.getByTestId('to-approve-card')).getAllByTestId(/^to-approve-\d+$/)[0];
      fireEvent.click(within(row).getByRole('button', { name: 'Reject' }));
      const dialog = await screen.findByRole('dialog', { name: /^Reject ₹[\d,]+ from .+\?$/ });
      const inDialog = within(dialog);
      expect(dialog).toHaveTextContent(
        'Nothing is recorded and the student is not told. Arun will be told it was rejected.',
      );
      fireEvent.change(inDialog.getByLabelText(/Reason/), { target: { value: 'abcd' } });
      fireEvent.click(inDialog.getByRole('button', { name: 'Reject' }));
      expect(await inDialog.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();
      fireEvent.change(inDialog.getByLabelText(/Reason/), { target: { value: 'Not received' } });
      fireEvent.click(inDialog.getByRole('button', { name: 'Reject' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      if (left === 1) {
        await waitFor(() => expect(within(card).getAllByTestId(/^to-approve-\d+$/)).toHaveLength(1));
      }
    }
    expect((await screen.findAllByText('Rejected.')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByTestId('to-approve-card')).not.toBeInTheDocument());
  });

  it('says so when someone else decided it first, and reads the list again', async () => {
    renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');
    const card = await screen.findByTestId('to-approve-card');
    controls.set({ failNext: { on: 'save', code: 'WRONG_STATUS' } });
    fireEvent.click(within(within(card).getAllByTestId(/^to-approve-\d+$/)[0]).getByRole('button', { name: 'Approve' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Someone has already decided this one.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('is not drawn when nothing waits (seed data)', async () => {
    controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Payments' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('No payments match these filters.')).not.toBeInTheDocument());
    expect(screen.queryByTestId('to-approve-card')).not.toBeInTheDocument();
  });

  it('counts the true total, reads the next page with "Show more", and shows a failed list with "Try again" (D-139)', async () => {
    // The demo's two requests, answered one a page, with the true total on the first page.
    const original = api.epPay13.bind(api);
    let failOnce = false;
    vi.spyOn(api, 'epPay13').mockImplementation(async (query) => {
      if (failOnce) {
        failOnce = false;
        throw new ApiError({ status: 500, code: 'INTERNAL', message: 'Something went wrong.' });
      }
      const res = await original({ status: 'pending' });
      const second = query?.cursor === '1';
      return { ...res, items: second ? res.items.slice(1, 2) : res.items.slice(0, 1), next_cursor: second ? null : '1' };
    });
    const view = renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');
    const card = await screen.findByTestId('to-approve-card');
    expect(within(card).getByRole('heading', { name: /To approve/ })).toHaveTextContent('2');
    expect(within(card).getAllByTestId(/^to-approve-\d+$/)).toHaveLength(1);
    fireEvent.click(within(card).getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(within(card).getAllByTestId(/^to-approve-\d+$/)).toHaveLength(2));
    expect(within(card).queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    view.unmount();

    failOnce = true;
    renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');
    expect(await screen.findByText('Could not load what waits for approval.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Could not load what waits for approval.')).not.toBeInTheDocument());
    expect(within(await screen.findByTestId('to-approve-card')).getAllByTestId(/^to-approve-\d+$/).length).toBeGreaterThan(0);
  });
});
