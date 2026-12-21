import type { BranchRef, User } from '@pulikkal/shared';
import { Menu } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Avatar } from '../ui/Avatar';
import { IconButton } from '../ui/IconButton';
import { getBranchShortName } from '../../lib/branch-url';
import { BranchSwitcher } from './BranchSwitcher';
import { ProfileMenu } from './ProfileMenu';

const isMockMode = import.meta.env.VITE_API_MODE === 'mock';

const LazyMockBadge = isMockMode
  ? lazy(() => import('../../dev/mock-badge').then((m) => ({ default: m.MockBadge })))
  : null;

export interface TopBarProps {
  area: 'admin' | 'branch';
  user: User;
  slug?: string;
  branches: BranchRef[];
  onOpenMenu: () => void;
}

/**
 * CMP-TopBar (docs/07 §5.6, docs/09 §4.3).
 * Search box (CMP-CommandMenu) arrives in F08 and alerts bell (CMP-AlertsDrawer) in F12.
 */
export function TopBar({ area, user, slug, branches, onOpenMenu }: TopBarProps) {
  const isSuperAdmin = user.role === 'super_admin';
  const currentBranch =
    area === 'branch' ? branches.find((b) => b.slug === slug) : undefined;
  const branchShortName =
    area === 'admin'
      ? 'Owner'
      : currentBranch
        ? getBranchShortName(currentBranch)
        : slug ?? '';

  return (
    <header
      data-shell-chrome="true"
      className="sticky top-0 z-(--z-topbar) flex h-14 w-full shrink-0 items-center justify-between gap-2 bg-black px-3 text-white md:h-16 md:px-6"
    >
      {/* Left group */}
      <div className="flex min-w-0 items-center gap-2.5">
        {/* Tablet menu button (768–1023 px) */}
        <IconButton
          variant="dark"
          size="md"
          aria-label="Open navigation menu"
          title="Open navigation menu"
          icon={<Menu className="h-5 w-5" />}
          onClick={onOpenMenu}
          className="focus-ring-on-dark hidden md:inline-flex lg:hidden"
        />

        {/* Phone logo (< 768 px) */}
        <div className="flex min-w-0 items-center gap-2 md:hidden">
          <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full">
            <img
              src="/brand/logo-64.webp"
              alt="Pulikkal Motor Driving School"
              width={32}
              height={32}
              className="h-full w-full object-cover"
            />
          </div>
          {isSuperAdmin ? (
            <BranchSwitcher area={area} currentSlug={slug} branches={branches} />
          ) : (
            <span className="truncate font-display text-[17px] font-bold uppercase tracking-[0.03em] text-white">
              {branchShortName}
            </span>
          )}
        </div>

        {/* Mock data badge (mock mode only, docs/17 §3) */}
        {LazyMockBadge && (
          <Suspense fallback={null}>
            <LazyMockBadge />
          </Suspense>
        )}
      </div>

      {/* Right group (>= 768 px) */}
      <div className="hidden items-center gap-3 md:flex">
        {isSuperAdmin && (
          <BranchSwitcher area={area} currentSlug={slug} branches={branches} />
        )}

        <ProfileMenu
          user={user}
          branchName={area === 'branch' ? currentBranch?.name ?? slug : null}
          trigger={
            <button
              type="button"
              data-testid="topbar-avatar-button"
              className="focus-ring-on-dark inline-flex h-10 w-10 items-center justify-center rounded-full hover:opacity-90"
            >
              <span className="sr-only">Profile menu for </span>
              <Avatar
                name={user.name}
                src={user.picture_url}
                size={32}
                className="ring-1 ring-white/25"
              />
            </button>
          }
        />
      </div>
    </header>
  );
}
