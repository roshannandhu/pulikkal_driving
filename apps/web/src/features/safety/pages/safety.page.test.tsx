import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

const NO_GROUP_WARNING = 'No group is ticked, so no WhatsApp message will go.';

describe('SCR-SAFETY (F11-S09)', () => {
  setupMockApp('seed');

  it('lists upcoming and past classes and never uses the forbidden word', async () => {
    renderAt('/b/pulikkal/safety-classes', 'staff.a@test');
    expect(await screen.findByText('Upcoming')).toBeInTheDocument();
    expect(screen.getByText('Past')).toBeInTheDocument();
    expect(screen.getByText('Invited 2')).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(/\bexam\b/i);
  });

  it('limits reminders to 4, shows ignored warning when after start, and updates invited count', async () => {
    renderAt('/b/pulikkal/safety-classes', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'New class' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    const addReminderBtn = screen.getByRole('button', { name: 'Add reminder' });
    fireEvent.click(addReminderBtn);
    fireEvent.click(addReminderBtn);
    fireEvent.click(addReminderBtn);
    await waitFor(() => expect(addReminderBtn).toBeDisabled());

    // Set class start time earlier than 07:00 so 0-days-before reminder at 07:00 is ignored
    const startTimeInput = screen.getByLabelText(/Start time/i);
    fireEvent.change(startTimeInput, { target: { value: '06:00' } });
    expect(
      await screen.findAllByText('Ignored: this is after the class starts'),
    ).not.toHaveLength(0);

    // Selecting Boys group updates invited count line
    const groupCheckbox = await screen.findByLabelText('Pulikkal Boys Dec 2026');
    fireEvent.click(groupCheckbox);
    expect(screen.getByText('1 student will be invited.')).toBeInTheDocument();
  });

  it('says the groups are told, and warns until a group with a WhatsApp link is ticked (D-143)', async () => {
    renderAt('/b/pulikkal/safety-classes', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'New class' }));
    const dialog = within(await screen.findByRole('dialog'));

    expect(
      dialog.getByText(
        'The groups are told once now, when you create the class. Each reminder tells them again.',
      ),
    ).toBeInTheDocument();
    expect(
      dialog.getByText('The WhatsApp messages go to the groups ticked here.'),
    ).toBeInTheDocument();
    expect(dialog.getByText(NO_GROUP_WARNING)).toBeInTheDocument();

    // A picked student is on the attendance list and gets no message: the warning stays.
    fireEvent.mouseDown(dialog.getByRole('tab', { name: 'Pick students' }));
    expect(
      dialog.getByText('Picked students are on the attendance list. They get no WhatsApp message.'),
    ).toBeInTheDocument();
    fireEvent.click(await dialog.findByLabelText(/PLK-00001/));
    expect(dialog.getByText('1 student will be invited.')).toBeInTheDocument();
    expect(dialog.getByText(NO_GROUP_WARNING)).toBeInTheDocument();

    fireEvent.mouseDown(dialog.getByRole('tab', { name: 'By group' }));
    fireEvent.click(await dialog.findByLabelText('Pulikkal Boys Dec 2026'));
    expect(dialog.queryByText(NO_GROUP_WARNING)).not.toBeInTheDocument();
  });

  it('marks a group with no WhatsApp link, and ticking only that group still warns (D-143)', async () => {
    renderAt('/b/pulikkal/safety-classes', 'staff.a@test');
    // Groups are made by link since D-113, so the mock has none without a link: EP-GRP-01 is answered
    // here with the Boys group as it was before a link was pasted.
    const mockFetch = globalThis.fetch;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const res = await mockFetch(input, init);
      if (!/\/api\/groups(\?|$)/.test(String(input))) return res;
      const body = await res.json();
      body.items = body.items.map((g: { name: string }) =>
        g.name === 'Pulikkal Boys Dec 2026' ? { ...g, wa_status: 'pending', invite_link: null } : g,
      );
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    fireEvent.click(await screen.findByRole('button', { name: 'New class' }));
    const dialog = within(await screen.findByRole('dialog'));
    const boys = await dialog.findByLabelText('Pulikkal Boys Dec 2026');
    expect(dialog.getAllByText('No WhatsApp link')).toHaveLength(1);

    fireEvent.click(boys);
    expect(dialog.getByText(NO_GROUP_WARNING)).toBeInTheDocument();
    fireEvent.click(dialog.getByLabelText('Pulikkal Girls Dec 2026'));
    expect(dialog.queryByText(NO_GROUP_WARNING)).not.toBeInTheDocument();
  });

  it('after Create class says what was queued, and the class page names the group it tells (D-143)', async () => {
    const { router } = renderAt('/b/pulikkal/safety-classes', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'New class' }));
    const dialog = within(await screen.findByRole('dialog'));
    // A class that has started tells nobody (BR-WA-47), so this one is far ahead.
    fireEvent.change(dialog.getByLabelText(/^Date/), { target: { value: '2099-01-01' } });
    fireEvent.click(await dialog.findByLabelText('Pulikkal Boys Dec 2026'));
    fireEvent.click(dialog.getByRole('button', { name: 'Create class' }));

    expect(
      await screen.findByText(/^Class created\. 1 students invited\. The groups are told: /),
    ).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/safety-classes\/\d+$/), {
      timeout: 4000,
    });
    const tells = (await screen.findByText('Tells on WhatsApp:')).parentElement!;
    expect(within(tells).getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
  });

  it('after Create class with no group says no message was queued, and the class page warns (D-143)', async () => {
    const { router } = renderAt('/b/pulikkal/safety-classes', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'New class' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(/^Date/), { target: { value: '2099-01-01' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Create class' }));

    expect(
      await screen.findByText('Class created. 0 students invited. No WhatsApp message was queued.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/safety-classes\/\d+$/), {
      timeout: 4000,
    });
    expect(
      await screen.findByText(
        'No WhatsApp group, so nobody is told on WhatsApp. Tick a group under Add students.',
      ),
    ).toBeInTheDocument();
  });
});
