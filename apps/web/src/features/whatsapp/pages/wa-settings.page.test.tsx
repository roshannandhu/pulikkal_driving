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
    fireEvent.click(saveButtons[4]);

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
        // D-107: the Test reminders card is the second one.
        key: 'test_reminder',
        dirty: () =>
          fireEvent.click(screen.getByRole('switch', { name: 'Remind students the day before their test' })),
        idx: 1,
      },
      {
        key: 'safety_class',
        dirty: () => fireEvent.change(screen.getByLabelText('Default place'), { target: { value: 'Hall B' } }),
        idx: 2,
      },
      {
        key: 'welcome',
        dirty: () =>
          fireEvent.click(screen.getByRole('switch', { name: 'Send a welcome message when a student is enrolled' })),
        idx: 3,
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

  it('Test reminders starts at 18:00 and saves the new time under test_reminder (D-107)', async () => {
    renderAt('/b/pulikkal/whatsapp/settings', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Test reminders' })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sent the day before the learner's test and the driving test, to every student who has one, whether or not a fee is due. The wording is under Templates.",
      ),
    ).toBeInTheDocument();
    // "Send at" of Balance reminders is the first, of Test reminders the second.
    const sendAt = screen.getAllByLabelText('Send at')[1];
    await waitFor(() => expect(sendAt).toHaveValue('18:00'));

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.change(sendAt, { target: { value: '17:30' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1]);

    await waitFor(() => {
      const put = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/settings/test_reminder') && init?.method === 'PUT',
      );
      expect(put).toBeTruthy();
      expect(JSON.parse(String(put![1]?.body))).toMatchObject({ enabled: true, send_time: '17:30' });
    });
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    fetchSpy.mockRestore();
  });

  it('the Road Safety Class card says that a new class tells its groups (D-143)', async () => {
    renderAt('/b/pulikkal/whatsapp/settings', 'owner@test');
    expect(
      await screen.findByText(
        'A new class tells its WhatsApp groups at once. Each reminder here tells them again.',
      ),
    ).toBeInTheDocument();
  });

  it('the Groups card has the switch "Check who joined every day", off at first, with no first-member field, and saves it with the pattern (D-129)', async () => {
    const first = renderAt('/b/pulikkal/whatsapp/settings', 'owner@test');
    const toggle = await screen.findByRole('switch', { name: 'Check who joined every day' });
    expect(toggle).not.toBeChecked();
    expect(screen.getByText('Switch on only after the real-number test (V-21).')).toBeInTheDocument();
    expect(
      screen.getByText(
        'At 9 am the software reads each group that has a link and marks who is in it. Nothing is sent to anyone.',
      ),
    ).toBeInTheDocument();
    // The setting of the first member's number went with D-113.
    expect(screen.queryByText(/First member/i)).not.toBeInTheDocument();

    fireEvent.click(toggle);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[4]);
    await waitFor(() => {
      const put = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/settings/groups') && init?.method === 'PUT',
      );
      expect(put).toBeTruthy();
      expect(JSON.parse(String(put![1]?.body))).toEqual({
        name_pattern: '{branch} {gender} {month} {year}',
        auto_check: true,
      });
    });
    expect(await screen.findByText('Saved.')).toBeInTheDocument();

    // After a reload the switch is on.
    first.unmount();
    renderAt('/b/pulikkal/whatsapp/settings', 'owner@test');
    expect(await screen.findByRole('switch', { name: 'Check who joined every day' })).toBeChecked();
    fetchSpy.mockRestore();
  });

  it('redirects staff from /b/pulikkal/whatsapp/settings to /b/pulikkal/whatsapp', async () => {
    const { router } = renderAt('/b/pulikkal/whatsapp/settings', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
    });
  });
});
