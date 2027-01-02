import { controls } from '@pulikkal/mock-api';
import { addDays, todayIST } from '@pulikkal/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// D-116 on SCR-STUDENT-PROFILE: three cards, More, the one-tap next licence step, Undo and
// "Go back one step". Seed: A01 Aarav Nair (enrolled), A02 Rahul Menon (learner's passed),
// A03 Ananya Krishnan (test scheduled), A05 Karthik Pillai (Licence Only), A11 Nikhil Babu (no
// application number), A12 Roshan Kumar (learner's applied), A13 Sandra Joseph (Learning).

setupMockApp('seed');

type FetchSpy = { mock: { calls: Parameters<typeof fetch>[] } };

/** The JSON bodies sent to a path with a method, oldest first. */
function bodies(spy: FetchSpy, method: string, pathEnd: string): unknown[] {
  return spy.mock.calls
    .filter(([u, init]) => String(u).endsWith(pathEnd) && init?.method === method)
    .map(([, init]) => JSON.parse(String(init?.body)));
}

async function openProfile(id: number, name: string) {
  renderAt(`/b/pulikkal/students/${id}`, 'staff.a@test');
  expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
  return within(document.getElementById('main-content')!);
}

async function chooseMore(name: string) {
  const main = within(document.getElementById('main-content')!);
  fireEvent.keyDown(main.getByRole('button', { name: 'More' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

describe('the three cards and More of the staff profile (D-116)', () => {
  it('shows Classes, Payment and Licence with one name for each action, and everything else under More', async () => {
    const main = await openProfile(2, 'Rahul Menon');

    const classes = within(main.getByTestId('card-classes'));
    expect(classes.getByText('12 of 25')).toBeInTheDocument();
    expect(classes.getByRole('button', { name: '+1 road' })).toBeEnabled();
    expect(classes.getByRole('button', { name: '−1 class' })).toBeEnabled();
    expect(classes.getByRole('button', { name: 'Add extra classes' })).toBeInTheDocument();

    const payment = within(main.getByTestId('card-payment'));
    expect(payment.getByText(/^Balance ₹/)).toBeInTheDocument();
    expect(payment.getByRole('button', { name: 'Take payment' })).toBeInTheDocument();
    expect(payment.getByRole('button', { name: 'Send reminder' })).toBeInTheDocument();

    const licence = within(main.getByTestId('card-licence'));
    expect(
      within(licence.getByRole('list', { name: 'Status progress' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Enrolled', "Learner's applied", "3Learner's passed", '4Driving test', '5Licence']);
    expect(licence.getByRole('button', { name: 'Set driving test date' })).toBeInTheDocument();

    // The old controls are gone.
    for (const name of ['Record payment', 'Edit', 'Discount', 'Remind']) {
      expect(main.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(main.queryByLabelText('Change stage')).not.toBeInTheDocument();

    fireEvent.keyDown(main.getByRole('button', { name: 'More' }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Archive' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Edit details',
      'Give discount',
      'Refund',
      'Change driving test date',
      // D-150: the two fees of a type with a licence.
      'Add retest fee',
      'Add reissue fee',
      'Go back one step',
      'Change step by hand',
      'Do not message',
      'Archive',
      'Delete student',
    ]);
  }, 30_000);

  it('a Learning student has no Licence card and a Licence Only student has no Classes card', async () => {
    const learning = await openProfile(13, 'Sandra Joseph');
    expect(learning.getByTestId('card-classes')).toBeInTheDocument();
    expect(learning.getByTestId('card-payment')).toBeInTheDocument();
    expect(learning.queryByTestId('card-licence')).not.toBeInTheDocument();
    cleanup();

    const licenceOnly = await openProfile(5, 'Karthik Pillai');
    expect(licenceOnly.queryByTestId('card-classes')).not.toBeInTheDocument();
    expect(licenceOnly.getByTestId('card-payment')).toBeInTheDocument();
    const licence = within(licenceOnly.getByTestId('card-licence'));
    // A scheduled test: two buttons, the caption says when.
    expect(licence.getByText(/^Test on /)).toBeInTheDocument();
    expect(licence.getByRole('button', { name: 'Test passed' })).toBeInTheDocument();
    expect(licence.getByRole('button', { name: 'Test failed' })).toBeInTheDocument();
  }, 30_000);

  it('+1 road on the card saves a road class of today, with no instructor (D-136, D-147)', async () => {
    const main = await openProfile(2, 'Rahul Menon');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(
      within(main.getByTestId('card-classes')).getByRole('button', { name: '+1 road' }),
    );
    expect(
      await screen.findByText('Road class 13 of 25 saved for Rahul Menon.'),
    ).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/2/classes')).toEqual([
      { action: 'complete', class_type: 'road', class_date: todayIST() },
    ]);
    expect(await main.findByText('13 of 25')).toBeInTheDocument();
  }, 30_000);
});

describe('the next licence step for staff (D-116)', () => {
  it('walks a student from Enrolled to Licence issued, one button at a time', async () => {
    const main = await openProfile(1, 'Aarav Nair');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const card = () => within(main.getByTestId('card-licence'));
    const testDate = addDays(todayIST(), 40);

    // Enrolled: staff give the learner's test date (EP-STU-21).
    fireEvent.click(card().getByRole('button', { name: "Learner's test applied" }));
    let dialog = within(await screen.findByRole('dialog', { name: "Learner's test applied" }));
    expect(dialog.queryByLabelText(/Clear/)).not.toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText("Learner's test date"), {
      target: { value: addDays(todayIST(), 3) },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    expect(
      await screen.findByText("Learner's test applied saved for Aarav Nair."),
    ).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/learners-test-date')).toEqual([
      { student_ids: [1], learners_test_date: addDays(todayIST(), 3) },
    ]);

    // Learner's applied: the date passed, today unless changed (EP-STU-07).
    fireEvent.click(await card().findByRole('button', { name: "Learner's test passed" }));
    dialog = within(await screen.findByRole('dialog', { name: "Learner's test passed" }));
    expect(dialog.getByLabelText(/Date passed/)).toHaveValue(todayIST());
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    expect(
      await screen.findByText("Learner's test passed saved for Aarav Nair."),
    ).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/learners-passed')).toEqual([
      { student_ids: [1], passed_on: todayIST() },
    ]);

    // Learner's passed: the driving test date (EP-STU-08).
    fireEvent.click(await card().findByRole('button', { name: 'Set driving test date' }));
    dialog = within(await screen.findByRole('dialog', { name: 'Set driving test date' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    expect(await dialog.findByText('Choose the test date.')).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText('Test date'), { target: { value: testDate } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    const anyway = await screen.findByRole('button', { name: 'Save anyway' }).catch(() => null);
    if (anyway) fireEvent.click(anyway);
    expect(
      await screen.findByText('Set driving test date saved for Aarav Nair.'),
    ).toBeInTheDocument();
    expect(await card().findByText(/^Test on /)).toBeInTheDocument();

    // Test scheduled: two buttons that ask nothing (EP-STU-04). Failed first, then a new date.
    fireEvent.click(await card().findByRole('button', { name: 'Test failed' }));
    expect(await screen.findByText('Test failed saved for Aarav Nair.')).toBeInTheDocument();
    expect(await card().findByText('Test failed')).toBeInTheDocument();
    fireEvent.click(await card().findByRole('button', { name: 'Set new test date' }));
    dialog = within(await screen.findByRole('dialog', { name: 'Set new test date' }));
    fireEvent.change(dialog.getByLabelText('Test date'), {
      target: { value: addDays(testDate, 14) },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    const again = await screen.findByRole('button', { name: 'Save anyway' }).catch(() => null);
    if (again) fireEvent.click(again);
    expect(await screen.findByText('Set new test date saved for Aarav Nair.')).toBeInTheDocument();

    fireEvent.click(await card().findByRole('button', { name: 'Test passed' }));
    expect(await screen.findByText('Test passed saved for Aarav Nair.')).toBeInTheDocument();
    expect(await card().findByText('Test passed')).toBeInTheDocument();

    // Test passed: the licence number (optional) and the date (EP-STU-04).
    fireEvent.click(await card().findByRole('button', { name: 'Licence issued' }));
    dialog = within(await screen.findByRole('dialog', { name: 'Licence issued' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    expect(await screen.findByText('Licence issued saved for Aarav Nair.')).toBeInTheDocument();
    expect(bodies(fetchSpy, 'PATCH', '/api/students/1')).toEqual([
      { stage: 'test_failed' },
      { stage: 'test_passed' },
      { stage: 'licence_issued', licence_no: null, licence_issued_on: todayIST() },
    ]);

    // After the licence: the bar is full, the line says when, and no step is left.
    expect(await card().findByText(/^Licence issued on /)).toBeInTheDocument();
    expect(card().queryByText('Next step')).not.toBeInTheDocument();
    expect(await main.findByText('Past')).toBeInTheDocument();
  }, 90_000);

  it('blocked: without the application number there is no step button, only Add application number', async () => {
    const main = await openProfile(11, 'Nikhil Babu');
    const licence = within(main.getByTestId('card-licence'));
    expect(licence.getByText('Needs the application number.')).toBeInTheDocument();
    expect(
      licence.queryByRole('button', { name: "Learner's test applied" }),
    ).not.toBeInTheDocument();
    expect(licence.queryByText('Next step')).not.toBeInTheDocument();

    fireEvent.click(licence.getByRole('button', { name: 'Add application number' }));
    const form = within(await screen.findByRole('dialog'));
    expect(await form.findByLabelText(/Licence application number/)).toBeInTheDocument();
  }, 30_000);
});

describe('Undo and Go back one step for staff (D-116)', () => {
  it('Undo on the toast clears the test date the step set, which puts the stage back', async () => {
    const main = await openProfile(2, 'Rahul Menon');
    const card = () => within(main.getByTestId('card-licence'));
    fireEvent.click(card().getByRole('button', { name: 'Set driving test date' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Set driving test date' }));
    fireEvent.change(dialog.getByLabelText('Test date'), {
      target: { value: addDays(todayIST(), 45) },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    const anyway = await screen.findByRole('button', { name: 'Save anyway' }).catch(() => null);
    if (anyway) fireEvent.click(anyway);
    expect(
      await screen.findByText('Set driving test date saved for Rahul Menon.'),
    ).toBeInTheDocument();
    expect(await card().findByRole('button', { name: 'Test passed' })).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Undone.')).toBeInTheDocument();
    // Clearing the date alone returns Learner's passed (BR-STU-12): one call, no second one.
    expect(bodies(fetchSpy, 'POST', '/api/students/test-date')).toEqual([
      { student_ids: [2], test_date: null },
    ]);
    expect(bodies(fetchSpy, 'PATCH', '/api/students/2')).toEqual([]);
    expect(await card().findByRole('button', { name: 'Set driving test date' })).toBeInTheDocument();
    expect(card().queryByText(/^Test on /)).not.toBeInTheDocument();
  }, 60_000);

  it('Undo of a learner’s pass sends the stage before and clears the pass date', async () => {
    const main = await openProfile(12, 'Roshan Kumar');
    const card = () => within(main.getByTestId('card-licence'));
    fireEvent.click(card().getByRole('button', { name: "Learner's test passed" }));
    const dialog = within(await screen.findByRole('dialog', { name: "Learner's test passed" }));
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    expect(
      await screen.findByText("Learner's test passed saved for Roshan Kumar."),
    ).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Undone.')).toBeInTheDocument();
    expect(bodies(fetchSpy, 'PATCH', '/api/students/12')).toEqual([
      { stage: 'learners_applied', learners_passed_on: null },
    ]);
    expect(await card().findByRole('button', { name: "Learner's test passed" })).toBeInTheDocument();
  }, 60_000);

  it('a failed Undo shows the error and does not say Undone', async () => {
    const main = await openProfile(3, 'Ananya Krishnan');
    fireEvent.click(
      within(main.getByTestId('card-licence')).getByRole('button', { name: 'Test passed' }),
    );
    expect(await screen.findByText('Test passed saved for Ananya Krishnan.')).toBeInTheDocument();

    controls.set({ failNext: { on: 'save', code: 'STUDENT_ARCHIVED' } });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(
      await screen.findByText('This student is archived. Restore the student first.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Undone.')).not.toBeInTheDocument();
  }, 60_000);

  it('Go back one step asks first, then moves the student back; it is not offered at Enrolled', async () => {
    const main = await openProfile(3, 'Ananya Krishnan');
    await chooseMore('Go back one step');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const confirm = within(
      await screen.findByRole('alertdialog', {
        name: "Move Ananya Krishnan back to Learner's passed?",
      }),
    );
    expect(confirm.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Move back' }));
    expect(await screen.findByText('Undone.')).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/test-date')).toEqual([
      { student_ids: [3], test_date: null },
    ]);
    expect(
      await within(main.getByTestId('card-licence')).findByRole('button', {
        name: 'Set driving test date',
      }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    cleanup();

    const enrolled = await openProfile(1, 'Aarav Nair');
    fireEvent.keyDown(enrolled.getByRole('button', { name: 'More' }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Change step by hand' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Go back one step' })).not.toBeInTheDocument();
  }, 60_000);
});
