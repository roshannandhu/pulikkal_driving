import type { Role } from '@pulikkal/shared';
import * as m from 'motion/react-m';
import { Menu } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useReduceMotion } from '../motion/MotionProvider';
import { pressDown, spring } from '../motion/transitions';
import { cn } from '../ui/cn';
import { isAndroidApp, onAndroidEvent } from '../../lib/android';
import { getBottomNavItems, isNavItemActive } from './nav-config';

export interface BottomNavProps {
  area: 'admin' | 'branch';
  role: Role;
  slug?: string;
  onOpenMore: () => void;
}

/**
 * CMP-BottomNav (docs/07 §5.6, docs/09 §4.2).
 * Shown below 768 px; hidden while the virtual keyboard is open.
 * Sliding 3 px red top indicator (M-tab-underline) and M-press (0.96).
 */
export function BottomNav({ area, role, slug, onOpenMore }: BottomNavProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { reduceMotion } = useReduceMotion();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    // Under Android adjustResize + interactive-widget=resizes-content, visualViewport and innerHeight
    // shrink together (difference === 0), so listen ONLY to native Keyboard events on Android and
    // keep the visualViewport heuristic strictly for regular mobile browsers (D-127).
    if (isAndroidApp()) {
      return onAndroidEvent('keyboard_visibility', (payload) => {
        if (payload && typeof payload === 'object' && 'open' in payload) {
          setKeyboardOpen(Boolean((payload as { open?: unknown }).open));
        }
      });
    }
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const handleResize = () => {
      setKeyboardOpen(window.innerHeight - vv.height > 150);
    };
    vv.addEventListener('resize', handleResize);
    return () => vv.removeEventListener('resize', handleResize);
  }, []);

  if (keyboardOpen) return null;

  const items = getBottomNavItems({ area, role, slug });
  const allPaths = items.filter((i) => i.path).map((i) => i.path!);

  return (
    <nav
      aria-label="Bottom navigation"
      data-shell-chrome="true"
      data-testid="bottom-nav"
      className="fixed inset-x-0 bottom-0 z-(--z-bottomnav) flex items-stretch border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {items.map((item) => {
        const Icon = item.isMore ? Menu : item.icon;
        const active = item.path
          ? isNavItemActive(location.pathname, item.path, allPaths)
          : false;

        return (
          <m.button
            key={item.id}
            type="button"
            whileTap={reduceMotion ? undefined : { scale: 0.96, transition: pressDown }}
            onClick={() => {
              if (item.isMore) {
                onOpenMore();
              } else if (item.path) {
                navigate(item.path);
              }
            }}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex min-h-[64px] min-w-[64px] flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium leading-none',
              active ? 'font-semibold text-red' : 'text-text-muted hover:text-text',
            )}
          >
            {active &&
              (reduceMotion ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-red"
                />
              ) : (
                <m.span
                  layoutId="bottomnav-active-bar"
                  aria-hidden="true"
                  transition={spring}
                  className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-red"
                />
              ))}
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">{item.label}</span>
          </m.button>
        );
      })}
    </nav>
  );
}
