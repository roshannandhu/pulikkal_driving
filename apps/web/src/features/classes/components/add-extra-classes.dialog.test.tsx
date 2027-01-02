import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('AddExtraClassesDialog (F14B-S05, D-073)', () => {
  setupMockApp('seed');

  it('starts at the licence class extra fee, updates summary on fee edit, and sends fee_per_class_paise', async () => {
    renderAt('/b/pulikkal/students/4?tab=classes', 'staff.a@test');

    fireEvent.click((await screen.findAllByRole('button', { name: 'Add extra classes' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Add extra classes' });
    expect(dialog).toBeInTheDocument();

    // LMV default extra_class_fee_paise is ₹500
    const feeInput = screen.getByLabelText('Fee per class') as HTMLInputElement;
    await waitFor(() => expect(feeInput).toHaveValue('500'));

    // Change count to 2 and fee per class to 600
    fireEvent.change(screen.getByLabelText('Number of classes'), { target: { value: '2' } });
    fireEvent.change(feeInput, { target: { value: '600' } });
    fireEvent.blur(feeInput);

    expect(
      await screen.findByText(/Adds ₹1,200 to the fee\. New total 27 classes\. New balance/i),
    ).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Add classes' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Add extra classes' })).not.toBeInTheDocument(),
    );

    const extraCalls = fetchSpy.mock.calls.filter(
      ([u, init]) =>
        String(u).includes('/api/students/4/extra-classes') &&
        init?.method?.toUpperCase() === 'POST',
    );
    expect(extraCalls).toHaveLength(1);
    const body = JSON.parse(String(extraCalls[0][1]?.body)) as Record<string, unknown>;
    expect(body).toEqual({ count: 2, class_type: 'road', fee_per_class_paise: 60000 });
    expect(await screen.findByText(/2 extra classes added\. The fee is now ₹/i)).toBeInTheDocument();
    fetchSpy.mockRestore();
  });

  it('shows the fee added from the answer when the answer has no total (D-087 fallback)', async () => {
    // The mock answers staff with total_fee_paise, and an instructor is refused on this request. So the
    // test takes the real answer and removes the total before the screen reads it.
    const original = api.epCls03.bind(api);
    const seam = vi.spyOn(api, 'epCls03').mockImplementation(async (id, body, options) => {
      const answer = await original(id, body, options);
      delete answer.total_fee_paise;
      return answer;
    });
    try {
      renderAt('/b/pulikkal/students/4?tab=classes', 'staff.a@test');

      fireEvent.click((await screen.findAllByRole('button', { name: 'Add extra classes' }))[0]!);
      await screen.findByRole('dialog', { name: 'Add extra classes' });
      const feeInput = screen.getByLabelText('Fee per class') as HTMLInputElement;
      await waitFor(() => expect(feeInput).toHaveValue('500'));

      fireEvent.change(screen.getByLabelText('Number of classes'), { target: { value: '2' } });
      fireEvent.click(screen.getByRole('button', { name: 'Add classes' }));

      // Two classes at ₹500 each: the fee added comes from the answer's added_fee_paise.
      expect(await screen.findByText(/2 extra classes added\. Fee \+₹1,000\./)).toBeInTheDocument();
      expect(screen.queryByText(/The fee is now/)).not.toBeInTheDocument();
    } finally {
      seam.mockRestore();
    }
  });
});
