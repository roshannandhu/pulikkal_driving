import { installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { renderAt, setupMockApp } from '../../../test-utils';
import { AnnouncementDialog } from './announcement.dialog';

describe('AnnouncementDialog (F11-S14)', () => {
  setupMockApp('seed');

  it('requires Check before Send to, offers group-chat only for ready groups, and shows API dry-run numbers', async () => {
    window.history.pushState({}, '', '/b/pulikkal/whatsapp');
    installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
    const qc = createAppQueryClient();

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/whatsapp']}>
          <MotionProvider>
            <AnnouncementDialog slug="pulikkal" initialGroupId={1} open onOpenChange={vi.fn()} />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Send to is NOT shown before Check
    expect(screen.queryByRole('button', { name: /Send to/i })).not.toBeInTheDocument();

    // Ready group 1 offers group-chat checkbox
    expect(
      await screen.findByLabelText(/Post once in the group chat/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Message'), {
      target: { value: 'Hello {student_name}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));

    expect(await screen.findByText(/1 message will be sent\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send to 1' })).toBeInTheDocument();
  });

  it('hides group-chat option when selected group is creating', async () => {
    window.history.pushState({}, '', '/b/pulikkal/whatsapp');
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockImplementation(async (input, init) => {
      if (String(input).includes('/api/groups')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 99,
                name: 'Creating Group',
                gender: 'male',
                start_date: '2027-01-01',
                end_date: '2027-01-31',
                wa_status: 'creating',
                invite_link: null,
                wa_error: null,
                members_checked_at: null,
                archived: false,
                member_count: 1,
                invited_count: 0,
                added_count: 0,
                waiting_count: 0,
                direct_add: false,
              },
            ],
            unplaced: 0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return origFetch(input, init);
    });

    const qc = createAppQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/whatsapp']}>
          <MotionProvider>
            <AnnouncementDialog slug="pulikkal" initialGroupId={99} open onOpenChange={vi.fn()} />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByRole('option', { name: 'Creating Group' })).toBeInTheDocument());
    expect(screen.queryByLabelText(/Post once in the group chat/i)).not.toBeInTheDocument();
    globalThis.fetch = origFetch;
  });

  it('Post in group on SCR-GROUP-DETAIL opens composer with that group preselected', async () => {
    const { router } = renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    const postBtn = await screen.findByRole('button', { name: 'Post in group' });
    fireEvent.click(postBtn);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
      expect(router.state.location.search).toContain('announce=group:1');
    });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByLabelText(/Post once in the group chat/i)).toBeInTheDocument();
  });
});
