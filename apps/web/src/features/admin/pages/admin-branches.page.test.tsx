import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-ADMIN-BRANCHES (F13-S01)', () => {
  setupMockApp('demo');

  it('saves inline name edit on blur and asks confirmation before switching Active off', async () => {
    const patchSpy = vi.spyOn(api, 'epAdm03');
    try {
      renderAt('/admin/branches', 'owner@test');
      const nameInput = await screen.findByLabelText('Branch name for pulikkal');
      fireEvent.change(nameInput, { target: { value: 'Pulikkal Main Branch' } });
      fireEvent.blur(nameInput);

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(1, { name: 'Pulikkal Main Branch' });
      });

      const activeSwitch = screen.getByRole('switch', { name: /Active Pulikkal Main Branch/i });
      fireEvent.click(activeSwitch);
      expect(
        await screen.findByText(
          'Staff of this branch will not be able to sign in while it is switched off.',
        ),
      ).toBeInTheDocument();
    } finally {
      patchSpy.mockRestore();
    }
  });

  it('hides the "Add branch" button for now (D-142)', async () => {
    renderAt('/admin/branches', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Branches' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add branch' })).not.toBeInTheDocument();
  });

  // D-142: the button that opens this dialog is hidden. Un-skip when SHOW_ADD_BRANCH is turned on.
  it.skip('shows EXISTS error under the field when adding a duplicate branch', async () => {
    renderAt('/admin/branches', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Branches' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add branch' }));
    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);

    fireEvent.change(inDialog.getByLabelText(/Name/i), { target: { value: 'New Branch' } });
    fireEvent.change(inDialog.getByLabelText(/Slug/i), { target: { value: 'pulikkal' } });
    fireEvent.change(inDialog.getByLabelText(/Code prefix/i), { target: { value: 'PM3' } });
    fireEvent.change(inDialog.getByLabelText(/Database binding/i), { target: { value: 'DB_BRANCH_3' } });
    fireEvent.change(inDialog.getByLabelText(/File binding/i), { target: { value: 'FILES_3' } });

    controls.set({
      failNext: { on: 'save', code: 'EXISTS' },
    });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));

    expect(
      await inDialog.findByText('That slug, prefix or binding is already used.'),
    ).toBeInTheDocument();
  });

  it('clears query cache before navigating on Open', async () => {
    const { router, queryClient } = renderAt('/admin/branches', 'owner@test');
    const clearSpy = vi.spyOn(queryClient, 'clear');

    const openButtons = await screen.findAllByRole('button', { name: 'Open' });
    fireEvent.click(openButtons[1]);

    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(router.state.location.pathname).toBe('/b/branch2');
    });
  });
});
