import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ArrowDown, ArrowUp, MoreVertical } from 'lucide-react';
import { type ReactNode } from 'react';
import { Button, type ButtonVariant } from './Button';
import { Checkbox } from './Checkbox';
import { cn } from './cn';
import { IconButton } from './IconButton';
import { useIsPhone } from './use-is-phone';

export type DataTableCardRole =
  | 'title'
  | 'subtitle'
  | 'meta'
  | 'value'
  | 'badge'
  | 'actions'
  | 'hidden';

export interface DataTableColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: string;
  sortable?: boolean;
  cardRole: DataTableCardRole;
  /** Table only: the column is left out below this width so the actions stay in view (phone cards are not affected). */
  hideBelow?: 'lg' | 'xl' | '2xl';
}

function hideBelowClass(col: { hideBelow?: 'lg' | 'xl' | '2xl' }): string | undefined {
  if (col.hideBelow === '2xl') return 'hidden 2xl:table-cell';
  if (col.hideBelow === 'xl') return 'hidden xl:table-cell';
  if (col.hideBelow === 'lg') return 'hidden lg:table-cell';
  return undefined;
}

export interface DataTableRowAction {
  id: string;
  label: string;
  onClick: () => void;
  variant?: ButtonVariant;
  icon?: ReactNode;
  iconOnly?: boolean;
  disabled?: boolean;
  title?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Default becomes cards below 768 px; `scroll` keeps table columns with sticky first col (reports only). */
  variant?: 'default' | 'scroll';
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => DataTableRowAction[];
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (columnId: string) => void;
  selectable?: boolean;
  selectedIds?: Set<string>;
  onSelectionChange?: (next: Set<string>) => void;
  maxSelection?: number;
  bulkActions?: ReactNode;
  emptyState?: ReactNode;
  /** Class applied to a row (e.g. muted cancelled row). */
  getRowClassName?: (row: T) => string | undefined;
  /** Aria label for the table / card list. */
  'aria-label'?: string;
  className?: string;
}

