import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// D-136 on SCR-DASH: "To approve" holds the students instructors added next to the collections of D-133, and
// "Approve" opens SCR-STUDENT-FORM in its approve mode. The demo data has one waiting student of Arun: Nikhil Raj,
// Learning + Licence, LMV, ₹1,000 in cash (docs/17).
describe('To approve on the dashboard (D-136)', () => {
  setupMockApp('demo');

  async function studentRow() {
    const card = await screen.findByTestId('to-approve-card');
    return { card, row: await within(card).findByTestId('to-approve-student-1') };
  }

  it('lists the waiting student with the collections, above the stat cards', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const { card, row } = await studentRow();
    // The two demo collections and the student, one count.
    await waitFor(() =>
      expect(within(card).getByRole('heading', { name: /To approve/ })).toHaveTextContent('3'),
    );
    expect(row).toHaveTextContent('Nikhil Raj');
    expect(row).toHaveTextContent('Learning + Licence · LMV');
    expect(row).toHaveTextContent(/Added by Arun · \d{2} \w{3} \d{4}/);
    expect(row).toHaveTextContent('₹1,000 cash taken');
    expect(within(row).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    const stat = await screen.findByText('Fee income');
    expect(card.compareDocumentPosition(stat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 30_000);

  it('approves in the approve mode with a discount, sends no payment, and says where the money waits', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const { card, row } = await studentRow();
    fireEvent.click(within(row).getByRole('button', { name: 'Approve' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Approve Nikhil Raj' }));
    expect(dialog.getByText(/^Added by Arun on /)).toBeInTheDocument();
    expect(await dialog.findByLabelText(/^Name/i)).toHaveValue('Nikhil Raj');
    expect(dialog.getByLabelText(/^Address/)).toHaveValue('Kizhisseri, Malappuram');
    expect(dialog.getByLabelText(/^Notes/)).toHaveValue('Wants evening classes.');
    expect(dialog.getByTestId('taken-line')).toHaveTextContent(
      'Arun took ₹1,000 in cash. After you approve, it waits in To approve like any collection.',
    );
    expect(dialog.queryByText('First payment (optional)')).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Reject' })).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText('Discount'), { target: { value: '500' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Approve student' }));
    expect(await dialog.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(/Reason for the discount/), {
      target: { value: 'Family discount' },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Approve student' }));
    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([u, init]) =>
          String(u).endsWith('/api/pending-students/1/approve') && init?.method === 'POST',
      );
      expect(post).toBeTruthy();
      const body = JSON.parse(String(post![1]?.body)) as Record<string, unknown>;
      expect(body).toMatchObject({
        category: 'learning_licence',
        name: 'Nikhil Raj',
        licence_class: 'LMV',
        discount_paise: 50000,
        discount_reason: 'Family discount',
      });
      expect(body).not.toHaveProperty('initial_payment');
      expect(body).not.toHaveProperty('payment');
      expect(new Headers(post![1]?.headers).get('Idempotency-Key')).toBeTruthy();
    });
    expect(
      await screen.findByText(
        /^Student PLK-\d{5} saved\..*₹1,000 from Arun now waits in To approve\.$/,
      ),
    ).toBeInTheDocument();
    // The student row leaves; the collection the approval made is a row of the same card.
    await waitFor(() =>
      expect(within(card).queryByTestId('to-approve-student-1')).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        within(card)
          .getAllByTestId(/^to-approve-\d+$/)
          .some((r) => r.textContent?.includes('Nikhil Raj')),
      ).toBe(true),
    );
  }, 30_000);

  it('rejects with a reason of at least 5 characters', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const { card, row } = await studentRow();
    fireEvent.click(within(row).getByRole('button', { name: 'Reject' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Reject Nikhil Raj?' }));
    expect(
      dialog.getByText(
        'Nothing is saved and Nikhil Raj is not told. Arun will be told it was rejected.',
      ),
    ).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(/Reason/), { target: { value: 'abcd' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Reject' }));
    expect(await dialog.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.change(dialog.getByLabelText(/Reason/), { target: { value: 'Duplicate entry' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('Rejected.')).toBeInTheDocument();
    const post = fetchSpy.mock.calls.find(([u]) =>
      String(u).endsWith('/api/pending-students/1/reject'),
    );
    expect(JSON.parse(String(post![1]?.body))).toEqual({ reason: 'Duplicate entry' });
    await waitFor(() =>
      expect(within(card).queryByTestId('to-approve-student-1')).not.toBeInTheDocument(),
    );
  }, 30_000);

  it('a decision someone else already made closes the form with "Someone has already decided this one."', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const { row } = await studentRow();
    fireEvent.click(within(row).getByRole('button', { name: 'Approve' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Approve Nikhil Raj' }));
    await dialog.findByLabelText(/^Name/i);
    // Another member of staff rejects it meanwhile.
    const res = await globalThis.fetch('/api/pending-students/1/reject', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'pulikkal',
        'Idempotency-Key': 'other-desk-reject',
      },
      body: JSON.stringify({ reason: 'Decided at the other desk' }),
    });
    expect(res.status).toBe(200);
    fireEvent.click(dialog.getByRole('button', { name: 'Approve student' }));
    expect(await screen.findByText('Someone has already decided this one.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Approve Nikhil Raj' })).not.toBeInTheDocument(),
    );
  }, 30_000);
});
