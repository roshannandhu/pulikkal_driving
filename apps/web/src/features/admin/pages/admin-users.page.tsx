import { ApiError, formatDate, type AdminUsersQuery, type Role, type User } from '@pulikkal/shared';
import { Pencil, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Avatar } from '../../../components/ui/Avatar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useAdminBranches, useAdminUsers, useUpdateUser } from '../api';
import { UserDialog } from '../components/user.dialog';

const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Owner',
  staff: 'Branch staff',
  instructor: 'Instructor',
  vehicle_incharge: 'Vehicle In-charge',
};

const ROLE_TONES: Record<Role, 'danger' | 'info' | 'neutral'> = {
  super_admin: 'danger',
  staff: 'info',
  instructor: 'neutral',
  vehicle_incharge: 'neutral',
};

const ROLE_FILTER_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'super_admin', label: 'Owner' },
  { value: 'staff', label: 'Branch staff' },
  { value: 'instructor', label: 'Instructor' },
  { value: 'vehicle_incharge', label: 'Vehicle In-charge' },
];

const ACTIVE_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: '1', label: 'Active' },
  { value: '0', label: 'Switched off' },
];

/**
 * SCR-ADMIN-USERS (/admin/users, docs/09 §5, P1-T17).
 * Super Admin only; no X-Branch header sent (except inside UserDialog for the chosen branch's instructors).
 */
