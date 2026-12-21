import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-ADMIN-WA (F10-S06)', () => {
  setupMockApp('demo');

  it('saves inline label on blur, asks before delete, and shows SENDER_IN_USE text verbatim', async () => {
    renderAt('/admin/whatsapp', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'WhatsApp numbers' })).toBeInTheDocument();

    const labelInput = await screen.findByLabelText('Label for Test number');
    fireEvent.change(labelInput, { target: { value: 'Main office SIM' } });
    fireEvent.blur(labelInput);
    expect(await screen.findByText('Saved.')).toBeInTheDocument();

    // Delete asks first and shows SENDER_IN_USE verbatim
    const deleteBtns = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(deleteBtns[0]);
    expect(await screen.findByText(/Delete Main office SIM\?/i)).toBeInTheDocument();

    controls.set({ failNext: { on: 'save', code: 'SENDER_IN_USE' } });
    const confirmBtns = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);
    expect(
      await screen.findByText(
        'This number is assigned to a branch. Choose another number for that branch first.',
      ),
    ).toBeInTheDocument();
  });

  it('redirects staff from /admin/whatsapp back to their branch', async () => {
    const { router } = renderAt('/admin/whatsapp', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });

  it('shows empty state when no senders exist', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    renderAt('/admin/whatsapp', 'owner@test');
    expect(
      await screen.findByText('No WhatsApp number yet. Add one and link it by scanning a QR code.'),
    ).toBeInTheDocument();
  });
});
