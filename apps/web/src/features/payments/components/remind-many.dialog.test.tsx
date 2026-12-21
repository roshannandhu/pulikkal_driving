import { installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { setupMockApp } from '../../../test-utils';
import { RemindManyDialog } from './remind-many.dialog';

describe('RemindManyDialog (F11-S08, F11-S12)', () => {
  setupMockApp('seed');

  it('shows count, skipped list and API time line before sending', async () => {
    window.history.pushState({}, '', '/b/pulikkal/students');
    installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
    const qc = createAppQueryClient();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/students']}>
          <MotionProvider>
            <RemindManyDialog
              slug="pulikkal"
              studentIds={[2, 10, 11]}
              fixedScopeToStudents
              open
              onOpenChange={vi.fn()}
            />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/1 reminder will be sent\./i)).toBeInTheDocument();
    expect(screen.getByText(/Takes about|Sending is paused/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /2 skipped/i }));
    expect(screen.getByText('Do not message')).toBeInTheDocument();
    expect(screen.getByText('Not on WhatsApp')).toBeInTheDocument();

    const calls = fetchSpy.mock.calls.filter(([u]) => String(u).includes('/dues/remind'));
    expect(calls).toHaveLength(1);
    expect(JSON.parse(String(calls[0]![1]?.body)).dry_run).toBe(true);
    fetchSpy.mockRestore();
  });

  it('shows paused wording when API returns estimate.minutes = -1', async () => {
    window.history.pushState({}, '', '/b/pulikkal/dues');
    const qc = createAppQueryClient();
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockImplementation(async (input, init) => {
      if (String(input).includes('/dues/remind')) {
        return new Response(
          JSON.stringify({
            queued: 0,
            skipped: [],
            estimate: {
              count: 3,
              minutes: -1,
              finishes_at: '2026-12-20T04:30:00Z',
              spills_to_next_day: false,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return origFetch(input, init);
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/dues']}>
          <MotionProvider>
            <RemindManyDialog slug="pulikkal" open onOpenChange={vi.fn()} />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Check' }));
    await waitFor(() =>
      expect(screen.getByText('Sending is paused. The messages will wait.')).toBeInTheDocument(),
    );
    globalThis.fetch = origFetch;
  });
});
