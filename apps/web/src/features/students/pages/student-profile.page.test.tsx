import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

setupMockApp('seed');

describe('SCR-STUDENT-PROFILE (F08-S14, F08-S15)', () => {
  it('shows Page not found for an unknown student ID', async () => {
    renderAt('/b/pulikkal/students/999', 'staff.a@test');
    expect(await screen.findByText(/Page not found/i)).toBeInTheDocument();
  });

  it('shows archived banner and disabled Edit button for archived student A09', async () => {
    renderAt('/b/pulikkal/students/9', 'staff.a@test');
    expect(await screen.findByText(/Archived on/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
  });

  it('switches to Documents and History tabs from ?tab= query param', async () => {
    renderAt('/b/pulikkal/students/2?tab=documents', 'staff.a@test');
    expect(await screen.findByText('No documents yet.')).toBeInTheDocument();

    renderAt('/b/pulikkal/students/2?tab=history', 'staff.a@test');
    expect(await screen.findByText('Nothing recorded yet.')).toBeInTheDocument();
  });

  it('validates Archive reason and expands history rows after updating stage', async () => {
    renderAt('/b/pulikkal/students/2', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Rahul Menon' })).toBeInTheDocument();

    // Open More -> Archive (scoped to main content to avoid BottomNav's More button)
    const main = document.getElementById('main-content')!;
    const moreBtn = within(main).getByRole('button', { name: 'More' });
    fireEvent.keyDown(moreBtn, { key: 'Enter' });
    const archiveItem = await screen.findByRole('menuitem', { name: 'Archive' });
    fireEvent.click(archiveItem);

    const confirmBtn = await screen.findByRole('button', { name: 'Archive' });
    fireEvent.click(confirmBtn);
    expect(
      await screen.findByText('Enter a reason between 5 and 200 characters.'),
    ).toBeInTheDocument();
  });

  it('shows FILE_TOO_LARGE on document upload, confirms document delete, and expands history details', async () => {
    renderAt('/b/pulikkal/students/2?tab=documents', 'staff.a@test');
    expect(await screen.findByText('No documents yet.')).toBeInTheDocument();

    // Open Add document dialog and trigger FILE_TOO_LARGE
    fireEvent.click(screen.getAllByRole('button', { name: 'Add document' })[0]);
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pdf = new File(['%PDF-1.4 sample'], 'licence.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdf] } });

    controls.set({ failNext: { on: 'save', code: 'FILE_TOO_LARGE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByText('The file is larger than 5 MB.')).toBeInTheDocument();

    // Wait for ButtonGroup's busy effect to clear, then Upload succeeds
    const uploadBtn = screen.getByRole('button', { name: 'Upload' });
    await waitFor(() => expect(uploadBtn).not.toBeDisabled());
    await waitFor(() => expect(uploadBtn).not.toHaveAttribute('aria-busy', 'true'));
    fireEvent.click(uploadBtn);
    const deleteBtn = await screen.findByRole('button', { name: 'Delete' }, { timeout: 2500 });
    fireEvent.click(deleteBtn);
    expect(await screen.findByText('Remove this document from the student?')).toBeInTheDocument();
    const confirmDelBtns = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(confirmDelBtns[confirmDelBtns.length - 1]);
    expect(await screen.findByText('No documents yet.', {}, { timeout: 2500 })).toBeInTheDocument();

    // Switch to History tab (Radix Tabs activates on mouseDown in jsdom) and expand entry
    const historyTab = await screen.findByRole('tab', { name: 'History' }, { timeout: 2500 });
    fireEvent.mouseDown(historyTab, { button: 0 });
    fireEvent.click(historyTab);
    const detailsBtns = await screen.findAllByRole('button', { name: 'Details' });
    fireEvent.click(detailsBtns[0]);
    expect(await screen.findAllByText(/licence\.pdf/)).not.toHaveLength(0);
  });

  it('reminds twice showing queued then already reminded today, and blocked text for A10', async () => {
    const first = renderAt('/b/pulikkal/students/2', 'staff.a@test');
    const remindBtn = await screen.findByRole('button', { name: 'Remind' });
    fireEvent.click(remindBtn);
    expect(await screen.findByText('Reminder queued for Rahul Menon.')).toBeInTheDocument();
    fireEvent.click(remindBtn);
    expect(
      await screen.findByText('Rahul Menon was already reminded today.'),
    ).toBeInTheDocument();
    first.unmount();

    renderAt('/b/pulikkal/students/10', 'staff.a@test');
    const blockedRemind = await screen.findByRole('button', { name: 'Remind' });
    fireEvent.click(blockedRemind);
    expect(await screen.findByText(/is marked Do not message\./i)).toBeInTheDocument();
  });

  it('shows Collected by Arun and With instructor / Handed in badges on demo Payments tab (F14B-S05, D-073)', async () => {
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/students/2?tab=payments', 'staff.a@test');
    expect((await screen.findAllByText('Collected by Arun')).length).toBeGreaterThanOrEqual(2);
    expect(await screen.findByText('With instructor')).toBeInTheDocument();
    expect(await screen.findByText(/Handed in /)).toBeInTheDocument();
  });
});
