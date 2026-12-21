import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('MarkReceivedDialog (F14B-S06, D-073)', () => {
  setupMockApp('demo');

  it('unticking a receipt lowers the total, sends only ticked IDs, and shows WRONG_STATUS text', async () => {
    renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');

    expect(await screen.findByText('Cash with instructors')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mark received' }));

    const dialog = await screen.findByRole('dialog', { name: 'Cash from Arun' });
    const inDialog = within(dialog);
    expect(inDialog.getByText('Total ₹1,000')).toBeInTheDocument();

    // Untick the receipt -> total drops to ₹0 and validation fires if submitted
    const checkbox = inDialog.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(inDialog.getByText('Total ₹0')).toBeInTheDocument();
    fireEvent.click(inDialog.getByRole('button', { name: 'Mark ₹0 received' }));
    expect(await inDialog.findByText('Tick at least one receipt.')).toBeInTheDocument();

    // Re-tick and trigger WRONG_STATUS
    fireEvent.click(checkbox);
    expect(inDialog.getByText('Total ₹1,000')).toBeInTheDocument();
    controls.set({ failNext: { on: 'save', code: 'WRONG_STATUS' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Mark ₹1,000 received' }));
    expect(
      await inDialog.findByText(
        'Some of these receipts were already handed in or cancelled. The list has been refreshed.',
      ),
    ).toBeInTheDocument();

    // Retry sends the ticked payment ID
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(inDialog.getByRole('button', { name: 'Mark ₹1,000 received' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Cash from Arun' })).not.toBeInTheDocument(),
    );

    const handoverCalls = fetchSpy.mock.calls.filter(
      ([u, init]) =>
        String(u).includes('/api/cash-handovers') && init?.method?.toUpperCase() === 'POST',
    );
    expect(handoverCalls).toHaveLength(1);
    const body = JSON.parse(String(handoverCalls[0][1]?.body)) as {
      instructor_staff_id: number;
      payment_ids: number[];
    };
    expect(body.instructor_staff_id).toBe(1);
    expect(body.payment_ids).toHaveLength(1);
    expect(await screen.findByText('₹1,000 from Arun marked received.')).toBeInTheDocument();
    fetchSpy.mockRestore();
  });
});
