import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('ExtraClassDialog (F14B-S03, D-073)', () => {
  setupMockApp('seed');

  it('shows Add extra classes on completed student A04 and updates live summary for count 2 at ₹500', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');

    const extraBtn = await screen.findByRole('button', {
      name: /Add extra classes for/i,
    });
    fireEvent.click(extraBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();

    const countInput = screen.getByLabelText(/Number of classes/i);
    fireEvent.change(countInput, { target: { value: '2' } });

    expect(
      await screen.findByText(
        '₹500 per class · ₹1,000 will be added to the fee · new total 27 road classes',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add classes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText(/2 extra classes added/i)).toBeInTheDocument();
  });
});
