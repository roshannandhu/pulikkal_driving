import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-STAFF-DETAIL (F12-S10)', () => {
  // The sample rows are dated from the clock; these tests read December 2026, so the date is pinned.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T04:30:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  setupMockApp('demo');

  it('opens payable editor saving only the month key, expands payments, and asks reason on cancel', async () => {
    renderAt('/b/pulikkal/staff/1', 'owner@test');

    expect(await screen.findByText('Arun')).toBeInTheDocument();
    expect(await screen.findByText(/Signs in as instructor\.a@test/i)).toBeInTheDocument();
    expect((await screen.findAllByText('Advance')).length).toBeGreaterThan(0);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByLabelText('Edit payable for 2026-12'));
    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);
    fireEvent.change(inDialog.getByLabelText(/Payable amount/i), { target: { value: '19000' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    expect(
      await inDialog.findByText(
        "Say why this month's payable amount differs from the monthly salary.",
      ),
    ).toBeInTheDocument();

    fireEvent.change(inDialog.getByLabelText(/Note/i), { target: { value: 'Extra duty' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const puts = fetchSpy.mock.calls.filter(
        ([u, init]) => String(u).includes('/api/staff/1/salary/2026-12') && init?.method === 'PUT',
      );
      expect(puts).toHaveLength(1);
    });
    fetchSpy.mockRestore();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    // Cancel payment asks for reason
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const cancelDialog = await screen.findByRole('dialog');
    expect(within(cancelDialog).getByLabelText(/Reason/i)).toBeInTheDocument();
  });

  it('shows Page not found for an unknown staff ID', async () => {
    renderAt('/b/pulikkal/staff/999', 'owner@test');
    expect(await screen.findByText(/Page not found/i)).toBeInTheDocument();
  });

  it('shows Cash handed in card with current cash and handover history for Arun in demo (F14B-S06, D-073)', async () => {
    renderAt('/b/pulikkal/staff/1', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Cash handed in' })).toBeInTheDocument();
    expect(await screen.findByText('With Arun now: ₹1,000')).toBeInTheDocument();
    expect(await screen.findByText('Handed in at office')).toBeInTheDocument();
  });
});
