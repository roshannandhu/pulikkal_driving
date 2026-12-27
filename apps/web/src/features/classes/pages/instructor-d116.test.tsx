import { controls } from '@pulikkal/mock-api';
import { addDays, todayIST } from '@pulikkal/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// D-116 in the instructor's drawer (SCR-MY-STUDENTS): the same three cards and More as the office,
// the one-tap next licence step through EP-STU-18, Undo, and "Licence issued", which asks first and
// cannot be undone. instructor.a@test is Arun; his students in the seed: A01 Aarav Nair (enrolled),
// A02 Rahul Menon (learner's passed), A03 Ananya Krishnan (test scheduled), A13 Sandra Joseph
// (Learning).

type FetchSpy = { mock: { calls: Parameters<typeof fetch>[] } };

function stageBodies(spy: FetchSpy, id: number): unknown[] {
  return spy.mock.calls
    .filter(([u, init]) => String(u).endsWith(`/api/students/${id}/stage`) && init?.method === 'POST')
    .map(([, init]) => JSON.parse(String(init?.body)));
}

async function openDrawer(name: string) {
  renderAt('/b/pulikkal/my-students', 'instructor.a@test');
  fireEvent.click(
    await screen.findByRole('button', { name: new RegExp(`${name} — open class history`) }),
  );
  const drawer = within(await screen.findByRole('dialog'));
  await drawer.findByTestId('card-payment');
  return drawer;
}

/** The toast stands outside the open drawer, which hides the rest of the page from roles. */
function undoButton() {
  return screen.getByRole('button', { name: 'Undo', hidden: true });
}

async function ownerPatchesArun(permissions: Record<string, unknown>) {
  const owner = renderAt('/b/pulikkal/staff/1', 'owner@test');
  expect(await screen.findByRole('heading', { name: 'Arun' })).toBeInTheDocument();
  const res = await globalThis.fetch('/api/staff/1', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-Branch': 'pulikkal',
      'X-Requested-With': 'pulikkal',
    },
    body: JSON.stringify({ permissions }),
  });
  expect(res.status).toBe(200);
  owner.unmount();
}

