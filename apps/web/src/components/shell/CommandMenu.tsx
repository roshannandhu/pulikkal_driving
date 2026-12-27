import * as DialogPrimitive from '@radix-ui/react-dialog';
import { formatPhoneDisplay, type Role, studentMarkVariant } from '@pulikkal/shared';
import { Command } from 'cmdk';
import { IndianRupee, Plus, Search, Wallet, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useStudentSearch } from '../../features/students/api';
import { useOverlayBackHandler } from '../../lib/back-navigation';
import { Badge } from '../ui/Badge';
import { CATEGORY_BADGE, STUDENT_FLAG_BADGE } from '../ui/badge-tones';
import { IconButton } from '../ui/IconButton';
import { LPlate } from '../ui/LPlate';

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  role: Role;
}

/**
 * CMP-CommandMenu (docs/07 §5.5, docs/09 §4.3).
 * Lazy-loaded inside AppShell so cmdk stays out of the initial bundle.
 */
export function CommandMenu({ open, onOpenChange, slug, role }: CommandMenuProps) {
  const navigate = useNavigate();
  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useOverlayBackHandler(open, () => onOpenChange(false));

  useEffect(() => {
    if (!open) {
      setRawQuery('');
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(rawQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [rawQuery, open]);

  const shouldSearch = debouncedQuery.length >= 2;
  const searchQuery = useStudentSearch(slug, shouldSearch ? debouncedQuery : '');
  const canUseShortcuts = role === 'super_admin' || role === 'staff';

  function handleSelectStudent(id: number) {
    onOpenChange(false);
    if (role === 'instructor') {
      navigate(`/b/${slug}/my-students?student=${id}`);
    } else if (role === 'super_admin' || role === 'staff') {
      navigate(`/b/${slug}/students/${id}`);
    }
  }

  function handleAddStudent() {
    onOpenChange(false);
    navigate(`/b/${slug}/students?new=1`);
  }

  function handleRecordPayment() {
    onOpenChange(false);
    navigate(`/b/${slug}/payments?pay=1`);
  }

  function handleAddExpense() {
    onOpenChange(false);
    navigate(`/b/${slug}/money?tab=expenses&new=1`);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-(--z-modal-backdrop) bg-black/50" />
        <DialogPrimitive.Content
          aria-label="Search students"
          className="fixed left-1/2 top-[12%] z-(--z-modal) w-[calc(100%-24px)] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-surface shadow-lg focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Search students</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search students by name, code or phone number, or jump to a shortcut.
          </DialogPrimitive.Description>

          <Command shouldFilter={false} className="flex flex-col">
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Search className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
              <Command.Input
                autoFocus
                value={rawQuery}
                onValueChange={setRawQuery}
                placeholder="Search students by name, code or phone…"
                className="h-12 flex-1 bg-transparent text-[15px] text-text placeholder:text-text-muted focus:outline-none"
              />
              <IconButton
                variant="ghost"
                size="sm"
                aria-label="Close search"
                title="Close search"
                icon={<X className="h-4 w-4" />}
                onClick={() => onOpenChange(false)}
              />
            </div>

            <Command.List className="max-h-[360px] overflow-y-auto p-2">
              {!shouldSearch && canUseShortcuts && (
                <Command.Group
                  heading="Shortcuts"
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.04em] [&_[cmdk-group-heading]]:text-text-muted"
                >
                  <Command.Item
                    value="shortcut-add-student"
                    onSelect={handleAddStudent}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-[14px] font-medium text-text outline-none data-[selected=true]:bg-muted"
                  >
                    <Plus className="h-4 w-4 text-red" aria-hidden="true" />
                    <span>Add student</span>
                  </Command.Item>
                  <Command.Item
                    value="shortcut-record-payment"
                    onSelect={handleRecordPayment}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-[14px] font-medium text-text outline-none data-[selected=true]:bg-muted"
                  >
                    <IndianRupee className="h-4 w-4 text-text-secondary" aria-hidden="true" />
                    <span>Record payment</span>
                  </Command.Item>
                  <Command.Item
                    value="shortcut-add-expense"
                    onSelect={handleAddExpense}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-[14px] font-medium text-text outline-none data-[selected=true]:bg-muted"
                  >
                    <Wallet className="h-4 w-4 text-text-secondary" aria-hidden="true" />
                    <span>Add expense</span>
                  </Command.Item>
                </Command.Group>
              )}

              {rawQuery.trim().length === 1 && (
                <p className="px-3 py-4 text-[13px] text-text-muted">
                  Type at least 2 characters to search.
                </p>
              )}

              {shouldSearch && searchQuery.isLoading && (
                <p className="px-3 py-4 text-[13px] text-text-muted">Searching…</p>
              )}

              {shouldSearch && searchQuery.isError && (
                <p role="alert" className="px-3 py-4 text-[13px] text-danger-text">
                  Search is not available right now.
                </p>
              )}

              {shouldSearch && !searchQuery.isLoading && !searchQuery.isError && (
                <>
                  {(searchQuery.data?.items.length ?? 0) === 0 ? (
                    <Command.Empty className="px-3 py-6 text-center text-[13px] text-text-muted">
                      No student found.
                    </Command.Empty>
                  ) : (
                    <Command.Group
                      heading="Students"
                      className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.04em] [&_[cmdk-group-heading]]:text-text-muted"
                    >
                      {searchQuery.data!.items.map((item) => {
                        const catBadge = CATEGORY_BADGE[item.category];
                        return (
                          <Command.Item
                            key={item.id}
                            value={`student-${item.id}-${item.name}-${item.code}`}
                            onSelect={() => handleSelectStudent(item.id)}
                            className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-sm px-2.5 py-2 text-left outline-none data-[selected=true]:bg-muted"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <LPlate size={20} variant={studentMarkVariant(item.category)} />
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-semibold text-text">
                                  {item.name}
                                </p>
                                <p className="tabular truncate text-[12px] text-text-muted">
                                  {item.code} · {formatPhoneDisplay(item.whatsapp)}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <Badge tone={catBadge.tone}>{catBadge.label}</Badge>
                              {item.past && (
                                <Badge tone={STUDENT_FLAG_BADGE.past.tone}>
                                  {STUDENT_FLAG_BADGE.past.label}
                                </Badge>
                              )}
                              {item.status === 'archived' && (
                                <Badge tone={STUDENT_FLAG_BADGE.archived.tone}>
                                  {STUDENT_FLAG_BADGE.archived.label}
                                </Badge>
                              )}
                            </div>
                          </Command.Item>
                        );
                      })}
                    </Command.Group>
                  )}
                </>
              )}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
