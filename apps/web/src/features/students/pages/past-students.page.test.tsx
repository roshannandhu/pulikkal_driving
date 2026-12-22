import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// The seed holds three past students (D-091): A14 (Learning + Licence, licence KL1020260001234, Arun),
// A15 (Licence Only, licence KL1020260000777, no instructor) and A16 (Learning, all classes done, Arun).

describe('SCR-PAST-STUDENTS (F20, D-091)', () => {
  setupMockApp('seed');

  it('lists the finished students with one folder for each instructor', async () => {
    renderAt('/b/pulikkal/past-students', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Past students' })).toBeInTheDocument();

    const table = within(await screen.findByRole('table', { name: 'Past students list' }));
    expect(table.getByText('KL1020260001234')).toBeInTheDocument();
    expect(table.getByText('KL1020260000777')).toBeInTheDocument();
    // No daily-list student is here.
    expect(table.queryByText('Aarav Nair')).not.toBeInTheDocument();

    const folders = within(screen.getByRole('navigation', { name: 'Folders' }));
    expect(folders.getByRole('button', { name: /^All\s*3$/ })).toBeInTheDocument();
    expect(folders.getByRole('button', { name: /^Arun\s*2$/ })).toBeInTheDocument();
    expect(folders.getByRole('button', { name: /^No instructor\s*1$/ })).toBeInTheDocument();
  });

  it('finds one student by licence number, and narrows the list by folder', async () => {
    renderAt('/b/pulikkal/past-students', 'staff.a@test');
    // The table is drawn again after each search, so it is looked up each time.
    const table = () => within(screen.getByRole('table', { name: 'Past students list' }));
    await waitFor(() => expect(table().getByText('KL1020260000777')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText(/licence number/i), {
      target: { value: 'KL1020260001234' },
    });
    await waitFor(() => {
      expect(table().queryByText('KL1020260000777')).not.toBeInTheDocument();
      expect(table().getByText('KL1020260001234')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/licence number/i), { target: { value: '' } });
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Folders' })).getByRole('button', {
        name: /^No instructor/,
      }),
    );
    await waitFor(() => {
      expect(table().queryByText('KL1020260001234')).not.toBeInTheDocument();
      expect(table().getByText('KL1020260000777')).toBeInTheDocument();
    });
  });

  it('an instructor never reaches it (BR-STU-16)', async () => {
    const { router } = renderAt('/b/pulikkal/past-students', 'instructor.a@test');
    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal/my-students'));
  });
});
