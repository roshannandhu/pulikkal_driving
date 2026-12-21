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
});
