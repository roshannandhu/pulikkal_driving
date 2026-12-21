import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../test-utils';

setupMockApp('seed');

describe('CMP-CommandMenu (F08-S11)', () => {
  it('opens with Ctrl+K, ignores 1 char, lists matches for 2+ chars, and navigates to profile', async () => {
    const { router } = renderAt('/b/pulikkal', 'staff.a@test');
    await screen.findByRole('heading', { level: 1 });

    // Trigger Ctrl+K
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = await screen.findByPlaceholderText(/Search students by name/i);

    // 1 character shows hint, no student list
    fireEvent.change(input, { target: { value: 'a' } });
    expect(await screen.findByText(/Type at least 2 characters/i)).toBeInTheDocument();

    // 2+ characters returns matching students from EP-DASH-04
    fireEvent.change(input, { target: { value: 'PLK-00002' } });
    const match = await screen.findByText('Rahul Menon', {}, { timeout: 2000 });
    expect(match).toBeInTheDocument();

    fireEvent.click(match);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/students/2');
    });
  });

  it('does not render the search trigger in the owner area (/admin)', async () => {
    renderAt('/admin', 'owner@test');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByTestId('topbar-search-trigger')).not.toBeInTheDocument();
  });
});
