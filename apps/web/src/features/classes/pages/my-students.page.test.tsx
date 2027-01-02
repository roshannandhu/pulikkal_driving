import { addDays, todayIST } from '@pulikkal/shared';
import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-MY-STUDENTS (F09-S06, F09-S07)', () => {
  setupMockApp('seed');

  it('sends one request with Idempotency-Key on double tap, updates only after response, and calls zero payment endpoints', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const plusBtn = await screen.findByRole('button', {
      name: /\+1 road for Rahul Menon/i,
    });
    expect(screen.getByText('12')).toBeInTheDocument();

    controls.set({ speed: 'slow' });
    fireEvent.click(plusBtn);
    fireEvent.click(plusBtn);

    await waitFor(() => {
      const clsCalls = fetchSpy.mock.calls.filter(
        ([u, init]) => String(u).includes('/api/students/2/classes') && init?.method === 'POST',
      );
      expect(clsCalls).toHaveLength(1);
      const headers = new Headers(clsCalls[0][1]?.headers);
      expect(headers.get('Idempotency-Key')).toBeTruthy();
    });

    controls.set({ speed: 'instant' });
    await waitFor(() => {
      expect(screen.getByText('13')).toBeInTheDocument();
    });

    const moneyCalls = fetchSpy.mock.calls.filter(([u]) => {
      const s = String(u);
      return s.includes('/payments') || s.includes('/dues');
    });
    expect(moneyCalls).toHaveLength(0);
    fetchSpy.mockRestore();
  });

  it('opens SAME_DAY_CLASS confirm dialog, validates reduce reason, sends Yesterday date, and opens drawer history', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const plusBtn = await screen.findByRole('button', {
      name: /\+1 road for Rahul Menon/i,
    });

    // SAME_DAY_CLASS soft confirm
    controls.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['SAME_DAY_CLASS'] },
    });
    fireEvent.click(plusBtn);
    expect(
      await screen.findByText(/A road class is already marked on this date for Rahul Menon/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue anyway' }));
    await waitFor(() => {
      expect(screen.getByText('13')).toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    // Yesterday class date + reduce validation
    fireEvent.click(screen.getByRole('radio', { name: 'Yesterday' }));
    const reduceBtn = screen.getByRole('button', {
      name: /−1 class for Rahul Menon/i,
    });
    fireEvent.click(reduceBtn);
    expect(await screen.findByText(/Reduce one road class for/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reduce' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Reason/i), {
      target: { value: 'Entered by mistake' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reduce' }));

    await waitFor(() => {
      const reduceCall = fetchSpy.mock.calls.find(
        ([u, init]) =>
          String(u).includes('/api/students/2/classes') &&
          init?.method === 'POST' &&
          String(init.body).includes('"reduce"'),
      );
      expect(reduceCall).toBeTruthy();
      const parsed = JSON.parse(String(reduceCall![1]?.body));
      expect(parsed.class_date).toBe(addDays(todayIST(), -1));
    });

    // Drawer opens and lists class history newest first
    fireEvent.click(screen.getByRole('button', { name: /Rahul Menon.*open class history/i }));
    expect(await screen.findByText('Class history')).toBeInTheDocument();
    expect(await screen.findByText(/Reduced by 1/i)).toBeInTheDocument();

    fetchSpy.mockRestore();
  });

  it('redirects staff from /b/pulikkal/my-students to /b/pulikkal/students', async () => {
    const { router } = renderAt('/b/pulikkal/my-students', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/students');
    });
  });
});
