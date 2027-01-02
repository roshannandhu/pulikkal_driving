import { todayIST } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// T-CLS-22 (docs/09 §2 "Road and ground classes", D-147), on the mock. Seed: A02 Rahul Menon has done 12
// of 25 classes and no ground classes; A01 Aarav Nair has done 0 of 25 and no ground classes.

setupMockApp('seed');

type FetchSpy = { mock: { calls: Parameters<typeof fetch>[] } };

/** The JSON bodies sent to a path with a method, oldest first. */
function bodies(spy: FetchSpy, method: string, pathEnd: string): Record<string, unknown>[] {
  return spy.mock.calls
    .filter(([u, init]) => String(u).endsWith(pathEnd) && init?.method === method)
    .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
}

/** Staff give A02 five ground classes and mark one: 12 road of 25 and 1 ground of 5. */
async function giveRahulGroundClasses() {
  const headers = {
    Authorization: 'Bearer mock.staff.a@test',
    'Content-Type': 'application/json',
    'X-Branch': 'pulikkal',
    'X-Requested-With': 'pulikkal',
  };
  const edit = await globalThis.fetch('/api/students/2', {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      total_classes: 30,
      ground_total: 5,
      classes_change_reason: 'Ground classes for the H track',
    }),
  });
  expect(edit.status).toBe(200);
  const mark = await globalThis.fetch('/api/students/2/classes', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'complete', class_type: 'ground', class_date: todayIST() }),
  });
  expect(mark.status).toBe(200);
}

/** Chooses Road or Ground at the top of an open dialog. */
function chooseKind(dialog: ReturnType<typeof within>, kind: 'Road' | 'Ground') {
  fireEvent.click(dialog.getByRole('radio', { name: kind }));
}

/** The profile shows the line twice, under the action card's count and under the Classes tab's ring. */
async function expectSplitLineTwice(text: string) {
  await waitFor(() => expect(screen.getAllByText(text)).toHaveLength(2));
}

describe('road and ground classes on the profile (T-CLS-22)', () => {
  it('shows the split line under both counts and sends the kind of "+1 ground", −1 and Correction', async () => {
    await giveRahulGroundClasses();
    renderAt('/b/pulikkal/students/2?tab=classes', 'staff.a@test');

    await expectSplitLineTwice('Road 12 of 25 · Ground 1 of 5');
    expect(screen.getAllByRole('button', { name: '+1 ground' })).toHaveLength(2);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const card = within(screen.getByTestId('card-classes'));
    fireEvent.click(card.getByRole('button', { name: '+1 ground' }));
    expect(
      await screen.findByText('Ground class 2 of 5 saved for Rahul Menon.'),
    ).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/2/classes')).toEqual([
      { action: 'complete', class_type: 'ground', class_date: todayIST() },
    ]);
    await expectSplitLineTwice('Road 12 of 25 · Ground 2 of 5');

    // −1 of the Classes tab: Road / Ground, and the counts of the chosen kind.
    fireEvent.click(screen.getByRole('button', { name: '−1' }));
    let dialog = within(await screen.findByRole('dialog', { name: 'Reduce one class' }));
    expect(dialog.getByRole('radio', { name: 'Road' })).toBeChecked();
    chooseKind(dialog, 'Ground');
    expect(dialog.getByText(/^Reduce one ground class for/)).toHaveTextContent(
      'Reduce one ground class for Rahul Menon. Now 2 of 5, after 1 of 5.',
    );
    fireEvent.change(dialog.getByLabelText(/Reason/), { target: { value: 'Marked twice' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Reduce' }));
    expect(await screen.findByText('Reduced to 1 of 5 ground classes.')).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/2/classes')[1]).toMatchObject({
      action: 'reduce',
      class_type: 'ground',
      note: 'Marked twice',
    });
    await expectSplitLineTwice('Road 12 of 25 · Ground 1 of 5');

    // Correction: the same choice, "Now {n}, after {m}" of that kind.
    fireEvent.click(await screen.findByRole('button', { name: 'Correction' }));
    dialog = within(await screen.findByRole('dialog', { name: 'Correction' }));
    chooseKind(dialog, 'Ground');
    fireEvent.change(dialog.getByLabelText(/Change by/), { target: { value: '1' } });
    expect(dialog.getByText(/^Now/)).toHaveTextContent('Now 1, after 2');
    fireEvent.change(dialog.getByLabelText(/Reason/), { target: { value: 'Missed one on paper' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Ground classes corrected to 2 of 5.')).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/2/classes')[2]).toMatchObject({
      action: 'correct',
      class_type: 'ground',
      delta: 1,
    });

    // The history names the kind of each entry.
    expect((await screen.findAllByText(/^Ground · /)).length).toBeGreaterThan(0);
  }, 60_000);

  it('adds extra ground classes and changes the classes with two fields', async () => {
    await giveRahulGroundClasses();
    renderAt('/b/pulikkal/students/2?tab=classes', 'staff.a@test');
    await expectSplitLineTwice('Road 12 of 25 · Ground 1 of 5');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    fireEvent.click(screen.getAllByRole('button', { name: 'Add extra classes' })[0]!);
    let dialog = within(await screen.findByRole('dialog', { name: 'Add extra classes' }));
    expect(dialog.getByRole('radio', { name: 'Road' })).toBeChecked();
    await waitFor(() => expect(dialog.getByLabelText('Fee per class')).toHaveValue('500'));
    chooseKind(dialog, 'Ground');
    fireEvent.click(dialog.getByRole('button', { name: 'Add classes' }));
    await waitFor(() =>
      expect(bodies(fetchSpy, 'POST', '/api/students/2/extra-classes')).toHaveLength(1),
    );
    expect(bodies(fetchSpy, 'POST', '/api/students/2/extra-classes')[0]).toEqual({
      count: 1,
      class_type: 'ground',
      fee_per_class_paise: 50000,
    });
    await expectSplitLineTwice('Road 12 of 25 · Ground 1 of 6');

    // The page is hidden from roles until the closing dialog has gone.
    fireEvent.click(await screen.findByRole('button', { name: 'Change classes' }));
    dialog = within(await screen.findByRole('dialog', { name: 'Change classes' }));
    expect(dialog.getByLabelText(/Road classes/)).toHaveValue(25);
    expect(dialog.getByLabelText(/Ground classes/)).toHaveValue(6);
    fireEvent.change(dialog.getByLabelText(/Ground classes/), { target: { value: '7' } });
    fireEvent.change(dialog.getByLabelText(/Reason/), {
      target: { value: 'One more H track day' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Classes are now 25 road and 7 ground.')).toBeInTheDocument();
    expect(bodies(fetchSpy, 'PATCH', '/api/students/2')).toEqual([
      { total_classes: 32, ground_total: 7, classes_change_reason: 'One more H track day' },
    ]);
  }, 60_000);

  it('leaves the ground part and "+1 ground" out for a student with no ground classes', async () => {
    renderAt('/b/pulikkal/students/2?tab=classes', 'staff.a@test');
    await expectSplitLineTwice('Road 12 of 25');
    expect(screen.getAllByRole('button', { name: '+1 road' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: '+1 ground' })).not.toBeInTheDocument();

    // −1 does not offer Ground; Add extra classes does.
    fireEvent.click(screen.getByRole('button', { name: '−1' }));
    let dialog = within(await screen.findByRole('dialog', { name: 'Reduce one class' }));
    expect(dialog.getByRole('radio', { name: 'Ground' })).toBeDisabled();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Reduce one class' })).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Add extra classes' })[0]!);
    dialog = within(await screen.findByRole('dialog', { name: 'Add extra classes' }));
    expect(dialog.getByRole('radio', { name: 'Ground' })).toBeEnabled();
  }, 60_000);
});

