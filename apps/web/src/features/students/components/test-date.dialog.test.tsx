import { controls, installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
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
});