export function AdminUsersPage() {
  const isOffline = useIsOffline();
  const [searchParams, setSearchParams] = useSearchParams();

  const branchIdParam = searchParams.get('branch_id') ?? '';
  const roleParam = searchParams.get('role') ?? '';
  const activeParam = searchParams.get('active') ?? '';

  const query: AdminUsersQuery = {
    ...(branchIdParam ? { branch_id: branchIdParam } : {}),
    ...(roleParam ? { role: roleParam as Role } : {}),
    ...(activeParam ? { active: activeParam as '0' | '1' } : {}),
  };

  const usersQuery = useAdminUsers(query);
  const branchesQuery = useAdminBranches();
  const updateMutation = useUpdateUser();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<User | null>(null);

  const users = usersQuery.data?.items ?? [];
  const branches = branchesQuery.data?.items ?? [];
  const branchNameBySlug = new Map(branches.map((b) => [b.slug, b.name]));

  const hasFilters = Boolean(branchIdParam || roleParam || activeParam);

  function updateParam(key: string, value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function clearFilters() {
    setSearchParams({}, { replace: true });
  }

  async function handleSetActive(target: User, active: boolean) {
    try {
      await updateMutation.mutateAsync({ id: target.id, body: { active } });
      toast.success(active ? `${target.name} can sign in again.` : `${target.name} switched off.`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'LAST_SUPER_ADMIN') {
        toast.error('At least one owner account must stay active.');
      } else {
        toast.error('Could not update user status. Try again.');
      }
    } finally {
      setDeactivateTarget(null);
    }
  }

  const branchFilterOptions = [
    { value: '', label: 'All branches' },
    ...branches.map((b) => ({ value: String(b.id), label: b.name })),
  ];

  const columns: DataTableColumn<User>[] = [
    {
      id: 'name',
      header: 'Name',
      cardRole: 'title',
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={row.name} src={row.picture_url} size={32} />
          <span className="truncate font-semibold text-text">{row.name}</span>
        </div>
      ),
    },
    {
      id: 'email',
      header: 'Gmail',
      cardRole: 'subtitle',
      cell: (row) => (
        <span
          title={row.email}
          className="block max-w-[180px] truncate text-[13px] text-text-secondary xl:max-w-[220px]"
        >
          {row.email}
        </span>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      cardRole: 'badge',
      cell: (row) => <Badge tone={ROLE_TONES[row.role]}>{ROLE_LABELS[row.role]}</Badge>,
    },
    {
      id: 'branch_id',
      header: 'Branch',
      cardRole: 'meta',
      hideBelow: 'lg',
      cell: (row) => (
        <span className="text-[13px] text-text-secondary">
          {row.branch_slug !== null ? branchNameBySlug.get(row.branch_slug) ?? row.branch_slug : '—'}
        </span>
      ),
    },
    {
      id: 'staff_id',
      header: 'Staff record',
      cardRole: 'meta',
      hideBelow: '2xl',
      cell: (row) => (
        <span className="tabular text-[13px] text-text-secondary">
          {(row.role === 'instructor' || row.role === 'vehicle_incharge') && row.staff_id !== null
            ? `#${row.staff_id}`
            : '—'}
        </span>
      ),
    },
    {
      id: 'last_login_at',
      header: 'Last sign-in',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] text-text-secondary">
          {row.last_login_at ? formatDate(row.last_login_at) : 'Never'}
        </span>
      ),
    },
    {
      id: 'active',
      header: 'Active',
      cardRole: 'badge',
      cell: (row) => (
        <Switch
          label={
            <>
              <span className="text-[12px] font-medium text-text-secondary md:sr-only">Active</span>
              <span className="sr-only"> {row.name}</span>
            </>
          }
          checked={row.active}
          disabled={isOffline || updateMutation.isPending}
          onCheckedChange={(checked) => {
            if (!checked) {
              setDeactivateTarget(row);
            } else {
              void handleSetActive(row, true);
            }
          }}
        />
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      align: 'right',
      cardRole: 'actions',
      cell: (row) => (
        <Button
          variant="secondary"
          size="sm"
          icon={<Pencil className="h-3.5 w-3.5" />}
          onClick={() => {
            setEditingUser(row);
            setDialogOpen(true);
          }}
        >
          Edit
        </Button>
      ),
    },
  ];

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            Users
          </h1>
          <p className="mt-0.5 text-[14px] text-text-secondary">
            Decide who can sign in, with which role, and in which branch.
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" />}
          disabled={isOffline}
          onClick={() => {
            setEditingUser(null);
            setDialogOpen(true);
          }}
        >
          Add user
        </Button>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
          <Select
            label="Branch"
            value={branchIdParam}
            options={branchFilterOptions}
            onChange={(val) => updateParam('branch_id', val)}
            wrapperClassName="w-full md:w-[220px]"
          />
          <Select
            label="Role"
            value={roleParam}
            options={ROLE_FILTER_OPTIONS}
            onChange={(val) => updateParam('role', val)}
            wrapperClassName="w-full md:w-[160px]"
          />
          <Select
            label="Status"
            value={activeParam}
            options={ACTIVE_FILTER_OPTIONS}
            onChange={(val) => updateParam('active', val)}
            wrapperClassName="w-full md:w-[160px]"
          />
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      </Card>

      {usersQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : usersQuery.isError ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          message="Could not load users."
          primaryAction={{ label: 'Try again', onClick: () => void usersQuery.refetch() }}
        />
      ) : (
        <DataTable
          aria-label="Users"
          columns={columns}
          rows={users}
          getRowId={(r) => String(r.id)}
          emptyState={
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              message="No users match these filters."
              primaryAction={hasFilters ? { label: 'Clear filters', onClick: clearFilters } : undefined}
            />
          }
        />
      )}

      <UserDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingUser={editingUser}
        branches={branches}
        existingUsers={users}
      />

      <ConfirmDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        title={deactivateTarget ? `Switch off ${deactivateTarget.name}?` : 'Switch off user?'}
        consequence={
          deactivateTarget
            ? `${deactivateTarget.name} will be signed out everywhere at once.`
            : ''
        }
        confirmLabel="Switch off"
        loading={updateMutation.isPending}
        onConfirm={() => {
          if (deactivateTarget) {
            void handleSetActive(deactivateTarget, false);
          }
        }}
      />
    </div>
  );
}
