import { addDays, formatDate, todayIST } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// F22 (D-105, D-106): the learner's test date on the students list and the profile. In the seed A12
// (Roshan Kumar, id 12) has a learner's test tomorrow and A11 (Nikhil Babu, id 11) has no application
// number.

setupMockApp('seed');

function openMore() {
  const main = document.getElementById('main-content')!;
  fireEvent.keyDown(within(main).getByRole('button', { name: 'More' }), { key: 'Enter' });
}

describe("SCR-STUDENTS: the learner's test date (F22)", () => {
  it('shows the second line of the Test date column and the bulk action', async () => {
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Roshan Kumar')).toBeInTheDocument();
    const short = formatDate(addDays(todayIST(), 1)).slice(0, -5);
    expect(screen.getByText(`Learner's test ${short}`)).toBeInTheDocument();
    // Aarav Nair has no learner's test date: one such line for A12, one for A07.
    expect(screen.getAllByText(/^Learner's test \d/)).toHaveLength(2);

    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    expect(await screen.findByText('1 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: "Set learner's test date" }));
    expect(
      await screen.findByRole('dialog', { name: "Set learner's test date" }),
    ).toBeInTheDocument();
  }, 30_000);
});

describe("SCR-STUDENT-PROFILE: the learner's test date and the application number (F22)", () => {
  it('shows the date in the student details', async () => {
    renderAt('/b/pulikkal/students/12', 'staff.a@test');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Roshan Kumar' }),
    ).toBeInTheDocument();
    const row = screen.getByText("Learner's test date").parentElement!;
    expect(row).toHaveTextContent(formatDate(addDays(todayIST(), 1)));
  }, 30_000);

  it('sets the date from the More menu, and the stage reads Learner-s applied (EP-STU-21)', async () => {
    renderAt('/b/pulikkal/students/1', 'staff.a@test');
    expect(await screen.findByRole('heading', { level: 1, name: 'Aarav Nair' })).toBeInTheDocument();
    const main = within(document.getElementById('main-content')!);
    const before = main.queryAllByText("Learner's applied").length;
    openMore();
    fireEvent.click(await screen.findByRole('menuitem', { name: "Change learner's test date" }));
    const dialog = within(await screen.findByRole('dialog', { name: "Set learner's test date" }));
    fireEvent.change(dialog.getByLabelText("Learner's test date"), {
      target: { value: '2026-12-27' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText("Learner's test date saved.")).toBeInTheDocument();
    expect(await screen.findByText('27 Dec 2026')).toBeInTheDocument();
    // The stage badge of the header now reads Learner's applied too (BR-STU-21).
    await waitFor(() =>
      expect(main.queryAllByText("Learner's applied").length).toBeGreaterThan(before),
    );
  }, 30_000);

  it('a student with no application number is told to add it first, for the date and for the stage', async () => {
    renderAt('/b/pulikkal/students/11', 'staff.a@test');
    expect(await screen.findByRole('heading', { level: 1, name: 'Nikhil Babu' })).toBeInTheDocument();
    openMore();
    fireEvent.click(await screen.findByRole('menuitem', { name: "Change learner's test date" }));
    const dialog = within(await screen.findByRole('dialog', { name: "Set learner's test date" }));
    fireEvent.change(dialog.getByLabelText("Learner's test date"), {
      target: { value: '2026-12-27' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Add the application number first. Use Edit.'),
    ).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    openMore();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Change step by hand' }));
    const byHand = within(await screen.findByRole('dialog', { name: 'Change step by hand' }));
    fireEvent.change(byHand.getByLabelText('Stage'), { target: { value: 'test_passed' } });
    fireEvent.click(byHand.getByRole('button', { name: 'Save step' }));
    expect(
      await screen.findByText(
        "Add the licence application number first. It is needed before the learner's test and the driving test.",
      ),
    ).toBeInTheDocument();
  }, 30_000);
});