describe('road and ground classes for an instructor (T-CLS-22)', () => {
  it('shows the split line on the card and in the drawer, and "+1 ground" only where there are ground classes', async () => {
    await giveRahulGroundClasses();
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');

    const rahul = within(await screen.findByTestId('my-student-2'));
    expect(rahul.getByText('Road 12 of 25 · Ground 1 of 5')).toBeInTheDocument();
    const aarav = within(screen.getByTestId('my-student-1'));
    expect(aarav.getByText('Road 0 of 25')).toBeInTheDocument();
    expect(aarav.queryByRole('button', { name: /\+1 ground/ })).not.toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(rahul.getByRole('button', { name: '+1 ground for Rahul Menon' }));
    expect(
      await screen.findByText('Ground class 2 of 5 saved for Rahul Menon.'),
    ).toBeInTheDocument();
    expect(bodies(fetchSpy, 'POST', '/api/students/2/classes')[0]).toMatchObject({
      action: 'complete',
      class_type: 'ground',
    });

    fireEvent.click(rahul.getByRole('button', { name: /Rahul Menon — open class history/ }));
    const drawer = within(await screen.findByRole('dialog'));
    const classes = within(await drawer.findByTestId('card-classes'));
    expect(await classes.findByText('Road 12 of 25 · Ground 2 of 5')).toBeInTheDocument();
    expect(classes.getByRole('button', { name: '+1 road' })).toBeEnabled();
    expect(classes.getByRole('button', { name: '+1 ground' })).toBeEnabled();

    fireEvent.click(classes.getByRole('button', { name: '−1 class' }));
    const reduce = within(await screen.findByRole('dialog', { name: 'Reduce one class' }));
    chooseKind(reduce, 'Ground');
    expect(reduce.getByText(/^Reduce one ground class for/)).toHaveTextContent(
      'Reduce one ground class for Rahul Menon. Now 2 of 5, after 1 of 5.',
    );
  }, 60_000);
});

describe('class defaults in Settings (T-CLS-22)', () => {
  it('asks for road classes and ground classes, and checks that together they stay within 100', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByLabelText('Road classes')).toHaveValue(25);
    expect(screen.getByLabelText(/Ground classes/)).toHaveValue(5);
    expect(screen.getByText('H and 8 tracks')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Road classes'), { target: { value: '90' } });
    fireEvent.change(screen.getByLabelText(/Ground classes/), { target: { value: '20' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1]!);
    expect(
      await screen.findByText(
        'Enter a number from 0 to 100. Road and ground classes together may not pass 100.',
      ),
    ).toBeInTheDocument();
  }, 30_000);
});
