import { installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { setupMockApp } from '../../../test-utils';
import { LearnersPassedDialog } from './learners-passed.dialog';

describe('LearnersPassedDialog (F11-S07)', () => {
  setupMockApp('seed');

  it('sends multiple student IDs in one request and shows placed group names from the answer', async () => {
    window.history.pushState({}, '', '/b/pulikkal/students');
    installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
    const qc = createAppQueryClient();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/students']}>
          <MotionProvider>
            <LearnersPassedDialog
              slug="pulikkal"
              studentIds={[1, 8]}
              open
              onOpenChange={vi.fn()}
            />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Date passed/i), {
      target: { value: '2026-12-15' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Placed in a group')).toBeInTheDocument();
    expect(screen.getByText(/Pulikkal Boys Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText('Gender is missing, so no group was chosen.')).toBeInTheDocument();

    const postCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/learners-passed'));
    expect(postCall).toBeTruthy();
    expect(JSON.parse(String(postCall![1]?.body)).student_ids).toEqual([1, 8]);
    // D-100: the placed students are sent the link of their group by themselves.
    expect(screen.getByText(/Each is sent the link of their group by itself/i)).toBeInTheDocument();
    expect(JSON.parse(String(postCall![1]?.body))).not.toHaveProperty('send_invites');
    fetchSpy.mockRestore();
  });
});
