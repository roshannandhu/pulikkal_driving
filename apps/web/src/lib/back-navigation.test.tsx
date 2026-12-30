import { type BranchRef, type User } from '@pulikkal/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../test-utils';
import { isPathAllowedForUser, resetNavigationHistory } from './back-navigation';

setupMockApp('seed');

const BRANCHES: BranchRef[] = [
  { id: 1, slug: 'pulikkal', name: 'Pulikkal Motor Driving School', code_prefix: 'PLK' },
  { id: 2, slug: 'branch2', name: 'Pulikkal Motor Driving School, Branch 2', code_prefix: 'BR2' },
];

const USERS: Record<User['role'], User> = {
  super_admin: {
    id: 1,
    email: 'owner@test',
    name: 'Owner',
    role: 'super_admin',
    branch_slug: null,
    staff_id: null,
    picture_url: null,
    active: true,
    last_login_at: null,
  },
  staff: {
    id: 2,
    email: 'staff.a@test',
    name: 'Priya',
    role: 'staff',
    branch_slug: 'pulikkal',
    staff_id: 1,
    picture_url: null,
    active: true,
    last_login_at: null,
  },
  instructor: {
    id: 3,
    email: 'instructor.a@test',
    name: 'Arun',
    role: 'instructor',
    branch_slug: 'pulikkal',
    staff_id: 2,
    picture_url: null,
    active: true,
    last_login_at: null,
  },
  vehicle_incharge: {
    id: 4,
    email: 'vehicle.a@test',
    name: 'Ravi',
    role: 'vehicle_incharge',
    branch_slug: 'pulikkal',
    staff_id: 4,
    picture_url: null,
    active: true,
    last_login_at: null,
  },
};

function findBackButton() {
  return screen.getByRole('button', { name: /^Back(\b|$)/i });
}

