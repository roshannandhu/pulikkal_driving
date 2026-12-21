import type { BranchRef, User } from '@pulikkal/shared';
import { Bell, Menu, Search } from 'lucide-react';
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
  onOpenCommandMenu?: () => void;
  alertsCount?: number;
  onOpenAlerts?: () => void;
}

/**
 * CMP-TopBar (docs/07 §5.6, docs/09 §4.3).
 */
export function TopBar({
  area,
  user,
  slug,
  branches,
  onOpenMenu,
  onOpenCommandMenu,
  alertsCount = 0,
  onOpenAlerts,
}: TopBarProps) {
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

        {/* Tablet/Desktop search trigger (branch area only, docs/09 §4.3) */}
        {area === 'branch' && onOpenCommandMenu && (
          <button
            type="button"
            data-testid="topbar-search-trigger"
            onClick={onOpenCommandMenu}
            className="focus-ring-on-dark hidden h-10 min-w-[220px] items-center justify-between gap-3 rounded-sm border border-white/20 bg-charcoal px-3 text-[13px] text-white/80 hover:border-white/40 hover:text-white md:inline-flex lg:min-w-[280px]"
          >
            <span className="flex items-center gap-2">
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Search students</span>
            </span>
            <kbd className="rounded border border-white/25 px-1.5 py-0.5 text-[11px] font-medium text-white/80">
              Ctrl K
            </kbd>
          </button>
        )}

        {/* Mock data badge (mock mode only, docs/17 §3) */}
        {LazyMockBadge && (
          <Suspense fallback={null}>
            <LazyMockBadge />
          </Suspense>
        )}
      </div>

      {/* Phone right group (< 768 px): search + alerts in branch area */}
      {area === 'branch' && (onOpenCommandMenu || onOpenAlerts) && (
        <div className="flex items-center gap-1 md:hidden">
          {onOpenCommandMenu && (
            <IconButton
              variant="dark"
              size="lg"
              aria-label="Search students"
              title="Search students"
              icon={<Search className="h-5 w-5" />}
              onClick={onOpenCommandMenu}
              className="focus-ring-on-dark"
            />
          )}
          {onOpenAlerts && (
            <button
              type="button"
              onClick={onOpenAlerts}
              className="focus-ring-on-dark relative inline-flex h-11 w-11 items-center justify-center rounded-sm text-white hover:bg-charcoal"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Alerts</span>
              {alertsCount > 0 && (
                <span className="tabular absolute right-1 top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-danger-text px-1 text-[11px] font-bold leading-[18px] text-white">
                  {alertsCount > 9 ? '9+' : alertsCount}
                </span>
              )}
            </button>
          )}
        </div>
      )}

      {/* Right group (>= 768 px) */}
      <div className="hidden items-center gap-3 md:flex">
        {onOpenAlerts && (
          <button
            type="button"
            onClick={onOpenAlerts}
            className="focus-ring-on-dark relative inline-flex h-10 w-10 items-center justify-center rounded-sm text-white hover:bg-charcoal"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Alerts</span>
            {alertsCount > 0 && (
              <span className="tabular absolute right-0.5 top-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-danger-text px-1 text-[11px] font-bold leading-[18px] text-white">
                {alertsCount > 9 ? '9+' : alertsCount}
              </span>
            )}
          </button>
        )}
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
