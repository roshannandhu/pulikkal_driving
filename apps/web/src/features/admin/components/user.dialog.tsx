import { ApiError, type AdminBranch, type Role, type User } from '@pulikkal/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { toast } from '../../../components/ui/Toast';
import { api } from '../../../lib/api';
import { useIsOffline } from '../../../lib/app-status';
import { queryKeys } from '../../../lib/query-keys';
import { useCreateUser, useUpdateUser } from '../api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+$/;

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'super_admin', label: 'Owner' },
  { value: 'staff', label: 'Branch staff' },
  { value: 'instructor', label: 'Instructor' },
];

export interface UserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingUser: User | null;
  branches: AdminBranch[];
  existingUsers: User[];
}

/**
 * Add/edit user dialog for SCR-ADMIN-USERS (docs/09 §5, P1-T17).
 * The staff-record call is the ONLY call in the owner area that names a branch in X-Branch,
 * and it uses exactly the branch chosen inside this dialog.
 */
export function UserDialog({
  open,
  onOpenChange,
  editingUser,
  branches,
  existingUsers,
}: UserDialogProps) {
  const isOffline = useIsOffline();
  const createMutation = useCreateUser();
  const updateMutation = useUpdateUser();

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('staff');
  const [branchIdStr, setBranchIdStr] = useState('');
  const [staffIdStr, setStaffIdStr] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingUser) {
      setEmail(editingUser.email);
      setName(editingUser.name);
      setRole(editingUser.role);
      const matchedBranch = editingUser.branch_slug
        ? branches.find((b) => b.slug === editingUser.branch_slug)
        : undefined;
      setBranchIdStr(matchedBranch ? String(matchedBranch.id) : '');
      setStaffIdStr(editingUser.staff_id !== null ? String(editingUser.staff_id) : '');
    } else {
      setEmail('');
      setName('');
      setRole('staff');
      setBranchIdStr(branches[0] ? String(branches[0].id) : '');
      setStaffIdStr('');
    }
    setFieldErrors({});
    setFormError(null);
  }, [open, editingUser, branches]);

  const selectedBranchObj = branches.find((b) => String(b.id) === branchIdStr) ?? null;
  const selectedBranchSlug = selectedBranchObj?.slug ?? '';

  // Only call EP-STF-01 when adding/editing an Instructor and a branch is selected.
  const instructorsQuery = useQuery({
    queryKey: queryKeys.branch(selectedBranchSlug).staffList({ instructors: '1' }),
    queryFn: () => api.epStf01({ instructors: '1' }, { branch: selectedBranchSlug }),
    enabled: open && role === 'instructor' && Boolean(selectedBranchSlug),
  });

  const linkedStaffIdsInSelectedBranch = new Set(
    existingUsers
      .filter(
        (u) =>
          u.role === 'instructor' &&
          u.branch_slug === selectedBranchObj?.slug &&
          u.staff_id !== null &&
          u.id !== editingUser?.id,
      )
      .map((u) => u.staff_id as number),
  );

  const availableInstructors = (instructorsQuery.data?.items ?? []).filter(
    (s) => !linkedStaffIdsInSelectedBranch.has(s.id),
  );

  const branchOptions = [
    { value: '', label: 'Choose a branch' },
    ...branches.map((b) => ({ value: String(b.id), label: b.name })),
  ];

  const staffOptions = [
    {
      value: '',
      label: instructorsQuery.isLoading
        ? 'Loading instructors…'
        : availableInstructors.length === 0
          ? 'No unlinked instructors'
          : 'Choose staff record',
    },
    ...availableInstructors.map((s) => ({ value: String(s.id), label: s.name })),
  ];

  const isPending = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit() {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();
    const parsedBranchId = branchIdStr ? Number(branchIdStr) : null;
    const parsedStaffId = staffIdStr ? Number(staffIdStr) : null;

    const errs: Record<string, string> = {};
    if (!editingUser && !EMAIL_RE.test(trimmedEmail)) {
      errs.email = 'Enter a Google email address.';
    }
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      errs.name = "Enter the person's name (2 to 80 characters).";
    }
    if (role !== 'super_admin' && !parsedBranchId) {
      errs.branch_id = 'Choose a branch.';
    }
    if (role === 'instructor' && !parsedStaffId) {
      errs.staff_id = "Choose the instructor's staff record.";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);

    try {
      if (!editingUser) {
        await createMutation.mutateAsync({
          email: trimmedEmail,
          name: trimmedName,
          role,
          branch_id: role === 'super_admin' ? null : parsedBranchId,
          staff_id: role === 'instructor' ? parsedStaffId : null,
        });
        toast.success(`${trimmedName} can now sign in with ${trimmedEmail}.`);
        onOpenChange(false);
        return;
      }

      const roleChanged = role !== editingUser.role;
      const editingBranchObj = editingUser.branch_slug
        ? branches.find((b) => b.slug === editingUser.branch_slug)
        : undefined;
      const branchChanged =
        (role === 'super_admin' ? null : parsedBranchId) !== (editingBranchObj?.id ?? null);

      await updateMutation.mutateAsync({
        id: editingUser.id,
        body: {
          name: trimmedName,
          role,
          branch_id: role === 'super_admin' ? null : parsedBranchId,
          staff_id: role === 'instructor' ? parsedStaffId : null,
        },
      });
      if (roleChanged || branchChanged) {
        toast.success(`Saved. ${trimmedName} has been signed out and must sign in again.`);
      } else {
        toast.success('Saved.');
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EXISTS') {
        setFieldErrors({ email: 'This Gmail address is already registered.' });
      } else if (err instanceof ApiError && err.code === 'LAST_SUPER_ADMIN') {
        setFormError('At least one owner account must stay active.');
      } else {
        setFormError('Could not save user. Try again.');
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingUser ? `Edit ${editingUser.name}` : 'Add user'}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={isPending}
            disabled={isOffline}
            onClick={() => void handleSubmit()}
          >
            Save
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        {formError && (
          <p
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {formError}
          </p>
        )}

        <Input
          label="Gmail address"
          type="email"
          required={!editingUser}
          disabled={Boolean(editingUser)}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          placeholder="name@gmail.com"
        />

        <Input
          label="Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          placeholder="Full name"
        />

        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-text">Role</p>
          <SegmentedControl
            aria-label="Role"
            value={role}
            options={ROLE_OPTIONS}
            onChange={(val) => {
              const nextRole = val as Role;
              setRole(nextRole);
              if (nextRole !== 'instructor') {
                setStaffIdStr('');
              }
              if (nextRole === 'super_admin') {
                setBranchIdStr('');
              } else if (!branchIdStr && branches[0]) {
                setBranchIdStr(String(branches[0].id));
              }
            }}
          />
        </div>

        {role !== 'super_admin' && (
          <Select
            label="Branch"
            required
            value={branchIdStr}
            options={branchOptions}
            error={fieldErrors.branch_id}
            onChange={(val) => {
              setBranchIdStr(val);
              setStaffIdStr('');
            }}
          />
        )}

        {role === 'instructor' && (
          <Select
            label="Staff record"
            required
            value={staffIdStr}
            options={staffOptions}
            error={fieldErrors.staff_id}
            help="The instructor must first be added under Staff and salary in that branch."
            onChange={(val) => setStaffIdStr(val)}
          />
        )}
      </form>
    </Dialog>
  );
}
