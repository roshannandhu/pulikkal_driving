import { controls, installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { toast } from '../../../components/ui/Toast';
import { setupMockApp } from '../../../test-utils';
import { TestDateDialog } from './test-date.dialog';

describe('TestDateDialog (F11-S07)', () => {
  setupMockApp('seed');

  it('opens confirm dialog on TEST_BEFORE_30_DAYS and saves when confirmed', async () => {
    window.history.pushState({}, '', '/b/pulikkal/students');
    installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
    const qc = createAppQueryClient();
    const onOpenChange = vi.fn();

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/students']}>
          <MotionProvider>
            <TestDateDialog slug="pulikkal" studentIds={[1, 2]} open onOpenChange={onOpenChange} />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    controls.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['TEST_BEFORE_30_DAYS'] },
    });
    fireEvent.change(screen.getByLabelText('Test date'), { target: { value: '2026-12-25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/less than 30 days/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('sends test_date: null when Clear the test date is ticked', async () => {
    window.history.pushState({}, '', '/b/pulikkal/students');
    installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
    const qc = createAppQueryClient();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/b/pulikkal/students']}>
          <MotionProvider>
            <TestDateDialog slug="pulikkal" studentIds={[1]} open onOpenChange={vi.fn()} />
          </MotionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByLabelText('Clear the test date'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(([u]) => String(u).includes('/test-date'));
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body)).test_date).toBeNull();
    });
    fetchSpy.mockRestore();
  });

  it('skips a student with no application number and says so (F22, D-105)', async () => {
    const success = vi.spyOn(toast, 'success');
    const onOpenChange = renderDialog([2, 11]);
    fireEvent.change(screen.getByLabelText('Test date'), { target: { value: '2027-02-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(success).toHaveBeenCalledWith(
      "Test date set for 1 students. 1 skipped: 1 with no application number. Add the number with Edit on the student's profile.",
    );
  });
});

function renderDialog(studentIds: number[], kind?: 'learners') {
  window.history.pushState({}, '', '/b/pulikkal/students');
  installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={createAppQueryClient()}>
      <MemoryRouter initialEntries={['/b/pulikkal/students']}>
        <MotionProvider>
          <TestDateDialog
            slug="pulikkal"
            kind={kind}
            studentIds={studentIds}
            open
            onOpenChange={onOpenChange}
          />
        </MotionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return onOpenChange;
}

// F22 (D-105, D-106): the same dialog sets the learner's test date (EP-STU-21). A01 has an application
// number; A11 (id 11) has none and is skipped with `no_app_no`.
describe("TestDateDialog for the learner's test (F22, D-106)", () => {
  setupMockApp('seed');

  it('asks for a date or the clear box, in the words of the learner-s test', async () => {
    renderDialog([1, 11], 'learners');
    expect(screen.getByRole('dialog', { name: "Set learner's test date" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText("Choose a learner's test date, or tick Clear the learner's test date."),
    ).toBeInTheDocument();
  });

  it('sends learners_test_date to EP-STU-21 and names the students skipped with no application number', async () => {
    const success = vi.spyOn(toast, 'success');
    const onOpenChange = renderDialog([1, 11], 'learners');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    fireEvent.change(screen.getByLabelText("Learner's test date"), {
      target: { value: '2026-12-27' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    const call = fetchSpy.mock.calls.find(([u]) => String(u).endsWith('/learners-test-date'));
    expect(JSON.parse(String(call![1]?.body))).toEqual({
      student_ids: [1, 11],
      learners_test_date: '2026-12-27',
    });
    expect(success).toHaveBeenCalledWith(
      "Learner's test date set for 1 students. 1 skipped: 1 with no application number. Add the number with Edit on the student's profile.",
    );
  });

  it('for one student with no application number saves nothing and says to use Edit', async () => {
    const error = vi.spyOn(toast, 'error');
    const success = vi.spyOn(toast, 'success');
    const onOpenChange = renderDialog([11], 'learners');

    fireEvent.change(screen.getByLabelText("Learner's test date"), {
      target: { value: '2026-12-27' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith('Add the application number first. Use Edit.'),
    );
    expect(success).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('clearing the date skips nobody and says the date was cleared', async () => {
    const success = vi.spyOn(toast, 'success');
    const onOpenChange = renderDialog([11], 'learners');

    fireEvent.click(screen.getByLabelText("Clear the learner's test date"));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(success).toHaveBeenCalledWith("Learner's test date cleared.");
  });
});
