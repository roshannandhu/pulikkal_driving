import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-ADMIN-USERS (F13-S02)', () => {
  setupMockApp('demo');

  it('hides Branch for Owner, shows Staff record only for Instructor, and sends X-Branch for chosen branch', async () => {
    renderAt('/admin/users', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);

    // Default role is Branch staff: Branch visible, Staff record hidden
    expect(inDialog.getByLabelText(/Branch/i)).toBeInTheDocument();
    expect(inDialog.queryByLabelText(/Staff record/i)).not.toBeInTheDocument();

    // Owner hides Branch and Staff record
    fireEvent.click(inDialog.getByRole('radio', { name: 'Owner' }));
    expect(inDialog.queryByLabelText(/Branch/i)).not.toBeInTheDocument();
    expect(inDialog.queryByLabelText(/Staff record/i)).not.toBeInTheDocument();

    // Instructor shows Branch and Staff record and calls EP-STF-01 with chosen branch in X-Branch
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      fireEvent.click(inDialog.getByRole('radio', { name: 'Instructor' }));
      expect(await inDialog.findByLabelText(/Staff record/i)).toBeInTheDocument();
      const branchSelect = inDialog.getByLabelText(/Branch/i);
      fireEvent.change(branchSelect, { target: { value: '2' } });

      await waitFor(() => {
        const calls = fetchSpy.mock.calls.filter(([u]) =>
          String(u).includes('/api/staff?instructors=1'),
        );
        const branch2Call = calls.find(([, init]) => {
          const headers = new Headers(init?.headers);
          return headers.get('X-Branch') === 'branch2';
        });
        expect(branch2Call).toBeDefined();
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('shows LAST_SUPER_ADMIN text when switching off the last owner fails', async () => {
    renderAt('/admin/users', 'owner@test');
    const ownerSwitch = await screen.findByRole('switch', { name: /Active Owner/i });
    fireEvent.click(ownerSwitch);
    expect(
      await screen.findByText('Owner will be signed out everywhere at once.'),
    ).toBeInTheDocument();

    controls.set({
      failNext: { on: 'save', code: 'LAST_SUPER_ADMIN' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Switch off' }));
    expect(
      await screen.findByText('At least one owner account must stay active.'),
    ).toBeInTheDocument();
  });

  it('redirects staff typing /admin/users back to /b/pulikkal', async () => {
    const { router } = renderAt('/admin/users', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });
});
