import { controls, installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { setupMockApp } from '../../../test-utils';
import { AddToGroupDialog } from './add-to-group.dialog';

describe('AddToGroupDialog (F11-S08)', () => {
  setupMockApp('seed');

  it('validates group choice and confirms GENDER_MISMATCH', async () => {
    window.history.pushState({}, '', '/b/pulikkal/students');
    installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
    const qc = createAppQueryClient();
    const onOpenChange = vi.fn();

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/students']}>
          <MotionProvider>
            <AddToGroupDialog slug="pulikkal" studentIds={[1]} open onOpenChange={onOpenChange} />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByLabelText('Group')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Choose a group.')).toBeInTheDocument();

    controls.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['GENDER_MISMATCH'] },
    });
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Pulikkal Boys Dec 2026' })).toBeInTheDocument(),
    );
    fireEvent.change(screen.getByLabelText('Group'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(
      await screen.findByText(/do not match this group \(Boys or Girls\)/i),
    ).toBeInTheDocument();

    // D-129 and the soft-rule pattern of docs/09 section 2: the buttons are "Go back" and "Continue anyway".
    fireEvent.click(screen.getByRole('button', { name: 'Continue anyway' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});
