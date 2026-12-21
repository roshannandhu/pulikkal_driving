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

  it('saves only its own key for fee_reminder, safety_class and welcome cards', async () => {
    renderAt('/b/pulikkal/whatsapp/settings', 'owner@test');
    await screen.findByLabelText('Group name pattern');
    const saveButtons = screen.getAllByRole('button', { name: 'Save' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const cases = [
      {
        key: 'fee_reminder',
        dirty: () => fireEvent.click(screen.getByRole('switch', { name: 'Remind students before their test' })),
        idx: 0,
      },
      {
        key: 'safety_class',
        dirty: () => fireEvent.change(screen.getByLabelText('Default place'), { target: { value: 'Hall B' } }),
        idx: 1,
      },
      {
        key: 'welcome',
        dirty: () =>
          fireEvent.click(screen.getByRole('switch', { name: 'Send a welcome message when a student is enrolled' })),
        idx: 2,
      },
    ] as const;

    for (const c of cases) {
      fetchSpy.mockClear();
      c.dirty();
      fireEvent.click(saveButtons[c.idx]);
      await waitFor(() => {
        const puts = fetchSpy.mock.calls.filter(
          ([u, init]) => String(u).includes('/api/settings/') && init?.method === 'PUT',
        );
        expect(puts).toHaveLength(1);
        expect(String(puts[0]![0])).toContain(`/api/settings/${c.key}`);
      });
    }
    fetchSpy.mockRestore();
  });

  it('redirects staff from /b/pulikkal/whatsapp/settings to /b/pulikkal/whatsapp', async () => {
    const { router } = renderAt('/b/pulikkal/whatsapp/settings', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
    });
  });
});
