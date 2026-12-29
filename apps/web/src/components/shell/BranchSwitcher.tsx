import type { BranchRef } from '@pulikkal/shared';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router';
import { resetNavigationHistory } from '../../lib/back-navigation';
import { getBranchShortName } from '../../lib/branch-url';

export interface BranchSwitcherProps {
  area: 'admin' | 'branch';
  currentSlug?: string;
  branches: BranchRef[];
}

/**
 * CMP-BranchSwitcher (docs/07 §5.6, docs/09 §4.3).
 * Super Admin only. Always displays the active branch name (or "Owner view").
 * Clears query cache BEFORE navigating to the selected context.
 */
export function BranchSwitcher({ area, currentSlug, branches }: BranchSwitcherProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const currentBranch =
    area === 'branch' ? branches.find((b) => b.slug === currentSlug) : undefined;
  const triggerText =
    area === 'admin'
      ? 'Owner view'
      : `Viewing: ${currentBranch ? getBranchShortName(currentBranch) : currentSlug ?? ''}`;

  function handleSelect(target: string) {
    queryClient.clear();
    resetNavigationHistory();
    navigate(target);
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          data-testid="branch-switcher"
          aria-label={`Switch view. Currently ${triggerText}`}
          className="focus-ring-on-dark ui-transition-colors inline-flex h-11 max-w-[175px] items-center gap-1.5 rounded-full bg-surface px-3 text-[13px] font-semibold text-black hover:bg-muted md:h-9 md:max-w-[240px]"
        >
          <span className="truncate">{triggerText}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-(--z-dropdown) min-w-[210px] rounded-md border border-border bg-surface p-1.5 shadow-lg outline-none"
        >
          <DropdownMenu.Item
            onSelect={() => handleSelect('/admin')}
            className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-[14px] text-text outline-none hover:bg-muted focus:bg-muted"
          >
            <span>Owner view</span>
            {area === 'admin' && <Check className="h-4 w-4 text-red" aria-hidden="true" />}
          </DropdownMenu.Item>

          {branches.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}

          {branches.map((branch) => {
            const isSelected = area === 'branch' && branch.slug === currentSlug;
            return (
              <DropdownMenu.Item
                key={branch.id}
                onSelect={() => handleSelect(`/b/${branch.slug}`)}
                className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-[14px] text-text outline-none hover:bg-muted focus:bg-muted"
              >
                <span className="truncate">{getBranchShortName(branch)}</span>
                {isSelected && <Check className="h-4 w-4 text-red" aria-hidden="true" />}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
