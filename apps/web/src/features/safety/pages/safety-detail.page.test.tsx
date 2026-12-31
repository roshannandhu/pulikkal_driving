import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

const NO_GROUP_WARNING =
  'No WhatsApp group, so nobody is told on WhatsApp. Tick a group under Add students.';

describe('SCR-SAFETY-DETAIL (F11-S10)', () => {
  setupMockApp('seed');

  it('cancels with notify: true and disables every control except Create next class', async () => {
    renderAt('/b/pulikkal/safety-classes/2', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Road Safety Class' })).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel class' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    // D-143: the class has groups, so the dialog offers to tell them, ticked.
    expect(
      screen.getByText('Cancel this class? Messages not yet sent are stopped.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Tell the groups on WhatsApp')).toBeChecked();

    const dialogButtons = screen.getAllByRole('button', { name: 'Cancel class' });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);

    await waitFor(() => {
      const cancelCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/cancel'));
      expect(cancelCall).toBeTruthy();
      expect(JSON.parse(String(cancelCall![1]?.body)).notify).toBe(true);
    });
    expect(
      await screen.findByText('Class cancelled. The groups will be told.'),
    ).toBeInTheDocument();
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

  it('names the groups the class tells; a class with no group says so and is cancelled with notify: false (D-143)', async () => {
    const withGroups = renderAt('/b/pulikkal/safety-classes/2', 'staff.a@test');
    const tells = (await screen.findByText('Tells on WhatsApp:')).parentElement!;
    expect(within(tells).getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    expect(within(tells).getByText('Pulikkal Girls Dec 2026')).toBeInTheDocument();
    expect(screen.queryByText(NO_GROUP_WARNING)).not.toBeInTheDocument();
    expect(
      screen.queryByText('No group is linked, so no reminder is sent.'),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText('No message failed or expired for this class.'),
    ).toBeInTheDocument();
    withGroups.unmount();

    renderAt('/b/pulikkal/safety-classes/1', 'staff.a@test');
    expect(await screen.findByText(NO_GROUP_WARNING)).toBeInTheDocument();
    expect(screen.queryByText('Tells on WhatsApp:')).not.toBeInTheDocument();
    expect(screen.getByText('No group is linked, so no reminder is sent.')).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel class' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel class' }));
    await waitFor(() => {
      const cancelCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/cancel'));
      expect(cancelCall).toBeTruthy();
      expect(JSON.parse(String(cancelCall![1]?.body))).toEqual({ notify: false });
    });
    expect(await screen.findByText('Class cancelled.')).toBeInTheDocument();
  });

  it('Edit offers "Tell the groups about the change on WhatsApp" only for a class that has a group (D-143)', async () => {
    const label = 'Tell the groups about the change on WhatsApp';
    // Presses Save in the Edit dialog and gives back the body of the PATCH it sends.
    const saveAndReadBody = async (): Promise<Record<string, unknown>> => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      const call = await waitFor(() => {
        const found = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
        expect(found).toBeTruthy();
        return found!;
      });
      fetchSpy.mockRestore();
      return JSON.parse(String(call[1]?.body));
    };

    // Class 2 tells the Boys and Girls groups: the box appears when the place changes, ticked.
    const withGroups = renderAt('/b/pulikkal/safety-classes/2', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const place = await screen.findByLabelText('Place');
    expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    fireEvent.change(place, { target: { value: 'Hall B' } });
    expect(screen.getByLabelText(label)).toBeChecked();
    expect(await saveAndReadBody()).toMatchObject({ place: 'Hall B', notify: true });
    expect(await screen.findByText('Saved. The groups will be told.')).toBeInTheDocument();
    withGroups.unmount();

    // Class 1 has no group: no box, and `notify` is not sent.
    renderAt('/b/pulikkal/safety-classes/1', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(await screen.findByLabelText('Place'), { target: { value: 'Hall B' } });
    expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    const body = await saveAndReadBody();
    expect(body).toMatchObject({ place: 'Hall B' });
    expect(body).not.toHaveProperty('notify');
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('Add students uses the picker of the create dialog, and a group ticked there joins the chips (D-143)', async () => {
    renderAt('/b/pulikkal/safety-classes/1', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add students' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      dialog.getByText('The WhatsApp messages go to the groups ticked here.'),
    ).toBeInTheDocument();
    fireEvent.mouseDown(dialog.getByRole('tab', { name: 'Pick students' }));
    expect(
      dialog.getByText('Picked students are on the attendance list. They get no WhatsApp message.'),
    ).toBeInTheDocument();

    fireEvent.mouseDown(dialog.getByRole('tab', { name: 'By group' }));
    fireEvent.click(await dialog.findByLabelText('Pulikkal Boys Dec 2026'));
    fireEvent.click(dialog.getByRole('button', { name: 'Add' }));

    const tells = (await screen.findByText('Tells on WhatsApp:')).parentElement!;
    expect(within(tells).getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    expect(screen.queryByText(NO_GROUP_WARNING)).not.toBeInTheDocument();
  });
});

describe('SCR-SAFETY-DETAIL "Message did not reach" (D-143)', () => {
  // The `demo` data set has one expired message of class 2, posted to the Boys group.
  setupMockApp('demo');

  it('lists the group message that expired by its group name, with Copy text and Mark as sent', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    renderAt('/b/pulikkal/safety-classes/2', 'staff.a@test');
    expect(
      await screen.findByRole('heading', { name: 'Message did not reach' }),
    ).toBeInTheDocument();
    const row = within((await screen.findByText('Road Safety Class reminder')).closest('li')!);
    expect(row.getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    // A group has no number to call and no chat link: the text is copied and posted by hand.
    expect(row.queryByRole('link', { name: 'Call' })).not.toBeInTheDocument();
    expect(row.queryByRole('button', { name: 'Open in WhatsApp' })).not.toBeInTheDocument();

    fireEvent.click(row.getByRole('button', { name: 'Copy text' }));
    expect(await screen.findByText('Message text copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Main Hall'));

    fireEvent.click(row.getByRole('button', { name: 'Mark as sent' }));
    expect(
      await screen.findByText('No message failed or expired for this class.'),
    ).toBeInTheDocument();
  });
});
