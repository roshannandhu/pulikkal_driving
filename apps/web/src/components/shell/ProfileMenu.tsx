import type { User } from '@pulikkal/shared';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { AtSign, KeyRound, LogOut } from 'lucide-react';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { Switch } from '../ui/Switch';
import { useLogout, useMe } from '../../features/auth/api';
import { PasswordDialog } from '../../features/auth/components/password.dialog';
import { UsernameDialog } from '../../features/auth/components/username.dialog';
import { ROLE_LABELS } from '../../features/auth/labels';
import { isAndroidApp } from '../../lib/android';

const isDevOrMock = import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock';

const ITEM_CLASS =
  'flex min-h-[40px] cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-[14px] text-text outline-none hover:bg-muted focus:bg-muted data-[disabled]:opacity-50';

const LazyDevMenuItem = isDevOrMock
  ? lazy(() => import('../../dev/dev-menu-item').then((m) => ({ default: m.DevMenuItem })))
  : null;

const LazyAndroidProfileMenuItems = lazy(() =>
  import('./AndroidProfileMenuItems').then((m) => ({ default: m.AndroidProfileMenuItems })),
);

export interface ProfileMenuProps {
  user: User;
  branchName?: string | null;
  trigger: ReactNode;
  align?: 'start' | 'end' | 'center';
  side?: 'top' | 'bottom' | 'left' | 'right';
  onAction?: () => void;
}

/**
 * Profile menu opened from TopBar avatar and Sidebar user block (docs/09 §4.3).
 * Includes Reduce animations switch, Password and User ID (D-115), Android-only Notifications &
 * Update items (D-127), dev-only Developer pages item, and Sign out.
 */
export function ProfileMenu({
  user,
  branchName,
  trigger,
  align = 'end',
  side = 'bottom',
  onAction,
}: ProfileMenuProps) {
  const { reduceMotion, setReduceMotion } = useReduceMotion();
  const logout = useLogout();
  const me = useMe().data;
  const [dialog, setDialog] = useState<'password' | 'username' | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const inAndroid = isAndroidApp();

  return (
    <>
    {/* Not modal: a modal menu locks the page's scroll, and after the page has been scrolled
        (for example after a save) the top bar moves and the menu opens above the screen (F14-FIX-04). */}
    <DropdownMenu.Root modal={false} open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          side={side}
          sideOffset={8}
          className="z-(--z-dropdown) w-[260px] rounded-md border border-border bg-surface p-1.5 shadow-lg outline-none"
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-[14px] font-semibold text-text">{user.name}</p>
            <p className="truncate text-[12px] text-text-muted">{user.email}</p>
            <p className="mt-1 text-[12px] text-text-secondary">
              {ROLE_LABELS[user.role]}
              {branchName ? ` · ${branchName}` : ''}
            </p>
          </div>

          <DropdownMenu.Separator className="my-1 h-px bg-border" />

          <DropdownMenu.Item
            onSelect={(e) => e.preventDefault()}
            className="flex min-h-[40px] items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-[14px] text-text outline-none hover:bg-muted focus:bg-muted"
          >
            <Switch
              checked={reduceMotion}
              onCheckedChange={setReduceMotion}
              label="Reduce animations"
              className="w-full justify-between"
            />
          </DropdownMenu.Item>

          {/* D-115: the person's own password and user ID. The menu's onAction is not called:
              it closes the phone drawer, which would unmount the dialog with it. */}
          <DropdownMenu.Item
            disabled={!me}
            onSelect={() => setDialog('password')}
            className={ITEM_CLASS}
          >
            <KeyRound className="h-4 w-4 text-text-muted" aria-hidden="true" />
            <span>Password</span>
          </DropdownMenu.Item>
          <DropdownMenu.Item
            disabled={!me}
            onSelect={() => setDialog('username')}
            className={ITEM_CLASS}
          >
            <AtSign className="h-4 w-4 text-text-muted" aria-hidden="true" />
            <span>User ID</span>
          </DropdownMenu.Item>

          {inAndroid && menuOpen && (
            <Suspense fallback={null}>
              <LazyAndroidProfileMenuItems menuOpen={menuOpen} />
            </Suspense>
          )}

          {LazyDevMenuItem && (
            <Suspense fallback={null}>
              <LazyDevMenuItem onNavigate={onAction} />
            </Suspense>
          )}

          <DropdownMenu.Separator className="my-1 h-px bg-border" />

          <DropdownMenu.Item
            disabled={logout.isPending}
            onSelect={() => {
              onAction?.();
              logout.mutate();
            }}
            className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-[14px] font-medium text-danger-text outline-none hover:bg-red-soft focus:bg-red-soft disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    <PasswordDialog
      open={dialog === 'password'}
      onOpenChange={(open) => setDialog(open ? 'password' : null)}
      hasPassword={me?.has_password ?? false}
    />
    <UsernameDialog
      open={dialog === 'username'}
      onOpenChange={(open) => setDialog(open ? 'username' : null)}
      username={me?.username ?? null}
    />
    </>
  );
}
