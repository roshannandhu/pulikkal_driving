import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('CategoryDrawer (F12-S08)', () => {
  setupMockApp('demo');

  it('locks system categories, saves rename on blur, and displays EXISTS verbatim', async () => {
    renderAt('/b/pulikkal/money?tab=expenses', 'staff.a@test');

    fireEvent.click(await screen.findByRole('button', { name: 'Categories' }));
    expect(await screen.findByText('Add category')).toBeInTheDocument();

    // System categories have no rename input and no active switch
    expect(screen.queryByLabelText('Category name for Salary')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Category name for Petrol')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Active Salary')).not.toBeInTheDocument();

    // Rename on blur
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const rentInput = await screen.findByLabelText('Category name for Rent');
    fireEvent.change(rentInput, { target: { value: 'Office rent' } });
    fireEvent.blur(rentInput);

    await waitFor(() => {
      const patches = fetchSpy.mock.calls.filter(
        ([u, init]) => String(u).includes('/api/expense-categories/4') && init?.method === 'PATCH',
      );
      expect(patches).toHaveLength(1);
    });
    fetchSpy.mockRestore();

    // failNext EXISTS
    controls.set({ failNext: { on: 'save', code: 'EXISTS' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Snacks' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(
      await screen.findByText('A category with this name already exists.'),
    ).toBeInTheDocument();
  });
});
