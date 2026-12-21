import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-SAFETY-DETAIL (F11-S10)', () => {
  setupMockApp('seed');

  it('cancels with notify: true and disables every control except Create next class', async () => {
    renderAt('/b/pulikkal/safety-classes/2', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Road Safety Class' })).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel class' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    const dialogButtons = screen.getAllByRole('button', { name: 'Cancel class' });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);

    await waitFor(() => {
      const cancelCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/cancel'));
      expect(cancelCall).toBeTruthy();
      expect(JSON.parse(String(cancelCall![1]?.body)).notify).toBe(true);
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add students' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel class' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create next class' })).not.toBeDisabled();
    fetchSpy.mockRestore();
  });

  it('shows CLASS_NOT_EDITABLE text verbatim', async () => {
    renderAt('/b/pulikkal/safety-classes/1', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Road Safety Class' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    controls.set({ failNext: { on: 'save', code: 'CLASS_NOT_EDITABLE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('A cancelled or finished class cannot be changed.'),
    ).toBeInTheDocument();
  });

  it('disables attendance before the class day and sends only changed rows when saving', async () => {
    // Class 2 is tomorrow (2026-12-21 > 2026-12-20 test clock or today+1) -> disabled
    const tomorrowView = renderAt('/b/pulikkal/safety-classes/2', 'staff.a@test');
    expect(await screen.findByText('Attendance opens on the class day.')).toBeInTheDocument();
    const markAll = screen.getByRole('button', { name: 'Mark all present' });
    expect(markAll).toBeDisabled();
    tomorrowView.unmount();

    // Class 1 is 2026-12-13 (past) -> enabled; change 1 of 2 invitees -> sends exactly 1 mark
    renderAt('/b/pulikkal/safety-classes/1', 'staff.a@test');
    expect(await screen.findByText('Attendance')).toBeInTheDocument();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const presentButtons = screen.getAllByRole('button', { name: 'Present' });
    fireEvent.click(presentButtons[0]);
    const saveBtns = screen.getAllByRole('button', { name: 'Save attendance' });
    fireEvent.click(saveBtns[0]);
    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).includes('/attendance') && init?.method === 'PUT',
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body)).marks).toHaveLength(1);
    });
    fetchSpy.mockRestore();
  });
});
