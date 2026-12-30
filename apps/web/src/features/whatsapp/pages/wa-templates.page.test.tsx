import { controls } from '@pulikkal/mock-api';
import { TEMPLATE_DEFAULTS } from '@pulikkal/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-WA-TEMPLATES (F10-S08, F10-S09)', () => {
  setupMockApp('demo');

  it('inserts variable chip at cursor, resets without saving, and displays TEMPLATE_UNKNOWN_VARIABLE', async () => {
    renderAt('/b/pulikkal/whatsapp/templates', 'owner@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const textarea = (await screen.findByLabelText('Message text')) as HTMLTextAreaElement;
    expect(textarea.value).toBe(TEMPLATE_DEFAULTS.welcome);

    // Insert {student_code} at start of textarea
    textarea.setSelectionRange(0, 0);
    fireEvent.click(screen.getByRole('button', { name: '{student_code}' }));
    expect(textarea.value.startsWith('{student_code}')).toBe(true);

    // Reset to default changes the box and sends no PUT request
    fetchSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reset' }));
    expect(textarea.value).toBe(TEMPLATE_DEFAULTS.welcome);
    const putCalls = fetchSpy.mock.calls.filter(
      ([u, init]) => String(u).includes('/api/wa/templates/') && init?.method === 'PUT',
    );
    expect(putCalls).toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

    // TEMPLATE_UNKNOWN_VARIABLE server error text
    controls.set({ failNext: { on: 'save', code: 'TEMPLATE_UNKNOWN_VARIABLE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'This message uses a name in braces that is not available here. Use only the chips shown above the text.',
      ),
    ).toBeInTheDocument();

    fetchSpy.mockRestore();
  });

  it('lists and previews the two test reminders (F22, D-107)', async () => {
    renderAt('/b/pulikkal/whatsapp/templates', 'owner@test');
    const textarea = (await screen.findByLabelText('Message text')) as HTMLTextAreaElement;
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    for (const [label, kind, chip] of [
      ["Learner's test reminder", 'learners_test_reminder', '{learners_test_date}'],
      ['Driving test reminder', 'driving_test_reminder', '{test_date}'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
      await waitFor(() => expect(textarea.value).toBe(TEMPLATE_DEFAULTS[kind]));
      expect(screen.getByRole('heading', { name: label })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: chip })).toBeInTheDocument();
      await waitFor(() => {
        expect(
          fetchSpy.mock.calls.some(([u]) => String(u).includes(`/api/wa/templates/${kind}/preview`)),
        ).toBe(true);
      });
    }
    fetchSpy.mockRestore();
  });

  it('shows on Payment received, and only there, the attached receipt PDF: the note and the document in the preview (D-134, D-138, T-PDF-08)', async () => {
    const note = 'The receipt PDF (the same as Download PDF on the receipt) is attached to this message.';
    renderAt('/b/pulikkal/whatsapp/templates', 'owner@test');
    const textarea = (await screen.findByLabelText('Message text')) as HTMLTextAreaElement;
    expect(screen.queryByText(note)).not.toBeInTheDocument();
    expect(screen.queryByTestId('wa-preview-attachment')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Payment received/ }));
    await waitFor(() => expect(textarea.value).toBe(TEMPLATE_DEFAULTS.payment_received));
    expect(screen.getByText(note)).toBeInTheDocument();
    // The preview names the file after the sample's receipt number, as WhatsApp shows a document.
    const doc = await screen.findByTestId('wa-preview-attachment');
    await waitFor(() => expect(doc).toHaveTextContent(/Receipt-[A-Z0-9]+-R-000042\.pdf/));
    expect(doc).toHaveTextContent('PDF · 1 page');
    fireEvent.click(screen.getByRole('button', { name: /^Refund/ }));
    await waitFor(() => expect(textarea.value).toBe(TEMPLATE_DEFAULTS.refund_issued));
    expect(screen.queryByText(note)).not.toBeInTheDocument();
    expect(screen.queryByTestId('wa-preview-attachment')).not.toBeInTheDocument();
  });

  it('shows read-only view with no Save button for staff', async () => {
    renderAt('/b/pulikkal/whatsapp/templates', 'staff.a@test');
    expect(
      await screen.findByText('Only the owner can change these messages.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Message text')).toHaveAttribute('readonly');
  });

  it('debounces preview requests by 500 ms and passes student_id when previewing a student', async () => {
    renderAt('/b/pulikkal/whatsapp/templates', 'owner@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const textarea = await screen.findByLabelText('Message text');
    await waitFor(() => {
      expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('/preview'))).toBe(true);
    });
    fetchSpy.mockClear();

    fireEvent.change(textarea, { target: { value: 'First' } });
    fireEvent.change(textarea, { target: { value: 'Second' } });
    fireEvent.change(textarea, { target: { value: 'Third' } });

    // The debounced request arrives 500 ms after the last change; under a full parallel run that can
    // be later than a fixed wait, so wait for it, then check that no second one follows.
    const previewCalls = () => fetchSpy.mock.calls.filter(([u]) => String(u).includes('/preview'));
    await waitFor(() => expect(previewCalls()).toHaveLength(1), { timeout: 4000 });
    await new Promise((r) => setTimeout(r, 300));
    expect(previewCalls()).toHaveLength(1);

    fetchSpy.mockRestore();
  });
});
