import { ApiError, type Category, type TxnType } from '@pulikkal/shared';
import { ArrowDown, ArrowUp, Lock, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Drawer } from '../../../components/ui/Drawer';
import { IconButton } from '../../../components/ui/IconButton';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useCategories, useCreateCategory, useUpdateCategory } from '../api';

export interface CategoryDrawerProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface EditableCategoryRowProps {
  category: Category;
  canMoveUp: boolean;
  canMoveDown: boolean;
  disabled: boolean;
  onRename: (id: number, name: string) => Promise<void>;
  onToggleActive: (id: number, active: boolean) => Promise<void>;
  onMove: (direction: 'up' | 'down') => Promise<void>;
}

function EditableCategoryRow({
  category,
  canMoveUp,
  canMoveDown,
  disabled,
  onRename,
  onToggleActive,
  onMove,
}: EditableCategoryRowProps) {
  const [draft, setDraft] = useState(category.name);

  useEffect(() => {
    setDraft(category.name);
  }, [category.name]);

  if (category.system_key !== null) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-sm border border-border bg-muted/40 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
          <span className="text-[14px] font-medium text-text">{category.name}</span>
        </div>
        <span className="text-[12px] text-text-muted">System</span>
      </div>
    );
  }

  async function handleBlur() {
    const trimmed = draft.trim();
    if (trimmed === category.name) return;
    if (trimmed.length < 2 || trimmed.length > 40) {
      setDraft(category.name);
      toast.error('Enter a name (2 to 40 characters).');
      return;
    }
    try {
      await onRename(category.id, trimmed);
    } catch {
      setDraft(category.name);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-sm border border-border bg-surface px-2.5 py-2">
      <div className="min-w-[140px] flex-1">
        <Input
          aria-label={`Category name for ${category.name}`}
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void handleBlur()}
        />
      </div>
      <Switch
        label={<span className="sr-only">{`Active ${category.name}`}</span>}
        checked={category.active}
        disabled={disabled}
        onCheckedChange={(checked) => void onToggleActive(category.id, checked)}
      />
      <div className="flex items-center">
        <IconButton
          variant="ghost"
          size="sm"
          aria-label={`Move ${category.name} up`}
          title="Move up"
          disabled={disabled || !canMoveUp}
          icon={<ArrowUp className="h-4 w-4" />}
          onClick={() => void onMove('up')}
        />
        <IconButton
          variant="ghost"
          size="sm"
          aria-label={`Move ${category.name} down`}
          title="Move down"
          disabled={disabled || !canMoveDown}
          icon={<ArrowDown className="h-4 w-4" />}
          onClick={() => void onMove('down')}
        />
      </div>
    </div>
  );
}

/**
 * Expense & income category manager drawer (docs/09 SCR-MONEY, P6-T09 part 3).
 */
export function CategoryDrawer({ slug, open, onOpenChange }: CategoryDrawerProps) {
  const isOffline = useIsOffline();
  const categoriesQuery = useCategories(slug);
  const createMutation = useCreateCategory(slug);
  const updateMutation = useUpdateCategory(slug);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<TxnType>('expense');
  const [addError, setAddError] = useState<string | null>(null);

  const all = categoriesQuery.data?.items ?? [];
  const expenseList = all
    .filter((c) => c.type === 'expense')
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  const incomeList = all
    .filter((c) => c.type === 'income')
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  async function handleRename(id: number, name: string) {
    try {
      await updateMutation.mutateAsync({ id, body: { name } });
      toast.success('Saved.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EXISTS') {
        toast.error('A category with this name already exists.');
      } else {
        toast.error('Could not rename category.');
      }
      throw err;
    }
  }

  async function handleToggleActive(id: number, active: boolean) {
    try {
      await updateMutation.mutateAsync({ id, body: { active } });
    } catch {
      toast.error('Could not update category.');
    }
  }

  async function handleMove(list: Category[], idx: number, direction: 'up' | 'down') {
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    const current = list[idx];
    const target = list[swapIdx];
    if (!current || !target || target.system_key !== null) return;
    try {
      await updateMutation.mutateAsync({ id: current.id, body: { sort_order: target.sort_order } });
      await updateMutation.mutateAsync({ id: target.id, body: { sort_order: current.sort_order } });
    } catch {
      toast.error('Could not reorder category.');
    }
  }

  async function handleAdd() {
    const trimmed = newName.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setAddError('Enter a name (2 to 40 characters).');
      return;
    }
    setAddError(null);
    try {
      await createMutation.mutateAsync({ name: trimmed, type: newType });
      setNewName('');
      toast.success('Category added.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EXISTS') {
        setAddError('A category with this name already exists.');
      } else {
        setAddError('Could not add category. Try again.');
      }
    }
  }

  const busy = updateMutation.isPending || createMutation.isPending || isOffline;

  function renderSection(title: string, list: Category[]) {
    return (
      <section className="space-y-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-text-muted">
          {title}
        </h3>
        <div className="space-y-2">
          {list.map((cat, idx) => (
            <EditableCategoryRow
              key={cat.id}
              category={cat}
              canMoveUp={idx > 0 && list[idx - 1]?.system_key === null}
              canMoveDown={idx < list.length - 1 && list[idx + 1]?.system_key === null}
              disabled={busy}
              onRename={handleRename}
              onToggleActive={handleToggleActive}
              onMove={(dir) => handleMove(list, idx, dir)}
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Categories"
      description="System categories (Salary, Petrol) are locked."
    >
      <div className="space-y-6">
        <div className="space-y-3 rounded-sm border border-border bg-muted/30 p-3">
          <p className="text-[13px] font-semibold text-text">Add category</p>
          {addError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {addError}
            </div>
          )}
          <div className="space-y-2">
            <Input
              label="Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Refreshments"
            />
            <div className="flex items-end gap-2">
              <Select
                label="Type"
                value={newType}
                onChange={(v) => setNewType(v as TxnType)}
                options={[
                  { value: 'expense', label: 'Expense' },
                  { value: 'income', label: 'Income' },
                ]}
                wrapperClassName="flex-1"
              />
              <Button
                variant="primary"
                icon={<Plus className="h-4 w-4" />}
                loading={createMutation.isPending}
                disabled={isOffline}
                onClick={() => void handleAdd()}
              >
                Add
              </Button>
            </div>
          </div>
        </div>

        {renderSection('Expense', expenseList)}
        {renderSection('Income', incomeList)}
      </div>
    </Drawer>
  );
}
