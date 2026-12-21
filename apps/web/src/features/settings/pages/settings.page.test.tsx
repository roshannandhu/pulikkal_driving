import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

setupMockApp('seed');

describe('SCR-SETTINGS (F08-S18)', () => {
  it('saves only class_defaults key and locks saved licence class codes', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    // Saved class code input (LMV) is disabled
    const codeInput = screen.getByLabelText('Code row 1');
    expect(codeInput).toBeDisabled();
    expect(codeInput).toHaveValue('LMV');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const totalClassesInput = screen.getByLabelText('Number of classes');
    fireEvent.change(totalClassesInput, { target: { value: '30' } });

    const saveButtons = screen.getAllByRole('button', { name: 'Save' });
    // Second card is class_defaults
    fireEvent.click(saveButtons[1]);

    await waitFor(() => {
      const putCalls = fetchSpy.mock.calls.filter(
        ([url, init]) =>
          String(url).includes('/api/settings/') && init?.method?.toUpperCase() === 'PUT',
      );
      expect(putCalls).toHaveLength(1);
      expect(String(putCalls[0][0])).toContain('/api/settings/class_defaults');
    });
  });

  it('prompts Discard changes? when navigating away with unsaved changes', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    const shortName = screen.getByLabelText('Short name');
    fireEvent.change(shortName, { target: { value: 'Pulikkal Main' } });
    expect(shortName).toHaveValue('Pulikkal Main');

    // Click the Students navigation link so React Router's useBlocker intercepts it
    const studentsLinks = screen.getAllByRole('link', { name: 'Students' });
    fireEvent.click(studentsLinks[0]);
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
  });

  it('shows empty UPI QR text in seed and rejects non-image PDF upload (F14B-S04, D-073)', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'UPI QR code' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Extra class fee row 1')).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Choose UPI QR image');
    const pdf = new File(['%PDF-1.4'], 'qr.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdf] } });
    expect(await screen.findByText('Use a picture (JPG, PNG, WebP).')).toBeInTheDocument();
  });

  it('shows the UPI QR picture in demo and removes it after confirmation (F14B-S04, D-073)', async () => {
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'UPI QR code' })).toBeInTheDocument();
    expect(await screen.findByText('Scan to pay')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Remove the UPI QR?')).toBeInTheDocument();
    expect(
      screen.getByText('It will no longer be shown when UPI is chosen.'),
    ).toBeInTheDocument();

    const dialog = screen.getByRole('alertdialog');
    const confirmBtn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Remove',
    );
    expect(confirmBtn).toBeTruthy();
    fireEvent.click(confirmBtn!);

    expect(await screen.findByText('UPI QR removed.')).toBeInTheDocument();
    expect(
      await screen.findByText(
        'No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI.',
      ),
    ).toBeInTheDocument();
  });
});
