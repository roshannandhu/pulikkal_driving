import { controls } from '@pulikkal/mock-api';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { appStatus } from '../../../lib/app-status';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('CollectDialog (F14B-S03, D-073)', () => {
  setupMockApp('demo');

  it('shows UPI QR only when set (demo pulikkal), fills Full balance, and reuses Idempotency-Key after no answer', async () => {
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
      fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
      await waitFor(() => expect(keys.length).toBeGreaterThanOrEqual(1));
      await screen.findByText('Not saved. Check the internet and try again.');
      const firstKey = keys[0];
      expect(firstKey.length).toBeGreaterThan(0);

      // Network recovers (online event / banner check), then user retries Save
      act(() => {
        appStatus.markOnline({ silent: true });
      });

      fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: /Collect from/i })).not.toBeInTheDocument(),
      );
      expect(keys[keys.length - 1]).toBe(firstKey);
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
});
