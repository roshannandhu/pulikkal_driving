import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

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
});
