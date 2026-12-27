import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useOverlayBackHandler } from '../../lib/back-navigation';
import { useReduceMotion } from '../motion/MotionProvider';
import { drawerIn, drawerOut } from '../motion/transitions';
import { cn } from './cn';
import { IconButton } from './IconButton';

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: string;
  side?: 'right' | 'left';
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/**
 * CMP-Drawer (docs/07 §5.5, docs/08 M-drawer).
 * Slides from the right (390 px desktop, full width phone) or left (sidebar drawer).
 * Backdrop uses `colors.backdropLight`; layer 75.
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  side = 'right',
  footer,
  children,
  className,
  bodyClassName,
}: DrawerProps) {
  const { reduceMotion } = useReduceMotion();
  const isLeft = side === 'left';
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current && typeof document !== 'undefined') {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    wasOpenRef.current = open;
  }, [open]);

  useOverlayBackHandler(open, () => onOpenChange(false));

  const initial = reduceMotion
    ? { opacity: 0 }
    : { opacity: 1, x: isLeft ? '-100%' : '100%' };
  const animate = reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 };
  const exit = reduceMotion ? { opacity: 0 } : { opacity: 1, x: isLeft ? '-100%' : '100%' };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay forceMount asChild>
              <m.div
                data-motion="M-drawer"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: drawerIn }}
                exit={{ opacity: 0, transition: drawerOut }}
                className="fixed inset-0 z-(--z-drawer-backdrop) bg-backdrop-light"
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
              forceMount
              asChild
              onCloseAutoFocus={(e) => {
                if (openerRef.current && openerRef.current.isConnected) {
                  e.preventDefault();
                  openerRef.current.focus();
                }
              }}
            >
              <m.div
                data-motion="M-drawer"
                initial={initial}
                animate={{ ...animate, transition: drawerIn }}
                exit={{ ...exit, transition: drawerOut }}
                className={cn(
                  'fixed inset-y-0 z-(--z-drawer) flex w-full flex-col bg-surface shadow-lg outline-none md:w-[390px]',
                  isLeft ? 'left-0' : 'right-0',
                  className,
                )}
              >
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <DialogPrimitive.Title className="truncate text-[17px] font-bold leading-[1.35] text-text">
                      {title}
                    </DialogPrimitive.Title>
                    <DialogPrimitive.Description
                      className={description ? 'mt-0.5 text-[13px] text-text-muted' : 'sr-only'}
                    >
                      {description ?? (typeof title === 'string' ? title : 'Panel')}
                    </DialogPrimitive.Description>
                  </div>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    aria-label="Close"
                    title="Close"
                    icon={<X className="h-4 w-4" />}
                    onClick={() => onOpenChange(false)}
                  />
                </div>
                <div
                  className={cn(
                    'min-h-0 flex-1 overflow-y-auto px-5 py-4',
                    !footer && 'pb-[max(16px,env(safe-area-inset-bottom))]',
                    bodyClassName,
                  )}
                >
                  {children}
                </div>
                {footer && (
                  <div className="shrink-0 border-t border-border bg-subtle px-5 py-3.5 pb-[max(14px,env(safe-area-inset-bottom))]">
                    {footer}
                  </div>
                )}
              </m.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
