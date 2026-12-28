import { ApiError } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { queryKeys } from '../../../lib/query-keys';
import { renderAt, setupMockApp } from '../../../test-utils';

// D-120 on SCR-STUDENT-PROFILE: More > Delete student (EP-STU-22). Seed: A02 Rahul Menon
// (PLK-00002, ₹5,000 paid, 12 classes), A15 Faisal Ahmed (Licence Only, a past student).

setupMockApp('seed');

async function openDelete(id: number, name: string) {
  const view = renderAt(`/b/pulikkal/students/${id}`, 'staff.a@test');
  expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
  const main = within(document.getElementById('main-content')!);
  fireEvent.keyDown(main.getByRole('button', { name: 'More' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete student' }));
  const dialog = within(await screen.findByRole('dialog', { name: `Delete ${name}?` }));
  return { router: view.router, queryClient: view.queryClient, dialog };
}

describe('Delete student on the staff profile (D-120)', () => {
  it('keeps the button off until the reason and the code are right, then deletes and opens the list', async () => {
    const { router, queryClient, dialog } = await openDelete(2, 'Rahul Menon');
    expect(
      dialog.getByText(
        'This deletes Rahul Menon (PLK-00002) for good: ₹5,000 paid, 12 classes, messages and group place. It cannot be undone, and totals and reports for past months will change.',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    const button = dialog.getByRole('button', { name: 'Delete student' });
    const reason = dialog.getByLabelText(/^Reason/);
    const code = dialog.getByLabelText(/^Type PLK-00002 to confirm/);
    expect(button).toBeDisabled();

    // The right code, a reason that is too short.
    fireEvent.change(reason, { target: { value: 'abc' } });
    fireEvent.change(code, { target: { value: 'PLK-00002' } });
    expect(button).toBeDisabled();
    // A good reason, the code of another student.
    fireEvent.change(reason, { target: { value: ' Entered twice by mistake ' } });
    fireEvent.change(code, { target: { value: 'PLK-00003' } });
    expect(button).toBeDisabled();
    // Letter case and the spaces around the code do not count.
    fireEvent.change(code, { target: { value: ' plk-00002' } });
    expect(button).toBeEnabled();

    const deleteSpy = vi.spyOn(api, 'epStu22');
    const profileSpy = vi.spyOn(api, 'epStu03');
    fireEvent.click(button);
    expect(await screen.findByText('Deleted Rahul Menon.')).toBeInTheDocument();
    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(deleteSpy).toHaveBeenCalledWith(2, {
      reason: 'Entered twice by mistake',
      code: 'plk-00002',
    });

    // The students list takes the place of the profile, without the student.
    expect(await screen.findByRole('heading', { level: 1, name: 'Students' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/b/pulikkal/students');
    expect((await screen.findAllByText('Aarav Nair')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Rahul Menon')).not.toBeInTheDocument();
    // Nothing asks for the deleted student again (it would answer NOT_FOUND), and what was
    // cached of them is dropped once the profile is off the screen.
    expect(profileSpy).not.toHaveBeenCalled();
    expect(screen.queryByText('This record no longer exists.')).not.toBeInTheDocument();
    const own = queryKeys.branch('pulikkal');
    await waitFor(() => {
      expect(queryClient.getQueryCache().find({ queryKey: own.studentDetail(2) })).toBeUndefined();
      expect(
        queryClient.getQueryCache().findAll({ queryKey: own.paymentsList({ student_id: '2' }) }),
      ).toEqual([]);
    });
  }, 30_000);

  it('shows a refused code under its field; a past Licence Only student goes to Past students', async () => {
    const { router, dialog } = await openDelete(15, 'Faisal Ahmed');
    // Licence Only: the sentence has no classes.
    expect(
      dialog.getByText(
        'This deletes Faisal Ahmed (PLK-00015) for good: ₹3,500 paid, messages and group place. It cannot be undone, and totals and reports for past months will change.',
      ),
    ).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(/^Reason/), { target: { value: 'Left the school' } });
    fireEvent.change(dialog.getByLabelText(/^Type PLK-00015 to confirm/), {
      target: { value: 'PLK-00015' },
    });

    vi.spyOn(api, 'epStu22').mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'VALIDATION',
        message: 'Check the form.',
        fields: { code: 'Invalid' },
      }),
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Delete student' }));
    expect(await dialog.findByText('The code does not match.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/b/pulikkal/students/15');

    fireEvent.click(dialog.getByRole('button', { name: 'Delete student' }));
    expect(await screen.findByText('Deleted Faisal Ahmed.')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal/past-students'));
  }, 30_000);
});
