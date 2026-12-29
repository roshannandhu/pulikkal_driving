import type { BranchRef, User } from '@pulikkal/shared';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { ChevronUp, Plus, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { useReduceMotion } from '../motion/MotionProvider';
import { drawerIn, drawerOut } from '../motion/transitions';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { IconButton } from '../ui/IconButton';
import { LaneDivider } from '../ui/LaneDivider';
import { resetNavigationHistory, useOverlayBackHandler } from '../../lib/back-navigation';
import { getBranchShortName } from '../../lib/branch-url';
import { ROLE_LABELS } from '../../features/auth/labels';
import { getSidebarSections, isNavItemActive } from './nav-config';
import { ProfileMenu } from './ProfileMenu';

export interface SidebarProps {
  area: 'admin' | 'branch';
  user: User;
  slug?: string;
  branches: BranchRef[];
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

function SidebarContent({
  area,
  user,
  slug,
  branches,
  onNavigate,
  showCloseButton,
  onClose,
}: {
  area: 'admin' | 'branch';
  user: User;
  slug?: string;
  branches: BranchRef[];
  onNavigate?: () => void;
  showCloseButton?: boolean;
  onClose?: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const currentBranch =
    area === 'branch' ? branches.find((b) => b.slug === slug) : undefined;
  const branchShortName =
    area === 'admin'
      ? 'Owner view'
      : currentBranch
        ? getBranchShortName(currentBranch)
        : slug ?? '';

  const sections = getSidebarSections({ area, role: user.role, slug, branches });
  const allPaths = sections.flatMap((s) => s.items.map((i) => i.path));
  const showAddStudent = area === 'branch' && (user.role === 'super_admin' || user.role === 'staff');

  function handleNavClick(path: string, clearsCache?: boolean) {
    if (clearsCache) {
      queryClient.clear();
      resetNavigationHistory();
    }
    onNavigate?.();
    navigate(path);
  }

  return (
    <div className="flex h-full w-full flex-col bg-black text-white">
      {/* Brand header */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
            <img
              src="/brand/logo-64.webp"
              alt="Pulikkal Motor Driving School"
              width={40}
              height={40}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-[17px] font-bold uppercase leading-[1.1] tracking-[0.04em] text-white">
              PULIKKAL MOTOR
            </p>
            <p className="truncate text-[12px] text-text-subtle">{branchShortName}</p>
          </div>
        </div>
        {showCloseButton && (
          <IconButton
            variant="dark"
            size="sm"
            aria-label="Close navigation"
            title="Close navigation"
            icon={<X className="h-4 w-4" />}
            onClick={onClose}
            className="focus-ring-on-dark"
          />
        )}
      </div>

      {/* Primary CTA inside a branch for SA and ST */}
      {showAddStudent && (
        <div className="shrink-0 px-4 pb-3">
          <Button
            variant="primary"
            fullWidth
            icon={<Plus className="h-4 w-4" />}
            onClick={() => handleNavClick(`/b/${slug}/students?new=1`)}
            className="focus-ring-on-dark"
          >
            Add student
          </Button>
        </div>
      )}

      {/* Navigation sections */}
      <nav
        aria-label="Main navigation"
        className="min-h-0 flex-1 overflow-y-auto px-3 pb-4"
      >
        {sections.map((section, sectionIdx) => (
          <div key={section.id}>
            {sectionIdx > 0 && <LaneDivider onDark className="my-2.5 px-1" />}
            {section.label && (
              <p className="mb-1 px-2.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-text-subtle">
                {section.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(location.pathname, item.path, allPaths);
                return (
                  <li key={item.id}>
                    <a
                      href={item.path}
                      aria-current={active ? 'page' : undefined}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                          return;
                        }
                        e.preventDefault();
                        handleNavClick(item.path, item.clearsCache);
                      }}
                      className={cn(
                        'focus-ring-on-dark ui-transition-colors relative flex min-h-[40px] items-center gap-2.5 rounded-sm px-2.5 py-2 text-[14px] font-medium',
                        active
                          ? 'bg-charcoal font-semibold text-white'
                          : 'text-text-on-black hover:bg-charcoal hover:text-white',
                      )}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-red"
                        />
                      )}
                      <Icon
                        className={cn('h-[18px] w-[18px] shrink-0', active && 'text-red')}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Foot user block opening profile menu */}
      <div className="shrink-0 border-t border-white/10 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <ProfileMenu
          user={user}
          branchName={area === 'branch' ? currentBranch?.name ?? slug : null}
          side="top"
          align="start"
          onAction={onNavigate}
          trigger={
            <button
              type="button"
              data-testid="sidebar-user-button"
              className="focus-ring-on-dark ui-transition-colors flex min-h-[44px] w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left hover:bg-charcoal"
            >
              <Avatar name={user.name} src={user.picture_url} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
                <p className="truncate text-[11px] text-text-subtle">{ROLE_LABELS[user.role]}</p>
              </div>
              <ChevronUp className="h-4 w-4 shrink-0 text-text-subtle" aria-hidden="true" />
            </button>
          }
        />
      </div>
    </div>
  );
}

/**
 * CMP-Sidebar (docs/07 §5.6, docs/09 §4.1).
 * Fixed 256 px black left rail at >= 1024 px; focus-trapped left drawer below 1024 px.
 */
export function Sidebar({
  area,
  user,
  slug,
  branches,
  mobileOpen,
  onMobileOpenChange,
}: SidebarProps) {
  const { reduceMotion } = useReduceMotion();
  useOverlayBackHandler(mobileOpen, () => onMobileOpenChange(false));

  return (
    <>
      {/* Fixed desktop sidebar (>= 1024 px) */}
      <aside
        data-shell-chrome="true"
        data-testid="desktop-sidebar"
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-(--z-sidebar) lg:flex lg:w-[var(--sidebar-w)] lg:flex-col"
      >
        <SidebarContent area={area} user={user} slug={slug} branches={branches} />
      </aside>

      {/* Drawer sidebar (< 1024 px) */}
      <DialogPrimitive.Root open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <AnimatePresence>
          {mobileOpen && (
            <DialogPrimitive.Portal forceMount>
              <DialogPrimitive.Overlay forceMount asChild>
                <m.div
                  data-motion="M-drawer"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: drawerIn }}
                  exit={{ opacity: 0, transition: drawerOut }}
                  className="fixed inset-0 z-(--z-sidebar-backdrop) bg-backdrop-light lg:hidden"
                />
              </DialogPrimitive.Overlay>
              <DialogPrimitive.Content forceMount asChild>
                <m.aside
                  data-motion="M-drawer"
                  data-shell-chrome="true"
                  data-testid="drawer-sidebar"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 1, x: '-100%' }}
                  animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 1, x: '-100%' }}
                  transition={drawerIn}
                  className="fixed inset-y-0 left-0 z-(--z-sidebar) flex w-[min(280px,85vw)] flex-col shadow-lg outline-none lg:hidden"
                >
                  <DialogPrimitive.Title className="sr-only">Navigation menu</DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">
                    Main navigation links for Pulikkal Motor Driving School
                  </DialogPrimitive.Description>
                  <SidebarContent
                    area={area}
                    user={user}
                    slug={slug}
                    branches={branches}
                    showCloseButton
                    onClose={() => onMobileOpenChange(false)}
                    onNavigate={() => onMobileOpenChange(false)}
                  />
                </m.aside>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          )}
        </AnimatePresence>
      </DialogPrimitive.Root>
    </>
  );
}
