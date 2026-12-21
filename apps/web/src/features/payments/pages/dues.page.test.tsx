import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-DUES (F09-S14)', () => {
  setupMockApp('seed');

  it('lists A05 before A04 (nearest test first), shows test_soon badge, and writes filters to URL', async () => {
    const { router } = renderAt('/b/pulikkal/dues', 'staff.a@test');

    expect(await screen.findByRole('heading', { name: 'Dues' })).toBeInTheDocument();
    expect(await screen.findByText('Karthik Pillai')).toBeInTheDocument();
    expect(screen.getByText('Meera Varma')).toBeInTheDocument();
    expect(screen.getByText(/Test tomorrow/i)).toBeInTheDocument();

    const bodyText = document.body.textContent ?? '';
    expect(bodyText.indexOf('Karthik Pillai')).toBeLessThan(bodyText.indexOf('Meera Varma'));

    fireEvent.click(screen.getByRole('radio', { name: 'Learning' }));
    await waitFor(() => {
      expect(router.state.location.search).toContain('category=learning');
    });
  });

  it('shows Nobody owes anything message on empty dataset', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/dues', 'staff.a@test');
    expect(
      await screen.findByText('Nobody owes anything. All fees are paid.'),
    ).toBeInTheDocument();
  });

  it('shows NO_BALANCE error verbatim on row Remind and opens Remind… bulk dialog', async () => {
    renderAt('/b/pulikkal/dues', 'staff.a@test');
    expect(await screen.findByText('Karthik Pillai')).toBeInTheDocument();

    controls.set({ failNext: { on: 'save', code: 'NO_BALANCE' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Remind' })[0]);
    expect(await screen.findByText('There is no balance to remind about.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remind…' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Check' }));
    expect(await screen.findByText(/reminders will be sent\./i)).toBeInTheDocument();
    expect(screen.getByText(/Takes about|Sending is paused/i)).toBeInTheDocument();
  });
});
