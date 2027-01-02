import {
  ApiError,
  cleanIndianPhone,
  isValidIndianPhone,
  newPasswordSchema,
  PASSWORD_MAX,
  type AdminBranch,
  type Role,
  type User,
} from '@pulikkal/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { PhoneField } from '../../../components/ui/PhoneField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { api } from '../../../lib/api';
import { useIsOffline } from '../../../lib/app-status';
import { queryKeys } from '../../../lib/query-keys';
import { useCreateUser, useUpdateUser } from '../api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+$/;

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'super_admin', label: 'Owner' },
  { value: 'staff', label: 'Branch staff' },
  { value: 'instructor', label: 'Instructor' },
  { value: 'vehicle_incharge', label: 'Vehicle In-charge' },
];

/** Every branch role is linked to a staff record (docs/09 SCR-ADMIN-USERS; D-109, D-149). */
const hasStaffRecord = (role: Role) => role !== 'super_admin';

/** The select's value for a staff record made with the login (D-149). */
const NEW_RECORD = 'new';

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
  const isPhone = useIsPhone();
  const createMutation = useCreateUser();
  const updateMutation = useUpdateUser();

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('staff');
  const [branchIdStr, setBranchIdStr] = useState('');
  const [staffIdStr, setStaffIdStr] = useState('');
  // D-121: a starting password, only when adding. The person chooses their own at first sign-in.
  const [startingPassword, setStartingPassword] = useState('');
  // D-149: the phone and salary of a staff record made with the login.
  const [newPhone, setNewPhone] = useState('');
  const [newSalaryPaise, setNewSalaryPaise] = useState<number | null>(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // The fields are set once, when the dialog opens. The branch list comes from the server and may
  // arrive after the dialog is open (or be a new empty list on every render until it does): it must
  // never wipe what the person has typed. Both effects run on open; the second one reads the list.
  useEffect(() => {
    if (!open) return;
    if (editingUser) {
      setEmail(editingUser.email);
      setName(editingUser.name);
      setRole(editingUser.role);
      setStaffIdStr(editingUser.staff_id !== null ? String(editingUser.staff_id) : '');
    } else {
      setEmail('');
      setName('');
      setRole('staff');
      setStaffIdStr(NEW_RECORD);
    }
    setBranchIdStr('');
    setStartingPassword('');
    setNewPhone('');
    setNewSalaryPaise(0);
    setFieldErrors({});
    setFormError(null);
  }, [open, editingUser]);

  const firstBranchId = branches[0]?.id;
  const editingBranchId = editingUser?.branch_slug
    ? branches.find((b) => b.slug === editingUser.branch_slug)?.id
    : undefined;
  useEffect(() => {
    if (!open) return;
    // Editing: the person's own branch. Adding: the first branch, unless one was already chosen.
    if (editingUser) setBranchIdStr(editingBranchId === undefined ? '' : String(editingBranchId));
    else setBranchIdStr((chosen) => chosen || (firstBranchId === undefined ? '' : String(firstBranchId)));
  }, [open, editingUser, editingBranchId, firstBranchId]);

  const selectedBranchObj = branches.find((b) => String(b.id) === branchIdStr) ?? null;
  const selectedBranchSlug = selectedBranchObj?.slug ?? '';

  // EP-STF-01 is called for the branch roles once a branch is chosen: the active instructors of the
  // branch for an Instructor, its active staff for Branch staff and a Vehicle In-charge (D-149).
  const isVehicleIncharge = role === 'vehicle_incharge';
  const staffQuery =
    role === 'instructor' ? ({ instructors: '1', active: '1' } as const) : ({ active: '1' } as const);
  const instructorsQuery = useQuery({
    queryKey: queryKeys.branch(selectedBranchSlug).staffList(staffQuery),
    queryFn: () => api.epStf01(staffQuery, { branch: selectedBranchSlug }),
    enabled: open && hasStaffRecord(role) && Boolean(selectedBranchSlug),
  });

  const linkedStaffIdsInSelectedBranch = new Set(
    existingUsers
      .filter(
        (u) =>
          u.branch_slug === selectedBranchObj?.slug &&
          u.staff_id !== null &&
          u.id !== editingUser?.id,
      )
      .map((u) => u.staff_id as number),
  );

  // A staff record with no login (its own, when this user is edited).
  const availableRecords = (instructorsQuery.data?.items ?? []).filter(
    (s) =>
      !linkedStaffIdsInSelectedBranch.has(s.id) &&
      (s.user_id === null || s.id === editingUser?.staff_id),
  );

  const branchOptions = [
    { value: '', label: 'Choose a branch' },
    ...branches.map((b) => ({ value: String(b.id), label: b.name })),
  ];

  const staffOptions = [
    // A login with no record (an office-staff login from before D-149) shows so until one is chosen.
    ...(editingUser && editingUser.staff_id === null ? [{ value: '', label: 'Not linked' }] : []),
    { value: NEW_RECORD, label: 'New staff record' },
    ...availableRecords.map((s) => ({ value: String(s.id), label: s.name })),
  ];
  const choseNewRecord = hasStaffRecord(role) && staffIdStr === NEW_RECORD;

  const isPending = createMutation.isPending || updateMutation.isPending;

  function handleRoleChange(val: string) {
    const nextRole = val as Role;
    if (nextRole === role) return;
    setRole(nextRole);
    // The roles choose from different lists: back to the login's own record, or a new one (D-149).
    setStaffIdStr(
      editingUser ? (editingUser.staff_id !== null ? String(editingUser.staff_id) : '') : NEW_RECORD,
    );
    if (nextRole === 'super_admin') {
      setBranchIdStr('');
    } else if (!branchIdStr && branches[0]) {
      setBranchIdStr(String(branches[0].id));
    }
  }

  async function handleSubmit() {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();
    const parsedBranchId = branchIdStr ? Number(branchIdStr) : null;
    const cleanedPhone = cleanIndianPhone(newPhone);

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
    if (role === 'instructor' && !staffIdStr) {
      errs.staff_id = "Choose the instructor's staff record.";
    }
    if (role === 'vehicle_incharge' && !staffIdStr) {
      errs.staff_id = "Choose the person's staff record.";
    }
    if (choseNewRecord && !isValidIndianPhone(cleanedPhone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!editingUser && startingPassword) {
      const parsed = newPasswordSchema.safeParse(startingPassword);
      if (!parsed.success) errs.password = parsed.error.issues[0]?.message ?? '';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);

    // D-149: a picked record, or a new one from the phone and the salary (₹0 when empty).
    const staffChoice = !hasStaffRecord(role)
      ? { staff_id: null }
      : choseNewRecord
        ? { phone: cleanedPhone, monthly_salary_paise: newSalaryPaise ?? 0 }
        : staffIdStr
          ? { staff_id: Number(staffIdStr) }
          : {};

    try {
      if (!editingUser) {
        await createMutation.mutateAsync({
          email: trimmedEmail,
          name: trimmedName,
          role,
          branch_id: role === 'super_admin' ? null : parsedBranchId,
          ...staffChoice,
          ...(startingPassword ? { password: startingPassword } : {}),
        });
        toast.success(
          startingPassword
            ? `${trimmedName} can now sign in with ${trimmedEmail} and the starting password.`
            : `${trimmedName} can now sign in with ${trimmedEmail}.`,
        );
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
          ...staffChoice,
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
      } else if (err instanceof ApiError && err.code === 'VALIDATION' && err.fields) {
        setFieldErrors(err.fields);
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

        {isPhone ? (
          <Select label="Role" value={role} options={ROLE_OPTIONS} onChange={handleRoleChange} />
        ) : (
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-text">Role</p>
            <SegmentedControl
              aria-label="Role"
              value={role}
              options={ROLE_OPTIONS}
              onChange={handleRoleChange}
            />
          </div>
        )}

        {role !== 'super_admin' && (
          <Select
            label="Branch"
            required
            value={branchIdStr}
            options={branchOptions}
            error={fieldErrors.branch_id}
            onChange={(val) => {
              setBranchIdStr(val);
              // A record belongs to one branch: another branch starts from a new one (D-149).
              setStaffIdStr(NEW_RECORD);
            }}
          />
        )}

        {hasStaffRecord(role) && (
          <Select
            label="Staff record"
            required
            value={staffIdStr}
            options={staffOptions}
            error={fieldErrors.staff_id}
            help={
              choseNewRecord
                ? `${name.trim() || 'The person'} is added to Staff and salary in this branch. Change the designation, joining date or salary there.`
                : undefined
            }
            onChange={(val) => setStaffIdStr(val)}
          />
        )}

        {choseNewRecord && (
          <>
            <PhoneField
              label="Phone"
              required
              value={newPhone}
              onChange={setNewPhone}
              error={fieldErrors.phone}
            />
            <MoneyField
              label="Monthly salary"
              value={newSalaryPaise}
              onChange={setNewSalaryPaise}
              error={fieldErrors.monthly_salary_paise}
            />
          </>
        )}

        {isVehicleIncharge && (
          <p className="text-[13px] text-text-muted">A Vehicle In-charge sees only the vehicle log.</p>
        )}

        {!editingUser && (
          <Input
            label="Starting password"
            name="starting-password"
            type="password"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            help="Optional. 8 to 72 characters. Tell the person this password; they will be asked to choose their own at first sign-in. Leave empty for Google sign-in only."
            value={startingPassword}
            onChange={(e) => setStartingPassword(e.target.value)}
            error={fieldErrors.password}
          />
        )}
      </form>
    </Dialog>
  );
}
