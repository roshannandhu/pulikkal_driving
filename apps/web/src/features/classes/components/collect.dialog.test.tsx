import { controls } from '@pulikkal/mock-api';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { appStatus } from '../../../lib/app-status';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('CollectDialog (F14B-S03, D-073, D-133)', () => {
  setupMockApp('demo');

  it('shows UPI QR only when set (demo pulikkal), fills Full balance, reuses Idempotency-Key after no answer, and sends for approval', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');

    // Open A02's drawer and click Take payment
    fireEvent.click(await screen.findByText(/PLK-00002/));
    fireEvent.click(await screen.findByRole('button', { name: 'Take payment' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Balance ₹');

    // Full balance chip fills the amount
    fireEvent.click(screen.getByRole('button', { name: /Full balance/i }));
    const amountInput = screen.getByLabelText(/Amount/i) as HTMLInputElement;
    expect(amountInput.value.length).toBeGreaterThan(0);

    // Switch to UPI -> QR appears because demo pulikkal has payment_qr set
    fireEvent.click(screen.getByRole('radio', { name: 'UPI' }));
    expect(await screen.findByText('Scan to pay')).toBeInTheDocument();

    // Retry after no answer sends the exact same Idempotency-Key
    const realFetch = globalThis.fetch;
    const keys: string[] = [];
    let attempt = 0;
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/collect')) {
        const h = new Headers(init?.headers);
        keys.push(h.get('Idempotency-Key') ?? '');
        attempt += 1;
        if (attempt === 1) {
          throw new TypeError('Failed to fetch');
        }
      }
      return realFetch(input, init);
    });

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
      await waitFor(() => expect(keys.length).toBeGreaterThanOrEqual(1));
      await screen.findByText('Not saved. Check the internet and try again.');
      const firstKey = keys[0];
      expect(firstKey.length).toBeGreaterThan(0);

      // Network recovers (online event / banner check), then user retries Save
      act(() => {
        appStatus.markOnline({ silent: true });
      });

      fireEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: /Take payment from/i })).not.toBeInTheDocument(),
      );
      expect(keys[keys.length - 1]).toBe(firstKey);

      // D-133: nothing is recorded yet. The toast says so, with no receipt number, and the Payment card
      // shows what waits; with the full balance sent there is nothing left to take.
      expect(
        await screen.findByText(/^Sent for approval\. ₹[\d,]+ from .+ will count when the office approves it\.$/),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Receipt PLK-R-/)).not.toBeInTheDocument();
      expect(await screen.findByText('Pending approval')).toBeInTheDocument();
      expect(screen.getByText(/^₹[\d,]+ sent for approval$/)).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Take payment' })).not.toBeInTheDocument(),
      );
    } finally {
      spy.mockRestore();
    }
  });

  it('hides the UPI QR in seed where no QR is set', async () => {
    controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');

    fireEvent.click(await screen.findByText(/PLK-00002/));
    fireEvent.click(await screen.findByRole('button', { name: 'Take payment' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('radio', { name: 'UPI' }));
    await waitFor(() => {
      expect(screen.queryByText('Scan to pay')).not.toBeInTheDocument();
    });
  });

  it('counts what is already sent: the chip, the line under the balance and the refusal text', async () => {
    controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');

    // A02 owes ₹5,000. ₹2,000 is sent first.
    fireEvent.click(await screen.findByText(/PLK-00002/));
    fireEvent.click(await screen.findByRole('button', { name: 'Take payment' }));
    fireEvent.change(await screen.findByLabelText(/Amount/i), { target: { value: '2000' } });
    expect(screen.getByText('Balance after approval: ₹3,000')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    expect(await screen.findByText('₹2,000 sent for approval')).toBeInTheDocument();
    // The balance shown is still the server's balance (on the list card and on the Payment card).
    expect(screen.getAllByText('Balance ₹5,000').length).toBeGreaterThan(0);

    // The second time the dialog says what waits, and "Full balance" is what is left to ask for.
    fireEvent.click(screen.getByRole('button', { name: 'Take payment' }));
    const dialog = await screen.findByRole('dialog', { name: /Take payment from/i });
    expect(dialog).toHaveTextContent('₹2,000 already sent for approval');
    fireEvent.click(screen.getByRole('button', { name: /Full balance/i }));
    expect((screen.getByLabelText(/Amount/i) as HTMLInputElement).value.replace(/,/g, '')).toMatch(/^3000/);

    // More than what is left is refused by the server, with the text of docs/09 (in the mock only through
    // "fail next", mock rules 1 and 16, D-139).
    controls.set({ failNext: { on: 'save', code: 'AMOUNT_EXCEEDS_BALANCE' } });
    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: '3001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    expect(
      await screen.findByText(/^This is more than .+ still owes, counting what is already sent for approval\.$/),
    ).toBeInTheDocument();
  });
});