describe('the three cards and More of the instructor drawer (D-116)', () => {
  setupMockApp('seed');

  it('shows Classes, Payment and Licence, and only the two step items under More', async () => {
    const drawer = await openDrawer('Rahul Menon');

    const classes = within(drawer.getByTestId('card-classes'));
    expect(classes.getByText('12 of 25')).toBeInTheDocument();
    expect(classes.getByRole('button', { name: '+1 class' })).toBeEnabled();
    expect(classes.getByRole('button', { name: '−1 class' })).toBeEnabled();
    expect(classes.getByRole('button', { name: 'Add extra classes' })).toBeInTheDocument();

    const payment = within(drawer.getByTestId('card-payment'));
    expect(payment.getByText(/^Balance ₹/)).toBeInTheDocument();
    expect(payment.getByRole('button', { name: 'Take payment' })).toBeInTheDocument();
    // Reminders are the office's.
    expect(payment.queryByRole('button', { name: 'Send reminder' })).not.toBeInTheDocument();

    expect(
      within(drawer.getByTestId('card-licence')).getByRole('button', {
        name: 'Set driving test date',
      }),
    ).toBeInTheDocument();
    for (const name of ['Update', 'Collect', 'Add extra class']) {
      expect(drawer.queryByRole('button', { name })).not.toBeInTheDocument();
    }

    fireEvent.keyDown(drawer.getByRole('button', { name: 'More' }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Change step by hand' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Go back one step',
      'Change step by hand',
    ]);
  }, 30_000);

  it('+1 class and −1 work from the card', async () => {
    const drawer = await openDrawer('Rahul Menon');
    fireEvent.click(drawer.getByRole('button', { name: '+1 class' }));
    expect(await drawer.findByText('13 of 25')).toBeInTheDocument();
    fireEvent.click(drawer.getByRole('button', { name: '−1 class' }));
    expect(await screen.findByText(/Reduce one class for/i)).toBeInTheDocument();
  }, 30_000);

  it('a Learning student has no Licence card and no More', async () => {
    const drawer = await openDrawer('Sandra Joseph');
    expect(drawer.getByTestId('card-classes')).toBeInTheDocument();
    expect(drawer.queryByTestId('card-licence')).not.toBeInTheDocument();
    expect(drawer.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  }, 30_000);

  it('without collect_fees the instructor sees the balance only, and without add_extra_classes no Add extra classes', async () => {
    await ownerPatchesArun({ collect_fees: false, add_extra_classes: false });
    const drawer = await openDrawer('Rahul Menon');
    const payment = within(drawer.getByTestId('card-payment'));
    expect(payment.getByText(/^Balance ₹/)).toBeInTheDocument();
    expect(payment.queryByRole('button')).not.toBeInTheDocument();
    const classes = within(drawer.getByTestId('card-classes'));
    expect(classes.getByRole('button', { name: '+1 class' })).toBeInTheDocument();
    expect(classes.queryByRole('button', { name: 'Add extra classes' })).not.toBeInTheDocument();
  }, 30_000);
});

describe('the next licence step for an instructor (D-116, EP-STU-18)', () => {
  setupMockApp('seed');

  it('walks a student from Enrolled to a test result, with Undo on a step that asked nothing', async () => {
    const drawer = await openDrawer('Aarav Nair');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const card = () => within(drawer.getByTestId('card-licence'));
    const testDate = addDays(todayIST(), 40);

    // Enrolled: an instructor is asked nothing; the tap saves.
    fireEvent.click(card().getByRole('button', { name: "Learner's test applied" }));
    expect(
      await screen.findByText("Learner's test applied saved for Aarav Nair."),
    ).toBeInTheDocument();
    expect(stageBodies(fetchSpy, 1)).toEqual([{ stage: 'learners_applied' }]);

    // Undo puts the earlier stage back.
    fireEvent.click(undoButton());
    expect(await screen.findByText('Undone.')).toBeInTheDocument();
    expect(stageBodies(fetchSpy, 1)).toEqual([{ stage: 'learners_applied' }, { stage: 'enrolled' }]);
    fireEvent.click(await card().findByRole('button', { name: "Learner's test applied" }));

    // Learner's applied: the date passed.
    fireEvent.click(await card().findByRole('button', { name: "Learner's test passed" }));
    let dialog = within(await screen.findByRole('dialog', { name: "Learner's test passed" }));
    expect(dialog.queryByLabelText(/^Stage/)).not.toBeInTheDocument();
    expect(dialog.getByLabelText(/Date passed/)).toHaveValue(todayIST());
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    expect(
      await screen.findByText("Learner's test passed saved for Aarav Nair."),
    ).toBeInTheDocument();

    // Learner's passed: the test date, which the step needs.
    fireEvent.click(await card().findByRole('button', { name: 'Set driving test date' }));
    dialog = within(await screen.findByRole('dialog', { name: 'Set driving test date' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    expect(await dialog.findByText('Choose the test date.')).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(/Test date/), { target: { value: testDate } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    const anyway = await screen.findByRole('button', { name: 'Save anyway' }).catch(() => null);
    if (anyway) fireEvent.click(anyway);
    expect(
      await screen.findByText('Set driving test date saved for Aarav Nair.'),
    ).toBeInTheDocument();
    expect(await card().findByText(/^Test on /)).toBeInTheDocument();

    // Test scheduled: failed, then a new date, then passed.
    fireEvent.click(await card().findByRole('button', { name: 'Test failed' }));
    expect(await screen.findByText('Test failed saved for Aarav Nair.')).toBeInTheDocument();
    fireEvent.click(await card().findByRole('button', { name: 'Set new test date' }));
    dialog = within(await screen.findByRole('dialog', { name: 'Set new test date' }));
    fireEvent.change(dialog.getByLabelText(/Test date/), {
      target: { value: addDays(testDate, 14) },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));
    const again = await screen.findByRole('button', { name: 'Save anyway' }).catch(() => null);
    if (again) fireEvent.click(again);
    expect(await screen.findByText('Set new test date saved for Aarav Nair.')).toBeInTheDocument();
    fireEvent.click(await card().findByRole('button', { name: 'Test passed' }));
    expect(await screen.findByText('Test passed saved for Aarav Nair.')).toBeInTheDocument();
    expect(await card().findByRole('button', { name: 'Licence issued' })).toBeInTheDocument();

    expect(stageBodies(fetchSpy, 1).slice(2)).toMatchObject([
      { stage: 'learners_applied' },
      { stage: 'learners_passed', passed_on: todayIST() },
      { stage: 'test_scheduled', test_date: testDate },
      { stage: 'test_failed' },
      { stage: 'test_scheduled', test_date: addDays(testDate, 14) },
      { stage: 'test_passed' },
    ]);
  }, 90_000);

  it('Licence issued asks first, shows no Undo, and the student leaves the list', async () => {
    const drawer = await openDrawer('Ananya Krishnan');
    const card = () => within(drawer.getByTestId('card-licence'));
    fireEvent.click(card().getByRole('button', { name: 'Test passed' }));
    expect(await screen.findByText('Test passed saved for Ananya Krishnan.')).toBeInTheDocument();
    fireEvent.click(await card().findByRole('button', { name: 'Licence issued' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Licence issued' }));
    fireEvent.change(dialog.getByLabelText('Licence number'), {
      target: { value: 'KL10 2026 00077' },
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));

    // Nothing is sent before the question is answered.
    const confirm = within(
      await screen.findByRole('alertdialog', { name: 'Mark the licence as issued?' }),
    );
    expect(
      confirm.getByText('Ananya Krishnan will leave your list. This cannot be undone here.'),
    ).toBeInTheDocument();
    expect(confirm.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    expect(stageBodies(fetchSpy, 3)).toEqual([]);

    fireEvent.click(confirm.getByRole('button', { name: 'Mark as issued' }));
    expect(await screen.findByText('Licence issued saved for Ananya Krishnan.')).toBeInTheDocument();
    expect(stageBodies(fetchSpy, 3)).toEqual([
      { stage: 'licence_issued', licence_no: 'KL10 2026 00077', licence_issued_on: todayIST() },
    ]);
    // The only Undo left on the screen belongs to the earlier "Test passed" toast, if it is still up:
    // the toast of the licence carries none.
    const licenceToast = screen
      .getByText('Licence issued saved for Ananya Krishnan.')
      .closest<HTMLElement>('[role="status"]')!;
    expect(
      within(licenceToast).queryByRole('button', { name: 'Undo', hidden: true }),
    ).not.toBeInTheDocument();
    expect(within(licenceToast).getByRole('button', { name: 'Dismiss', hidden: true })).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /\+1 class for Ananya Krishnan/ }),
      ).not.toBeInTheDocument(),
    );
  }, 60_000);

  it('blocked: a step the server refuses for the application number hides the button and says whom to ask', async () => {
    const drawer = await openDrawer('Ananya Krishnan');
    const card = within(drawer.getByTestId('card-licence'));
    controls.set({ failNext: { on: 'save', code: 'APP_NO_REQUIRED' } });
    fireEvent.click(card.getByRole('button', { name: 'Test passed' }));

    expect(
      await card.findByText(
        'Needs the application number. Ask the office to add the application number.',
      ),
    ).toBeInTheDocument();
    expect(card.queryByRole('button', { name: 'Test passed' })).not.toBeInTheDocument();
    expect(card.queryByRole('button', { name: 'Test failed' })).not.toBeInTheDocument();
    expect(card.queryByRole('button', { name: 'Add application number' })).not.toBeInTheDocument();
    expect(screen.queryByText('Test passed saved for Ananya Krishnan.')).not.toBeInTheDocument();
  }, 30_000);

  it('Go back one step asks first and sends the stage before; it is not offered at Enrolled', async () => {
    const drawer = await openDrawer('Rahul Menon');
    fireEvent.keyDown(drawer.getByRole('button', { name: 'More' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Go back one step' }));
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const confirm = within(
      await screen.findByRole('alertdialog', {
        name: "Move Rahul Menon back to Learner's applied?",
      }),
    );
    fireEvent.click(confirm.getByRole('button', { name: 'Move back' }));
    expect(await screen.findByText('Undone.')).toBeInTheDocument();
    expect(stageBodies(fetchSpy, 2)).toEqual([{ stage: 'learners_applied' }]);
    expect(
      await within(drawer.getByTestId('card-licence')).findByRole('button', {
        name: "Learner's test passed",
      }),
    ).toBeInTheDocument();
    cleanup();

    const enrolled = await openDrawer('Aarav Nair');
    fireEvent.keyDown(enrolled.getByRole('button', { name: 'More' }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Change step by hand' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Go back one step' })).not.toBeInTheDocument();
  }, 60_000);
});