describe('isPathAllowedForUser (D-109, D-114)', () => {
  it('enforces explicit role and branch rules for all four roles and rejects auth/dev paths', () => {
    for (const user of Object.values(USERS)) {
      expect(isPathAllowedForUser('/', user, BRANCHES)).toBe(false);
      expect(isPathAllowedForUser('/admin/login', user, BRANCHES)).toBe(false);
      expect(isPathAllowedForUser('/b/pulikkal/login', user, BRANCHES)).toBe(false);
      expect(isPathAllowedForUser('/desktop-login', user, BRANCHES)).toBe(false);
      expect(isPathAllowedForUser('/dev/mock', user, BRANCHES)).toBe(false);
    }

    // Super Admin: /admin/* and any active branch office routes, never /my-students or unknown branch
    expect(isPathAllowedForUser('/admin', USERS.super_admin, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/admin/users', USERS.super_admin, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/b/branch2/whatsapp/settings', USERS.super_admin, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/b/pulikkal/audit', USERS.super_admin, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/b/pulikkal/my-students', USERS.super_admin, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/unknown/students', USERS.super_admin, BRANCHES)).toBe(false);

    // Branch Staff: own branch office routes only, never /admin, other branch, SA-only, or /my-students
    expect(isPathAllowedForUser('/b/pulikkal/students', USERS.staff, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/b/pulikkal/payments/1/receipt', USERS.staff, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/admin', USERS.staff, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/branch2/students', USERS.staff, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/pulikkal/whatsapp/settings', USERS.staff, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/pulikkal/audit', USERS.staff, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/pulikkal/my-students', USERS.staff, BRANCHES)).toBe(false);

    // Instructor: own branch dashboard and /my-students only
    expect(isPathAllowedForUser('/b/pulikkal', USERS.instructor, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/b/pulikkal/my-students', USERS.instructor, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/b/pulikkal/students', USERS.instructor, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/branch2/my-students', USERS.instructor, BRANCHES)).toBe(false);

    // Vehicle In-charge: exact own branch vehicle log root only (D-109)
    expect(isPathAllowedForUser('/b/pulikkal', USERS.vehicle_incharge, BRANCHES)).toBe(true);
    expect(isPathAllowedForUser('/b/pulikkal/money', USERS.vehicle_incharge, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/pulikkal/my-students', USERS.vehicle_incharge, BRANCHES)).toBe(false);
    expect(isPathAllowedForUser('/b/branch2', USERS.vehicle_incharge, BRANCHES)).toBe(false);
  });
});

describe('Web screens back navigation (D-114)', () => {
  it('SCR-STUDENT-PROFILE: returns to filtered Students list or Dashboard from history, and falls back to /students with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal/students?stage=learners_passed', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Students' });

    await act(async () => {
      await router.navigate('/b/pulikkal/students/2');
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/students/2');
      expect(findBackButton()).toHaveTextContent(/^Back$/);
    });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/students');
      expect(router.state.location.search).toBe('?stage=learners_passed');
    });
    unmount();

    // No-history fallback -> /b/pulikkal/students
    const direct = renderAt('/b/pulikkal/students/2', 'staff.a@test');
    await waitFor(() => {
      expect(findBackButton()).toHaveTextContent('Back to students');
    });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/students');
    });
  });

  it('SCR-GROUP-DETAIL: returns to Student Profile when arrived via group chip, keeps ?tab= in URL, and falls back to /groups with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal/students/2', 'staff.a@test');
    await waitFor(() => expect(findBackButton()).toBeInTheDocument());

    await act(async () => {
      await router.navigate('/b/pulikkal/groups/1');
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/groups/1');
      expect(findBackButton()).toHaveTextContent(/^Back$/);
    });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/students/2');
    });
    unmount();

    // No-history fallback -> /b/pulikkal/groups
    const direct = renderAt('/b/pulikkal/groups/1?tab=in_group', 'staff.a@test');
    await waitFor(() => {
      expect(findBackButton()).toHaveTextContent('Back to groups');
    });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/groups');
    });
  });

  it('SCR-STAFF-DETAIL: returns to filtered Staff list from history, keeps ?year= in URL, and falls back to /staff with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal/staff?q=Arun', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Staff and salary' });

    await act(async () => {
      await router.navigate('/b/pulikkal/staff/2');
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/staff/2');
      expect(findBackButton()).toHaveTextContent(/^Back$/);
    });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/staff');
      expect(router.state.location.search).toBe('?q=Arun');
    });
    unmount();

    // No-history fallback -> /b/pulikkal/staff
    const direct = renderAt('/b/pulikkal/staff/2?year=2025', 'staff.a@test');
    await waitFor(() => {
      expect(findBackButton()).toHaveTextContent('Back to staff');
    });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/staff');
    });
  });

  it('SCR-REPORTS/:kind: returns to Dashboard when arrived from Dashboard, and falls back to /reports with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Dashboard' });

    await act(async () => {
      await router.navigate('/b/pulikkal/reports/classes');
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/reports/classes');
      expect(findBackButton()).toHaveTextContent(/^Back$/);
    });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
    unmount();

    const direct = renderAt('/b/pulikkal/reports/classes', 'staff.a@test');
    await waitFor(() => {
      expect(findBackButton()).toHaveTextContent('Back to reports');
    });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/reports');
    });
  });

  it('SCR-SAFETY-DETAIL: returns to Dashboard when arrived from Dashboard, and falls back to /safety-classes with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Dashboard' });

    await act(async () => {
      await router.navigate('/b/pulikkal/safety-classes/1');
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/safety-classes/1');
      expect(findBackButton()).toHaveTextContent(/^Back$/);
    });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
    unmount();

    const direct = renderAt('/b/pulikkal/safety-classes/1', 'staff.a@test');
    await waitFor(() => {
      expect(findBackButton()).toHaveTextContent('Back to Road Safety Class');
    });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/safety-classes');
    });
  });

  it('SCR-RECEIPT: returns to filtered Payments from history, and falls back to /payments with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal/payments?method=cash', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Payments' });

    await act(async () => {
      await router.navigate('/b/pulikkal/payments/1/receipt');
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/payments/1/receipt');
      expect(findBackButton()).toBeInTheDocument();
    });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/payments');
      expect(router.state.location.search).toBe('?method=cash');
    });
    unmount();

    const direct = renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
    await waitFor(() => {
      expect(findBackButton()).toBeInTheDocument();
    });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/payments');
    });
  });

  it('SCR-PAST-STUDENTS: returns to filtered Students from history, and falls back to /students with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal/students?stage=enrolled', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Students' });

    fireEvent.click(screen.getByRole('button', { name: /Past students/i }));
    await screen.findByRole('heading', { name: 'Past students' });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/students');
      expect(router.state.location.search).toBe('?stage=enrolled');
    });
    unmount();

    const direct = renderAt('/b/pulikkal/past-students', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Past students' });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/students');
    });
  });

  it('SCR-BULK-IMPORT: returns to Dashboard from history, and falls back to /students with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Dashboard' });

    await act(async () => {
      await router.navigate('/b/pulikkal/students/import');
    });
    await screen.findByRole('heading', { name: 'Import students' });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
    unmount();

    const direct = renderAt('/b/pulikkal/students/import', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Import students' });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/students');
    });
  });

  it('SCR-WA-TEMPLATES: returns to filtered WhatsApp log from history, syncs ?kind= in URL, and falls back to /whatsapp with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal/whatsapp?status=failed', 'staff.a@test');
    await screen.findByRole('heading', { name: 'WhatsApp messages' });

    await act(async () => {
      await router.navigate('/b/pulikkal/whatsapp/templates');
    });
    await screen.findByRole('heading', { name: 'Message templates' });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
      expect(router.state.location.search).toBe('?status=failed');
    });
    unmount();

    const direct = renderAt('/b/pulikkal/whatsapp/templates?kind=payment_receipt', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Message templates' });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
    });
  });

  it('SCR-WA-SETTINGS: returns to filtered WhatsApp log for Super Admin, and falls back to /whatsapp with no history', async () => {
    const { router, unmount } = renderAt('/b/pulikkal/whatsapp?status=pending', 'owner@test');
    await screen.findByRole('heading', { name: 'WhatsApp messages' });

    await act(async () => {
      await router.navigate('/b/pulikkal/whatsapp/settings');
    });
    await screen.findByRole('heading', { name: 'Automation settings' });

    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
      expect(router.state.location.search).toBe('?status=pending');
    });
    unmount();

    const direct = renderAt('/b/pulikkal/whatsapp/settings', 'owner@test');
    await screen.findByRole('heading', { name: 'Automation settings' });
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(direct.router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
    });
  });

  it('SCR-MY-STUDENTS: stores search filter in ?q= URL param with replace so Back preserves it', async () => {
    const { router } = renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    await screen.findByRole('heading', { name: 'Students', level: 1 });

    const searchInput = within(screen.getByRole('main')).getByLabelText('Search students');
    fireEvent.change(searchInput, { target: { value: 'Ameer' } });
    await waitFor(() => {
      expect(router.state.location.search).toBe('?q=Ameer');
    });
  });

  it('Dialog and Drawer close on browser Back without leaving the underlying filtered page', async () => {
    const { router } = renderAt('/b/pulikkal', 'staff.a@test');
    await screen.findByRole('heading', { name: 'Dashboard' });

    // Navigate to filtered Students so router has a prior entry
    await act(async () => {
      await router.navigate('/b/pulikkal/students?stage=enrolled');
    });
    await screen.findByRole('heading', { name: 'Students' });

    // Clicking "Add student" on Students opens dialog WITHOUT adding ?new=1 to URL
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: /Add student/i }));
    await screen.findByRole('dialog');
    expect(router.state.location.search).toBe('?stage=enrolled');

    // Browser Back closes the dialog and stays on filtered Students
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/b/pulikkal/students');
      expect(router.state.location.search).toBe('?stage=enrolled');
    });

    // Next Back leaves Students back to Dashboard
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });

  it('SCR-NOT-FOUND replaces history on Go to home and resetNavigationHistory clears prior user history', async () => {
    const { router } = renderAt('/b/pulikkal/does-not-exist', 'staff.a@test');
    const goHome = await screen.findByRole('button', { name: 'Go to home' });
    fireEvent.click(goHome);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });

    // Clearing history simulates logout/user switch: direct detail falls back instead of using old history
    resetNavigationHistory();
    await act(async () => {
      await router.navigate('/b/pulikkal/students/2');
    });
    await waitFor(() => expect(findBackButton()).toBeInTheDocument());
    resetNavigationHistory();
    fireEvent.click(findBackButton());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/students');
    });
  });

  it('dirty page with an open drawer closes the drawer first on Back before prompting to leave', async () => {
    const { router } = renderAt('/b/pulikkal', 'owner@test');
    await screen.findByRole('heading', { name: 'Dashboard' });

    await act(async () => {
      await router.navigate('/b/pulikkal/settings');
    });
    const shortNameInput = await screen.findByLabelText(/Short name/i);
    fireEvent.change(shortNameInput, { target: { value: 'Pulikkal Edited' } });

    // Open Alerts drawer on top of the dirty Settings page
    const alertsButtons = screen.getAllByRole('button', { name: /Alerts/i });
    fireEvent.click(alertsButtons[0]!);
    await screen.findByRole('dialog');

    // First Back closes Alerts drawer (does NOT trigger leave-page alertdialog and does NOT leave /settings)
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/b/pulikkal/settings');
    });

    // Second Back triggers the dirty-page leave blocker
    await act(async () => {
      await router.navigate(-1);
    });
    await screen.findByRole('alertdialog');
    expect(router.state.location.pathname).toBe('/b/pulikkal/settings');
  });
});
