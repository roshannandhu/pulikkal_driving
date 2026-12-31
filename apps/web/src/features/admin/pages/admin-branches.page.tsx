import { ApiError, type AdminBranch } from '@pulikkal/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, ExternalLink, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import {
  useAdminBranches,
  useAdminSenders,
  useCreateBranch,
  useUpdateBranch,
} from '../api';

// D-142: the school has two branches and that is all for now. Turn this on to bring the button back.
const SHOW_ADD_BRANCH: boolean = false;

const SLUG_RE = /^[a-z0-9-]{2,20}$/;
const PREFIX_RE = /^[A-Z][A-Z0-9]{1,3}$/;

function BranchNameInput({
  item,
  disabled,
  onSave,
}: {
  item: AdminBranch;
  disabled: boolean;
  onSave: (id: number, nextName: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(item.name);

  useEffect(() => {
    setDraft(item.name);
  }, [item.name]);

  async function commit() {
    const trimmed = draft.trim();
    if (trimmed === item.name) return;
    if (trimmed.length < 2 || trimmed.length > 80) {
      toast.error('Enter the branch name (2 to 80 characters).');
      setDraft(item.name);
      return;
    }
    const ok = await onSave(item.id, trimmed);
    if (!ok) {
      setDraft(item.name);
    }
  }

  return (
    <Input
      aria-label={`Branch name for ${item.slug}`}
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      wrapperClassName="w-full min-w-[140px] md:min-w-[200px]"
    />
  );
}

/**
 * SCR-ADMIN-BRANCHES (/admin/branches, docs/09 §5, P1-T17).
 * Super Admin only; no X-Branch header sent. A branch is switched off, never deleted.
 */
export function AdminBranchesPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isOffline = useIsOffline();

  const branchesQuery = useAdminBranches();
  const sendersQuery = useAdminSenders(false);
  const createMutation = useCreateBranch();
  const updateMutation = useUpdateBranch();

  const [addOpen, setAddOpen] = useState(false);
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [codePrefix, setCodePrefix] = useState('');
  const [dbBinding, setDbBinding] = useState('');
  const [r2Binding, setR2Binding] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const [deactivateTarget, setDeactivateTarget] = useState<AdminBranch | null>(null);

  const branches = branchesQuery.data?.items ?? [];
  const senders = sendersQuery.data?.items ?? [];

  const senderOptions = [
    { value: '', label: 'None' },
    ...senders.map((s) => ({ value: String(s.id), label: s.label })),
  ];

  function resetAddForm() {
    setSlug('');
    setName('');
    setCodePrefix('');
    setDbBinding('');
    setR2Binding('');
    setFieldErrors({});
    setFormError(null);
  }

  async function handleSaveName(id: number, nextName: string): Promise<boolean> {
    try {
      await updateMutation.mutateAsync({ id, body: { name: nextName } });
      toast.success('Saved.');
      return true;
    } catch {
      toast.error('Could not save branch name. Try again.');
      return false;
    }
  }

  async function handleSenderChange(item: AdminBranch, nextVal: string) {
    const nextId = nextVal ? Number(nextVal) : null;
    try {
      await updateMutation.mutateAsync({ id: item.id, body: { wa_sender_id: nextId } });
      if (nextId === null) {
        toast.success('WhatsApp number removed.');
      } else {
        const label = senders.find((s) => s.id === nextId)?.label ?? 'selected number';
        toast.success(`Messages for this branch now go from ${label}.`);
      }
    } catch {
      toast.error('Could not update WhatsApp number. Try again.');
    }
  }

  async function handleSetActive(item: AdminBranch, active: boolean) {
    try {
      await updateMutation.mutateAsync({ id: item.id, body: { active } });
      toast.success(active ? 'Branch switched on.' : 'Branch switched off.');
    } catch {
      toast.error('Could not update branch status. Try again.');
    } finally {
      setDeactivateTarget(null);
    }
  }

  function handleOpenBranch(targetSlug: string) {
    queryClient.clear();
    navigate(`/b/${targetSlug}`);
  }

  async function handleCreateSubmit() {
    const trimmedSlug = slug.trim().toLowerCase();
    const trimmedName = name.trim();
    const trimmedPrefix = codePrefix.trim().toUpperCase();
    const trimmedDb = dbBinding.trim();
    const trimmedR2 = r2Binding.trim();

    const errs: Record<string, string> = {};
    if (!SLUG_RE.test(trimmedSlug)) {
      errs.slug = 'Use 2 to 20 lower-case letters, digits or hyphens.';
    }
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      errs.name = 'Enter the branch name (2 to 80 characters).';
    }
    if (!PREFIX_RE.test(trimmedPrefix)) {
      errs.code_prefix = 'Use 2 to 4 capital letters.';
    }
    if (!trimmedDb) {
      errs.db_binding = 'Enter the database binding name.';
    }
    if (!trimmedR2) {
      errs.r2_binding = 'Enter the file store binding name.';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    try {
      await createMutation.mutateAsync({
        slug: trimmedSlug,
        name: trimmedName,
        code_prefix: trimmedPrefix,
        db_binding: trimmedDb,
        r2_binding: trimmedR2,
      });
      toast.success('Branch added.');
      setAddOpen(false);
      resetAddForm();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EXISTS') {
        const msg = 'That slug, prefix or binding is already used.';
        const apiFields = err.fields ?? {};
        const nextErrs: Record<string, string> = {};
        for (const key of Object.keys(apiFields)) {
          nextErrs[key] = msg;
        }
        if (Object.keys(nextErrs).length === 0) {
          nextErrs.slug = msg;
        }
        setFieldErrors(nextErrs);
      } else if (err instanceof ApiError && err.code === 'UNKNOWN_BINDING') {
        setFormError(
          'The server has no database or file store with that name. Add it to the Worker settings and deploy first (see 15).',
        );
      } else {
        setFormError('Could not add branch. Try again.');
      }
    }
  }

  const columns: DataTableColumn<AdminBranch>[] = [
    {
      id: 'name',
      header: 'Name',
      cardRole: 'title',
      cell: (row) => (
        <BranchNameInput
          item={row}
          disabled={isOffline || updateMutation.isPending}
          onSave={handleSaveName}
        />
      ),
    },
    {
      id: 'slug',
      header: 'Slug',
      cardRole: 'subtitle',
      cell: (row) => <span className="tabular font-mono text-[13px] text-text-secondary">{row.slug}</span>,
    },
    {
      id: 'code_prefix',
      header: 'Code prefix',
      cardRole: 'meta',
      hideBelow: 'xl',
      cell: (row) => <span className="tabular font-semibold">{row.code_prefix}</span>,
    },
    {
      id: 'db_binding',
      header: 'Database binding',
      cardRole: 'meta',
      hideBelow: '2xl',
      cell: (row) => (
        <span className="whitespace-nowrap font-mono text-[12px] text-text-secondary">
          {row.db_binding}
        </span>
      ),
    },
    {
      id: 'r2_binding',
      header: 'File binding',
      cardRole: 'meta',
      hideBelow: '2xl',
      cell: (row) => (
        <span className="whitespace-nowrap font-mono text-[12px] text-text-secondary">
          {row.r2_binding}
        </span>
      ),
    },
    {
      id: 'wa_sender_id',
      header: 'WhatsApp number',
      cardRole: 'meta',
      cell: (row) => (
        <Select
          aria-label={`WhatsApp number for ${row.name}`}
          value={row.wa_sender_id !== null ? String(row.wa_sender_id) : ''}
          options={senderOptions}
          disabled={isOffline || updateMutation.isPending}
          onChange={(val) => void handleSenderChange(row, val)}
          wrapperClassName="w-full min-w-[130px]"
        />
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
          icon={<ExternalLink className="h-3.5 w-3.5" />}
          onClick={() => handleOpenBranch(row.slug)}
        >
          Open
        </Button>
      ),
    },
  ];

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
            Branches
          </h1>
          <p className="mt-0.5 text-[14px] text-text-secondary">
            Manage branches, bindings, and which WhatsApp number each branch uses.
          </p>
        </div>
        {SHOW_ADD_BRANCH && (
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            disabled={isOffline}
            onClick={() => {
              resetAddForm();
              setAddOpen(true);
            }}
          >
            Add branch
          </Button>
        )}
      </div>

      {branchesQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : branchesQuery.isError ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          message="Could not load branches."
          primaryAction={{ label: 'Try again', onClick: () => void branchesQuery.refetch() }}
        />
      ) : (
        <DataTable
          aria-label="Branches"
          columns={columns}
          rows={branches}
          getRowId={(r) => String(r.id)}
        />
      )}

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) resetAddForm();
        }}
        title="Add branch"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              disabled={isOffline}
              onClick={() => void handleCreateSubmit()}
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
            void handleCreateSubmit();
          }}
        >
          {formError && (
            <p role="alert" className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text">
              {formError}
            </p>
          )}
          <Input
            label="Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            placeholder="Pulikkal Motor Driving School, Branch 3"
          />
          <Input
            label="Slug"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            error={fieldErrors.slug}
            placeholder="branch3"
            help="Lower-case letters, digits or hyphens."
          />
          <Input
            label="Code prefix"
            required
            value={codePrefix}
            onChange={(e) => setCodePrefix(e.target.value.toUpperCase())}
            error={fieldErrors.code_prefix}
            placeholder="PM3"
          />
          <Input
            label="Database binding"
            required
            value={dbBinding}
            onChange={(e) => setDbBinding(e.target.value)}
            error={fieldErrors.db_binding}
            placeholder="DB_BRANCH_3"
          />
          <Input
            label="File binding"
            required
            value={r2Binding}
            onChange={(e) => setR2Binding(e.target.value)}
            error={fieldErrors.r2_binding}
            placeholder="FILES_3"
          />
        </form>
      </Dialog>

      <ConfirmDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        title={deactivateTarget ? `Switch off ${deactivateTarget.name}?` : 'Switch off branch?'}
        consequence="Staff of this branch will not be able to sign in while it is switched off."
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
