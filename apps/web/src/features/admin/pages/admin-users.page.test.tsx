import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-ADMIN-USERS (F13-S02)', () => {
  setupMockApp('demo');

  it('hides Branch for Owner, shows Staff record only for Instructor, and sends X-Branch for chosen branch', async () => {
    renderAt('/admin/users', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);

    // Default role is Branch staff: Branch visible, Staff record hidden
    expect(inDialog.getByLabelText(/Branch/i)).toBeInTheDocument();
    expect(inDialog.queryByLabelText(/Staff record/i)).not.toBeInTheDocument();

    // Owner hides Branch and Staff record
    fireEvent.click(inDialog.getByRole('radio', { name: 'Owner' }));
    expect(inDialog.queryByLabelText(/Branch/i)).not.toBeInTheDocument();
    expect(inDialog.queryByLabelText(/Staff record/i)).not.toBeInTheDocument();

    // Instructor shows Branch and Staff record and calls EP-STF-01 with chosen branch in X-Branch
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      fireEvent.click(inDialog.getByRole('radio', { name: 'Instructor' }));
      expect(await inDialog.findByLabelText(/Staff record/i)).toBeInTheDocument();
      const branchSelect = inDialog.getByLabelText(/Branch/i);
      fireEvent.change(branchSelect, { target: { value: '2' } });

      await waitFor(() => {
        const calls = fetchSpy.mock.calls.filter(([u]) =>
          String(u).includes('/api/staff?instructors=1'),
        );
        const branch2Call = calls.find(([, init]) => {
          const headers = new Headers(init?.headers);
          return headers.get('X-Branch') === 'branch2';
        });
        expect(branch2Call).toBeDefined();
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('adds a Vehicle In-charge: fourth role, active staff with no login, the hint and the line (D-109)', async () => {
    renderAt('/admin/users', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();
    // The seeded in-charge is listed with the role badge.
    expect(await screen.findByText('vehicle.a@test')).toBeInTheDocument();
    expect(
      within(screen.getByLabelText(/Role/i)).getByRole('option', { name: 'Vehicle In-charge' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    const inDialog = within(await screen.findByRole('dialog'));
    expect(inDialog.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Owner',
      'Branch staff',
      'Instructor',
      'Vehicle In-charge',
    ]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(inDialog.getByRole('radio', { name: 'Vehicle In-charge' }));
    const staffSelect = await inDialog.findByLabelText(/Staff record/i);
    expect(
      inDialog.getByText('The person must first be added under Staff and salary in that branch.'),
    ).toBeInTheDocument();
    expect(inDialog.getByText('A Vehicle In-charge sees only the vehicle log.')).toBeInTheDocument();

    // EP-STF-01 with active=1 and the chosen branch; only staff with no login are offered.
    await waitFor(() =>
      expect(within(staffSelect).getByRole('option', { name: 'Suresh' })).toBeInTheDocument(),
    );
    const call = fetchSpy.mock.calls.find(([u]) => String(u).includes('/api/staff?active=1'));
    expect(new Headers(call?.[1]?.headers).get('X-Branch')).toBe('pulikkal');
    for (const withLogin of ['Arun', 'Priya', 'Ravi']) {
      expect(within(staffSelect).queryByRole('option', { name: withLogin })).not.toBeInTheDocument();
    }

    fireEvent.change(inDialog.getByLabelText(/Gmail address/i), { target: { value: 'suresh@test' } });
    fireEvent.change(inDialog.getByLabelText(/^Name/i), { target: { value: 'Suresh' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    expect(await inDialog.findByText("Choose the person's staff record.")).toBeInTheDocument();

    fireEvent.change(staffSelect, {
      target: { value: (within(staffSelect).getByRole('option', { name: 'Suresh' }) as HTMLOptionElement).value },
    });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Suresh can now sign in with suresh@test.')).toBeInTheDocument();

    const post = fetchSpy.mock.calls.find(
      ([u, init]) => String(u).includes('/api/admin/users') && init?.method === 'POST',
    );
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      email: 'suresh@test',
      role: 'vehicle_incharge',
    });
    expect(JSON.parse(String(post?.[1]?.body)).staff_id).toEqual(expect.any(Number));
    fetchSpy.mockRestore();

    const row = (await screen.findByText('suresh@test')).closest('tr') as HTMLElement;
    expect(within(row).getByText('Vehicle In-charge')).toBeInTheDocument();
  });

  it('shows LAST_SUPER_ADMIN text when switching off the last owner fails', async () => {
    renderAt('/admin/users', 'owner@test');
    const ownerSwitch = await screen.findByRole('switch', { name: /Active Owner/i });
    fireEvent.click(ownerSwitch);
    expect(
      await screen.findByText('Owner will be signed out everywhere at once.'),
    ).toBeInTheDocument();

    controls.set({
      failNext: { on: 'save', code: 'LAST_SUPER_ADMIN' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Switch off' }));
    expect(
      await screen.findByText('At least one owner account must stay active.'),
    ).toBeInTheDocument();
  });

  it('redirects staff typing /admin/users back to /b/pulikkal', async () => {
    const { router } = renderAt('/admin/users', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });
});