function RowActionsCell({ actions }: { actions: DataTableRowAction[] }) {
  if (actions.length === 0) return null;
  const visible = actions.slice(0, 2);
  const overflow = actions.slice(2);

  return (
    <div
      className="flex items-center justify-end gap-1 md:gap-1.5"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {visible.map((act) =>
        act.iconOnly && act.icon ? (
          <IconButton
            key={act.id}
            variant="ghost"
            size="sm"
            disabled={act.disabled}
            aria-label={act.title ?? act.label}
            title={act.title ?? act.label}
            icon={act.icon}
            onClick={act.onClick}
          />
        ) : (
          <Button
            key={act.id}
            variant={act.variant ?? 'ghost'}
            size="sm"
            compactOnPhone
            icon={act.icon}
            disabled={act.disabled}
            title={act.title}
            onClick={act.onClick}
          >
            {act.label}
          </Button>
        ),
      )}
      {overflow.length > 0 && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <IconButton
              variant="ghost"
              size="sm"
              aria-label="More actions"
              title="More actions"
              icon={<MoreVertical className="h-4 w-4" />}
            />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={4}
              className="z-(--z-dropdown) min-w-[168px] rounded-sm border border-border bg-surface p-1 shadow-sm"
            >
              {overflow.map((act) => (
                <DropdownMenu.Item
                  key={act.id}
                  disabled={act.disabled}
                  onSelect={act.onClick}
                  className={cn(
                    'flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]',
                    act.variant === 'danger-outline' ? 'text-danger-text' : 'text-text',
                  )}
                >
                  {act.icon && (
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true">
                      {act.icon}
                    </span>
                  )}
                  <span>{act.label}</span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </div>
  );
}

/**
 * CMP-DataTable (docs/07 §5.4 & §7).
 * Sticky header, real `<th scope="col">`, row actions (2 visible + overflow menu),
 * optional selection with bottom action bar, and automatic card layout below 768 px
 * (unless `variant="scroll"`, used for report tables).
 */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  variant = 'default',
  onRowClick,
  rowActions,
  sortBy,
  sortDir = 'asc',
  onSortChange,
  selectable = false,
  selectedIds,
  onSelectionChange,
  maxSelection = 200,
  bulkActions,
  emptyState,
  getRowClassName,
  'aria-label': ariaLabel,
  className,
}: DataTableProps<T>) {
  const isPhone = useIsPhone();
  const renderCards = isPhone && variant !== 'scroll';
  const hasSelection = selectable && selectedIds !== undefined && onSelectionChange !== undefined;

  const selectedCount = selectedIds?.size ?? 0;
  const allLoadedSelected =
    hasSelection && rows.length > 0 && rows.every((r) => selectedIds.has(getRowId(r)));

  function toggleOne(id: string, checked: boolean) {
    if (!hasSelection) return;
    const next = new Set(selectedIds);
    if (checked) {
      if (next.size >= maxSelection) return;
      next.add(id);
    } else {
      next.delete(id);
    }
    onSelectionChange(next);
  }

  function toggleAll(checked: boolean) {
    if (!hasSelection) return;
    if (!checked) {
      const next = new Set(selectedIds);
      for (const r of rows) next.delete(getRowId(r));
      onSelectionChange(next);
      return;
    }
    const next = new Set(selectedIds);
    for (const r of rows) {
      if (next.size >= maxSelection) break;
      next.add(getRowId(r));
    }
    onSelectionChange(next);
  }

  if (rows.length === 0 && emptyState) {
    return <div className={className}>{emptyState}</div>;
  }

  const selectionBar = hasSelection && selectedCount > 0 && (
    <div
      role="region"
      aria-label="Selection actions"
      className="fixed inset-x-0 bottom-[calc(var(--bottomnav-h)+env(safe-area-inset-bottom)+8px)] z-(--z-topbar) mx-auto flex max-w-[calc(100%-24px)] flex-wrap items-center justify-between gap-3 rounded-md bg-black px-4 py-3 text-white shadow-lg md:bottom-4 md:max-w-[720px] lg:left-[var(--sidebar-w)] lg:max-w-[calc(100%-var(--sidebar-w)-32px)]"
    >
      <div className="flex items-center gap-3">
        <span className="tabular text-[14px] font-semibold">{selectedCount} selected</span>
        <Button
          variant="ghost"
          size="sm"
          className="focus-ring-on-dark text-text-on-black hover:bg-charcoal hover:text-white"
          onClick={() => onSelectionChange(new Set())}
        >
          Clear
        </Button>
      </div>
      {bulkActions && <div className="flex flex-wrap items-center gap-2">{bulkActions}</div>}
    </div>
  );

  if (renderCards) {
    const titleCols = columns.filter((c) => c.cardRole === 'title');
    const subtitleCols = columns.filter((c) => c.cardRole === 'subtitle');
    const metaCols = columns.filter((c) => c.cardRole === 'meta');
    const valueCols = columns.filter((c) => c.cardRole === 'value');
    const badgeCols = columns.filter((c) => c.cardRole === 'badge');
    const actionCols = columns.filter((c) => c.cardRole === 'actions');

    return (
      <div className={cn(selectedCount > 0 && 'pb-72', className)}>
        {hasSelection && rows.length > 0 && (
          <div className="mb-2 flex items-center justify-between px-1">
            <Checkbox
              label={`Select all loaded (${rows.length})`}
              checked={allLoadedSelected}
              onCheckedChange={toggleAll}
            />
          </div>
        )}
        <div role="list" aria-label={ariaLabel} className="space-y-2">
          {rows.map((row) => {
            const id = getRowId(row);
            const checked = hasSelection && selectedIds.has(id);
            const actions = rowActions ? rowActions(row) : [];
            const rowCls = getRowClassName?.(row);

            return (
              <div
                key={id}
                role="listitem"
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                className={cn(
                  'rounded-md border border-border bg-surface px-4 py-[14px] shadow-xs',
                  onRowClick && 'cursor-pointer active:bg-subtle',
                  checked && 'border-black',
                  rowCls,
                )}
              >
                <div className="flex items-start gap-2.5">
                  {hasSelection && (
                    <div
                      className="pt-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        label={<span className="sr-only">Select row {id}</span>}
                        checked={checked}
                        onCheckedChange={(c) => toggleOne(id, c)}
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1.5">
                      <div className="min-w-[120px] flex-1">
                        {titleCols.map((c) => (
                          <div
                            key={c.id}
                            className="break-words text-[14px] font-semibold leading-[1.35] text-text"
                          >
                            {c.cell(row)}
                          </div>
                        ))}
                        {subtitleCols.map((c) => (
                          <div
                            key={c.id}
                            className="mt-0.5 break-words text-[12px] leading-[1.4] text-text-muted"
                          >
                            {c.cell(row)}
                          </div>
                        ))}
                      </div>
                      {valueCols.length > 0 && (
                        <div className="ml-auto shrink-0 text-right">
                          {valueCols.map((c) => (
                            <div
                              key={c.id}
                              className="tabular whitespace-nowrap text-[16px] font-bold leading-[1.2] text-text"
                            >
                              {c.cell(row)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {metaCols.length > 0 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] leading-[1.4] text-text-secondary">
                        {metaCols.map((c) => (
                          <div key={c.id} className="min-w-0 break-words">
                            {c.cell(row)}
                          </div>
                        ))}
                      </div>
                    )}

                    {badgeCols.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {badgeCols.map((c) => (
                          <div key={c.id}>{c.cell(row)}</div>
                        ))}
                      </div>
                    )}

                    {(actionCols.length > 0 || actions.length > 0) && (
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2.5 mt-2">
                        {actionCols.map((c) => (
                          <div key={c.id}>{c.cell(row)}</div>
                        ))}
                        {actions.length > 0 && <RowActionsCell actions={actions} />}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {selectionBar}
      </div>
    );
  }

  return (
    <div className={cn(selectedCount > 0 && 'pb-20', className)}>
      <div
        tabIndex={variant === 'scroll' ? 0 : undefined}
        role={variant === 'scroll' ? 'region' : undefined}
        aria-label={variant === 'scroll' ? (ariaLabel ?? 'Table') : undefined}
        className="relative overflow-x-auto rounded-md border border-border bg-surface shadow-xs"
      >
        <table aria-label={ariaLabel} className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-20 bg-subtle">
            <tr className="border-b border-border">
              {hasSelection && (
                <th scope="col" className="w-9 px-2 py-3">
                  <Checkbox
                    label={<span className="sr-only">Select all loaded rows</span>}
                    checked={allLoadedSelected}
                    onCheckedChange={toggleAll}
                  />
                </th>
              )}
              {columns.map((col, idx) => {
                const isStickyFirst = variant === 'scroll' && idx === 0;
                const isSorted = sortBy === col.id;
                const ariaSort =
                  col.sortable && onSortChange
                    ? isSorted
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                    : undefined;
                return (
                  <th
                    key={col.id}
                    scope="col"
                    aria-sort={ariaSort}
                    style={col.width ? { width: col.width } : undefined}
                    className={cn(
                      'whitespace-nowrap px-2 py-3 text-[12px] font-bold uppercase leading-[1.3] tracking-[0.04em] text-text-muted 2xl:px-3',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      isStickyFirst && 'sticky left-0 z-30 bg-subtle',
                      hideBelowClass(col),
                    )}
                  >
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(col.id)}
                        className={cn(
                          'inline-flex items-center gap-1 uppercase hover:text-text',
                          col.align === 'right' && 'flex-row-reverse',
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          ))}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {rowActions && (
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3 text-right text-[12px] font-bold uppercase leading-[1.3] tracking-[0.04em] text-text-muted 2xl:px-3"
                >
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const id = getRowId(row);
              const checked = hasSelection && selectedIds.has(id);
              const actions = rowActions ? rowActions(row) : [];
              const rowCls = getRowClassName?.(row);

              return (
                <tr
                  key={id}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    'ui-transition-colors h-12 bg-surface hover:bg-row-hover',
                    onRowClick && 'cursor-pointer',
                    checked && 'bg-subtle',
                    rowCls,
                  )}
                >
                  {hasSelection && (
                    <td
                      className="px-2 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        label={<span className="sr-only">Select row {id}</span>}
                        checked={checked}
                        onCheckedChange={(c) => toggleOne(id, c)}
                      />
                    </td>
                  )}
                  {columns.map((col, idx) => {
                    const isStickyFirst = variant === 'scroll' && idx === 0;
                    return (
                      <td
                        key={col.id}
                        className={cn(
                          'px-2 py-3 text-[14px] leading-[1.4] text-text 2xl:px-3',
                          col.align === 'right' && 'tabular text-right',
                          col.align === 'center' && 'text-center',
                          isStickyFirst && 'sticky left-0 z-10 bg-inherit font-medium',
                          hideBelowClass(col),
                        )}
                      >
                        {col.cell(row)}
                      </td>
                    );
                  })}
                  {rowActions && (
                    <td className="px-2 py-3 text-right 2xl:px-3">
                      <RowActionsCell actions={actions} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {selectionBar}
    </div>
  );
}
