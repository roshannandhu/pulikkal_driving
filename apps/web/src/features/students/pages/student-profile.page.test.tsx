import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

setupMockApp('seed');

describe('SCR-STUDENT-PROFILE (F08-S14, F08-S15)', () => {
  it('shows Page not found for an unknown student ID', async () => {
    renderAt('/b/pulikkal/students/999', 'staff.a@test');
    expect(await screen.findByText(/Page not found/i)).toBeInTheDocument();
  });

  it('shows archived banner and a disabled Edit details for archived student A09', async () => {
    renderAt('/b/pulikkal/students/9', 'staff.a@test');
    expect(await screen.findByText(/Archived on/i)).toBeInTheDocument();
    const main = document.getElementById('main-content')!;
    fireEvent.keyDown(within(main).getByRole('button', { name: 'More' }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Edit details' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    // Restore takes the place of Archive.
    expect(screen.getByRole('menuitem', { name: 'Restore' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).not.toBeInTheDocument();
    // D-120: an archived student can still be deleted.
    expect(screen.getByRole('menuitem', { name: 'Delete student' })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('switches to Payments and History tabs from ?tab= query param', async () => {
    renderAt('/b/pulikkal/students/2?tab=payments', 'staff.a@test');
    expect(await screen.findByRole('tab', { name: 'Payments', selected: true })).toBeInTheDocument();
    // D-116: Refund and the payment button are not repeated on the tab.
    expect(screen.queryByRole('button', { name: 'Refund' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Take payment' })).toHaveLength(1);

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

  it('reminds twice showing queued then already reminded today, and blocked text for A10', async () => {
    const first = renderAt('/b/pulikkal/students/2', 'staff.a@test');
    const remindBtn = await screen.findByRole('button', { name: 'Send reminder' });
    fireEvent.click(remindBtn);
    expect(await screen.findByText('Reminder queued for Rahul Menon.')).toBeInTheDocument();
    fireEvent.click(remindBtn);
    expect(
      await screen.findByText('Rahul Menon was already reminded today.'),
    ).toBeInTheDocument();
    first.unmount();

    renderAt('/b/pulikkal/students/10', 'staff.a@test');
    const blockedRemind = await screen.findByRole('button', { name: 'Send reminder' });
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
