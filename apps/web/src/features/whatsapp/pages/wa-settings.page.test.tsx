import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-WA-SETTINGS (F11-S13)', () => {
  setupMockApp('seed');

  it('updates live group name example and saves only the groups key', async () => {
    renderAt('/b/pulikkal/whatsapp/settings', 'owner@test');
    const patternInput = await screen.findByLabelText('Group name pattern');
    expect(screen.getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.change(patternInput, { target: { value: '{branch} - {gender} {month}' } });
    expect(screen.getByText('Pulikkal - Boys Dec')).toBeInTheDocument();

    const saveButtons = screen.getAllByRole('button', { name: 'Save' });
    fireEvent.click(saveButtons[3]);

    await waitFor(() => {
      const puts = fetchSpy.mock.calls.filter(
        ([u, init]) => String(u).includes('/api/settings/') && init?.method === 'PUT',
      );
      expect(puts).toHaveLength(1);
      expect(String(puts[0]![0])).toContain('/api/settings/groups');
    });
    fetchSpy.mockRestore();
  });

  it('redirects staff from /b/pulikkal/whatsapp/settings to /b/pulikkal/whatsapp', async () => {
    const { router } = renderAt('/b/pulikkal/whatsapp/settings', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
    });
  });
});
