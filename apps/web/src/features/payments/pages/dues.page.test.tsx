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
});
