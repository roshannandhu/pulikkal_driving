import { controls } from '@pulikkal/mock-api';
import { ApiError, type User } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

/** The table row of one user. The Password column is the fourth cell (D-121). */
async function rowOf(email: string) {
  const table = await screen.findByRole('table', { name: 'Users' });
  return (await within(table).findByText(email)).closest('tr') as HTMLElement;
}

const passwordCell = (row: HTMLElement) => within(row).getAllByRole('cell')[3]!;

describe('SCR-ADMIN-USERS (F13-S02)', () => {
  setupMockApp('demo');

  it('hides Branch for Owner, shows Staff record for every branch role (D-149), and sends X-Branch for chosen branch', async () => {
    renderAt('/admin/users', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);

    // Default role is Branch staff: Branch and Staff record visible (D-149)
    expect(inDialog.getByLabelText(/Branch/i)).toBeInTheDocument();
    expect(inDialog.getByLabelText(/Staff record/i)).toBeInTheDocument();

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

  it('keeps what was typed when the branch list arrives after the dialog opened (real server)', async () => {
    // The mock answers at once; a real server does not. Hold the branch list back.
    const real = api.epAdm01.bind(api);
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const spy = vi.spyOn(api, 'epAdm01').mockImplementation(async (...args) => {
      await held;
      return real(...args);
    });
    try {
      renderAt('/admin/users', 'owner@test');
      fireEvent.click(await screen.findByRole('button', { name: 'Add user' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Add user' }));

      fireEvent.change(dialog.getByLabelText(/Gmail address/), { target: { value: 'typed.early@test' } });
      fireEvent.change(dialog.getByLabelText(/^Name/), { target: { value: 'Typed Early' } });
      fireEvent.change(dialog.getByLabelText(/Starting password/), { target: { value: 'start-1234' } });

      release();
      await waitFor(() => expect(dialog.getByLabelText(/Branch/i)).toHaveValue('1'));
      expect(dialog.getByLabelText(/Gmail address/)).toHaveValue('typed.early@test');
      expect(dialog.getByLabelText(/^Name/)).toHaveValue('Typed Early');
      expect(dialog.getByLabelText(/Starting password/)).toHaveValue('start-1234');
    } finally {
      spy.mockRestore();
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

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    const inDialog = within(await screen.findByRole('dialog'));
    expect(inDialog.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Owner',
      'Branch staff',
      'Instructor',
      'Vehicle In-charge',
    ]);

    fireEvent.click(inDialog.getByRole('radio', { name: 'Vehicle In-charge' }));
    const staffSelect = await inDialog.findByLabelText(/Staff record/i);
    // D-149: "New staff record" is chosen at first, with its hint.
    expect(
      inDialog.getByText(
        'The person is added to Staff and salary in this branch. Change the designation, joining date or salary there.',
      ),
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
    // With "New staff record" the phone is needed.
    expect(await inDialog.findByText('Enter a valid 10-digit Indian mobile number.')).toBeInTheDocument();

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

  it('adds a user with a starting password, and without one as before (D-121)', async () => {
    const create = vi.spyOn(api, 'epAdm05');
    renderAt('/admin/users', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    let inDialog = within(await screen.findByRole('dialog', { name: 'Add user' }));
    expect(inDialog.getByLabelText('Starting password')).toHaveAttribute('type', 'password');
    expect(
      inDialog.getByText(
        'Optional. 8 to 72 characters. Tell the person this password; they will be asked to choose their own at first sign-in. Leave empty for Google sign-in only.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(inDialog.getByLabelText(/Gmail address/i), {
      target: { value: 'new.person@test' },
    });
    fireEvent.change(inDialog.getByLabelText(/^Name/i), { target: { value: 'New Person' } });
    fireEvent.change(inDialog.getByLabelText(/^Phone/), { target: { value: '9847055521' } });
    // Too short: the shared rule's own message, and nothing is sent.
    fireEvent.change(inDialog.getByLabelText('Starting password'), { target: { value: 'short' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    expect(await inDialog.findByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    // A VALIDATION on a field from the server shows under that field.
    create.mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'VALIDATION',
        message: 'Check the form.',
        fields: { password: 'The server refused this password.' },
      }),
    );
    fireEvent.change(inDialog.getByLabelText('Starting password'), {
      target: { value: 'start-1234' },
    });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    expect(await inDialog.findByText('The server refused this password.')).toBeInTheDocument();

    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'New Person can now sign in with new.person@test and the starting password.',
      ),
    ).toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toMatchObject({
      email: 'new.person@test',
      password: 'start-1234',
    });
    expect(passwordCell(await rowOf('new.person@test'))).toHaveTextContent('Starting password');

    // Without a starting password the field is not sent and the toast is the old one.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    inDialog = within(await screen.findByRole('dialog', { name: 'Add user' }));
    expect(inDialog.getByLabelText('Starting password')).toHaveValue('');
    fireEvent.change(inDialog.getByLabelText(/Gmail address/i), {
      target: { value: 'other.person@test' },
    });
    fireEvent.change(inDialog.getByLabelText(/^Name/i), { target: { value: 'Other Person' } });
    fireEvent.change(inDialog.getByLabelText(/^Phone/), { target: { value: '9847055522' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Other Person can now sign in with other.person@test.'),
    ).toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toMatchObject({ email: 'other.person@test' });
    expect(create.mock.lastCall?.[0]).not.toHaveProperty('password');
    const otherRow = await rowOf('other.person@test');
    expect(passwordCell(otherRow)).toHaveTextContent('None');

    // Editing a user has no starting password field: a reset has its own action.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(within(otherRow).getByRole('button', { name: 'Edit' }));
    const editDialog = await screen.findByRole('dialog', { name: 'Edit Other Person' });
    expect(within(editDialog).queryByLabelText('Starting password')).not.toBeInTheDocument();
  }, 30_000);

  it('resets a password from the row, but not on the own row, and shows the field error (D-121)', async () => {
    const update = vi.spyOn(api, 'epAdm06');
    renderAt('/admin/users', 'owner@test');

    const ownRow = await rowOf('owner@test');
    expect(within(ownRow).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(ownRow).queryByRole('button', { name: 'Reset password' })).not.toBeInTheDocument();

    const row = await rowOf('staff.a@test');
    expect(passwordCell(row)).toHaveTextContent('Set');
    fireEvent.click(within(row).getByRole('button', { name: 'Reset password' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reset password for Priya?' });
    const inDialog = within(dialog);
    expect(
      inDialog.getByText(
        'Type a new starting password and tell Priya. They will be signed out everywhere and asked to choose their own at the next sign-in. This also unlocks the account.',
      ),
    ).toBeInTheDocument();
    expect(inDialog.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    const field = inDialog.getByLabelText('New starting password');
    expect(field).toHaveAttribute('type', 'password');

    // Too short: the shared rule's own message, and nothing is sent.
    fireEvent.change(field, { target: { value: 'short' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Reset password' }));
    expect(await inDialog.findByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();

    // A VALIDATION on new_password from the server shows under the field.
    update.mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'VALIDATION',
        message: 'Check the form.',
        fields: { new_password: 'The server refused this password.' },
      }),
    );
    fireEvent.change(field, { target: { value: 'office-3456' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Reset password' }));
    expect(await inDialog.findByText('The server refused this password.')).toBeInTheDocument();

    fireEvent.click(inDialog.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Password reset for Priya.')).toBeInTheDocument();
    const staffA = (await api.epAdm04({})).items.find((u) => u.email === 'staff.a@test')!;
    expect(update).toHaveBeenLastCalledWith(staffA.id, { new_password: 'office-3456' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(async () =>
      expect(passwordCell(await rowOf('staff.a@test'))).toHaveTextContent('Starting password'),
    );
  }, 30_000);

  it('shows the Password column after Role: the three states, Locked, and a dash from an older server (D-121)', async () => {
    const base = {
      role: 'staff',
      branch_slug: 'pulikkal',
      staff_id: null,
      picture_url: null,
      active: true,
      last_login_at: null,
    } as const;
    const rows: User[] = [
      { ...base, id: 11, email: 'none@test', name: 'No Password', password_state: 'none', locked: false },
      { ...base, id: 12, email: 'starting@test', name: 'Starting', password_state: 'starting', locked: false },
      { ...base, id: 13, email: 'set@test', name: 'Own Password', password_state: 'set', locked: false },
      { ...base, id: 14, email: 'locked@test', name: 'Locked Out', password_state: 'set', locked: true },
      // An older server sends neither field.
      { ...base, id: 15, email: 'older@test', name: 'Older Server' },
    ];
    vi.spyOn(api, 'epAdm04').mockResolvedValue({ items: rows });
    renderAt('/admin/users', 'owner@test');

    await rowOf('none@test');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Name',
      'Gmail',
      'Role',
      'Password',
      'Branch',
      'Staff record',
      'Last sign-in',
      'Active',
      'Actions',
    ]);
    expect(passwordCell(await rowOf('none@test'))).toHaveTextContent(/None$/);
    expect(passwordCell(await rowOf('starting@test'))).toHaveTextContent(/Starting password$/);
    expect(passwordCell(await rowOf('set@test'))).toHaveTextContent(/Set$/);
    expect(passwordCell(await rowOf('locked@test'))).toHaveTextContent(/SetLocked$/);
    expect(passwordCell(await rowOf('older@test'))).toHaveTextContent(/—$/);
    expect(screen.getAllByText('Locked')).toHaveLength(1);
  });

  it('redirects staff typing /admin/users back to /b/pulikkal', async () => {
    const { router } = renderAt('/admin/users', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });
});

describe('SCR-ADMIN-USERS staff records (T-ROLE-29, D-149)', () => {
  setupMockApp('demo');

  it('makes a staff record with the login, and leaves an old office-staff login unlinked on a rename', async () => {
    renderAt('/admin/users', 'owner@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add user' }));
    const inDialog = within(await screen.findByRole('dialog'));

    for (const role of ['Branch staff', 'Instructor', 'Vehicle In-charge']) {
      fireEvent.click(inDialog.getByRole('radio', { name: role }));
      const select = (await inDialog.findByLabelText(/Staff record/i)) as HTMLSelectElement;
      expect(select.selectedOptions[0]?.textContent).toBe('New staff record');
      expect(inDialog.getByLabelText(/^Phone/)).toBeInTheDocument();
      expect(inDialog.getByLabelText(/Monthly salary/)).toBeInTheDocument();
    }

    fireEvent.click(inDialog.getByRole('radio', { name: 'Branch staff' }));
    fireEvent.change(inDialog.getByLabelText(/Gmail address/i), { target: { value: 'anjali@test' } });
    fireEvent.change(inDialog.getByLabelText(/^Name/i), { target: { value: 'Anjali' } });
    expect(
      inDialog.getByText('Anjali is added to Staff and salary in this branch. Change the designation, joining date or salary there.'),
    ).toBeInTheDocument();
    fireEvent.change(inDialog.getByLabelText(/^Phone/), { target: { value: '9847055501' } });
    fireEvent.change(inDialog.getByLabelText(/Monthly salary/), { target: { value: '15000' } });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('Anjali can now sign in with anjali@test.')).toBeInTheDocument();
      const post = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).includes('/api/admin/users') && init?.method === 'POST',
      );
      const body = JSON.parse(String(post?.[1]?.body)) as Record<string, unknown>;
      expect(body).toMatchObject({ role: 'staff', phone: '9847055501', monthly_salary_paise: 1500000 });
      expect(body).not.toHaveProperty('staff_id');
    } finally {
      fetchSpy.mockRestore();
    }
    const staff = await api.epStf01({ active: '1' }, { branch: 'pulikkal' });
    expect(staff.items.find((s) => s.name === 'Anjali')).toMatchObject({ designation: 'Office staff' });

    // Priya (staff.a@test) has no staff record in the mock: "Not linked", and a rename sends no staff field.
    const priya = await rowOf('staff.a@test');
    fireEvent.click(within(priya).getByRole('button', { name: /Edit/ }));
    const editDialog = within(await screen.findByRole('dialog'));
    const select = (await editDialog.findByLabelText(/Staff record/i)) as HTMLSelectElement;
    expect(select.selectedOptions[0]?.textContent).toBe('Not linked');
    fireEvent.change(editDialog.getByLabelText(/^Name/i), { target: { value: 'Priya K' } });
    const patchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      fireEvent.click(editDialog.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('Saved.')).toBeInTheDocument();
      const patch = patchSpy.mock.calls.find(
        ([u, init]) => String(u).includes('/api/admin/users/') && init?.method === 'PATCH',
      );
      const body = JSON.parse(String(patch?.[1]?.body)) as Record<string, unknown>;
      expect(body).toMatchObject({ name: 'Priya K' });
      expect(body).not.toHaveProperty('staff_id');
      expect(body).not.toHaveProperty('phone');
    } finally {
      patchSpy.mockRestore();
    }
  });
});
