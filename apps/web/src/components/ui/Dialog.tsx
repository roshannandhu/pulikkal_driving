import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { dialogIn, dialogOut, MOTION_CONSTANTS, sheetIn, sheetOut } from '../motion/transitions';
import { cn } from './cn';
import { ConfirmDialog } from './ConfirmDialog';
import { IconButton } from './IconButton';
import { useIsPhone } from './use-is-phone';

export type DialogSize = 'sm' | 'md' | 'lg';

const sizeClassMap: Record<DialogSize, string> = {
  sm: 'max-w-[440px]',
  md: 'max-w-[640px]',
  lg: 'max-w-[820px]',
};

function isExternalOverlayTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '[data-sonner-toaster], [data-radix-popper-content-wrapper], [role="alertdialog"]',
    ),
  );
}

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: string;
  size?: DialogSize;
  /** When true, Esc / backdrop / close / Back prompts "Discard changes?" before closing. */
  dirty?: boolean;
  /** Footer slot (use ButtonGroup; on phones buttons stack with primary on top). */
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/**
 * CMP-Dialog (docs/07 §5.5).
 * Widths sm (440), md (640), lg (820). Below 768 px it renders as a bottom sheet with sticky
 * footer and phone Back-button support (no drag gesture). Focus is trapped and returned to opener.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  size = 'md',
  dirty = false,
  footer,
  children,
  className,
  bodyClassName,
}: DialogProps) {
  const isPhone = useIsPhone();
  const { reduceMotion } = useReduceMotion();
  const dialogKey = useId();
  const [discardOpen, setDiscardOpen] = useState(false);

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const pushedHistoryRef = useRef(false);
  const pushedHrefRef = useRef<string | null>(null);
  const closingViaPopRef = useRef(false);
  const pendingBackRef = useRef(false);

  // Remember the element that had focus before this controlled dialog opened.
  useEffect(() => {
    if (open && !wasOpenRef.current && typeof document !== 'undefined') {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    wasOpenRef.current = open;
  }, [open]);

  const requestClose = useCallback(() => {
    if (dirtyRef.current) {
      setDiscardOpen(true);
      return;
    }
    onOpenChangeRef.current(false);
  }, []);

  const confirmDiscard = useCallback(() => {
    setDiscardOpen(false);
    onOpenChangeRef.current(false);
  }, []);

  // Phone Back button support — uses queueMicrotask cleanup cancellation so React StrictMode's
  // synchronous mount -> cleanup -> remount reuses the single pushed entry without firing a stale popstate.
  useEffect(() => {
    if (!open || !isPhone || typeof window === 'undefined') return;
    pendingBackRef.current = false;

    if (!pushedHistoryRef.current) {
      const base =
        typeof window.history.state === 'object' && window.history.state !== null
          ? (window.history.state as Record<string, unknown>)
          : {};
      window.history.pushState({ ...base, pmDialogId: dialogKey }, '');
      pushedHistoryRef.current = true;
      pushedHrefRef.current = window.location.href;
      closingViaPopRef.current = false;
    }

    const handlePopState = () => {
      if (!pushedHistoryRef.current) return;
      if (window.history.state && window.history.state.pmDialogId === dialogKey) return;
      pushedHistoryRef.current = false;
      if (dirtyRef.current) {
        const base =
          typeof window.history.state === 'object' && window.history.state !== null
            ? (window.history.state as Record<string, unknown>)
            : {};
        window.history.pushState({ ...base, pmDialogId: dialogKey }, '');
        pushedHistoryRef.current = true;
        pushedHrefRef.current = window.location.href;
        setDiscardOpen(true);
      } else {
        pushedHrefRef.current = null;
        closingViaPopRef.current = true;
        onOpenChangeRef.current(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current && !closingViaPopRef.current) {
        pendingBackRef.current = true;
        queueMicrotask(() => {
          if (!pendingBackRef.current) return;
          pendingBackRef.current = false;
          const stillOnPushedHref =
            pushedHrefRef.current !== null && window.location.href === pushedHrefRef.current;
          if (
            pushedHistoryRef.current &&
            stillOnPushedHref &&
            window.history.state &&
            window.history.state.pmDialogId === dialogKey
          ) {
            pushedHistoryRef.current = false;
            pushedHrefRef.current = null;
            window.history.back();
          } else {
            pushedHistoryRef.current = false;
            pushedHrefRef.current = null;
          }
        });
      }
    };
  }, [open, isPhone, dialogKey]);

  useEffect(() => {
    if (!open) {
      setDiscardOpen(false);
    }
  }, [open]);

  const panelInitial = reduceMotion
    ? { opacity: 0 }
    : isPhone
      ? { opacity: 1, y: '100%' }
      : { opacity: 0, scale: 0.97, y: MOTION_CONSTANTS.dialogRisePx };

  const panelAnimate = reduceMotion
    ? { opacity: 1 }
    : isPhone
      ? { opacity: 1, y: 0 }
      : { opacity: 1, scale: 1, y: 0 };

  const panelExit = reduceMotion
    ? { opacity: 0 }
    : isPhone
      ? { opacity: 1, y: '100%' }
      : { opacity: 0, scale: 0.98 };

  const enterTransition = isPhone ? sheetIn : dialogIn;
  const exitTransition = isPhone ? sheetOut : dialogOut;

  return (
    <>
      <DialogPrimitive.Root
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            requestClose();
          } else {
            onOpenChangeRef.current(true);
          }
        }}
      >
        <AnimatePresence>
          {open && (
            <DialogPrimitive.Portal forceMount>
              <DialogPrimitive.Overlay forceMount asChild>
                <m.div
                  data-motion={isPhone ? 'M-sheet' : 'M-dialog'}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: enterTransition }}
                  exit={{ opacity: 0, transition: exitTransition }}
                  className="fixed inset-0 z-(--z-dialog) bg-backdrop backdrop-blur-[2px]"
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
                onEscapeKeyDown={(e) => {
                  if (dirtyRef.current) {
                    e.preventDefault();
                    setDiscardOpen(true);
                  }
                }}
                onPointerDownOutside={(e) => {
                  if (isExternalOverlayTarget(e.target)) {
                    e.preventDefault();
                    return;
                  }
                  if (dirtyRef.current) {
                    e.preventDefault();
                    setDiscardOpen(true);
                  }
                }}
                onInteractOutside={(e) => {
                  if (isExternalOverlayTarget(e.target) || dirtyRef.current) {
                    e.preventDefault();
                  }
                }}
              >
                <m.div
                  data-sheet={isPhone ? 'true' : undefined}
                  data-motion={isPhone ? 'M-sheet' : 'M-dialog'}
                  initial={panelInitial}
                  animate={{ ...panelAnimate, transition: enterTransition }}
                  exit={{ ...panelExit, transition: exitTransition }}
                  className={cn(
                    'fixed z-(--z-dialog) flex flex-col bg-surface shadow-lg outline-none',
                    isPhone
                      ? 'inset-x-0 bottom-0 max-h-[92dvh] w-full rounded-t-[18px] rounded-b-none'
                      : cn(
                          'left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 rounded-lg',
                          sizeClassMap[size],
                        ),
                    className,
                  )}
                >
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-[22px] py-[18px]">
                    <div className="min-w-0 flex-1">
                      <DialogPrimitive.Title className="line-clamp-2 break-words text-[17px] font-bold leading-[1.35] text-text">
                        {title}
                      </DialogPrimitive.Title>
                      <DialogPrimitive.Description
                        className={description ? 'mt-0.5 text-[13px] text-text-muted' : 'sr-only'}
                      >
                        {description ?? (typeof title === 'string' ? title : 'Dialog')}
                      </DialogPrimitive.Description>
                    </div>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      aria-label="Close"
                      title="Close"
                      icon={<X className="h-4 w-4" />}
                      onClick={requestClose}
                    />
                  </div>

                  <div
                    className={cn('min-h-0 flex-1 overflow-y-auto px-[22px] py-5', bodyClassName)}
                  >
                    {children}
                  </div>

                  {footer && (
                    <div
                      className={cn(
                        'flex shrink-0 gap-2 border-t border-border bg-subtle px-[22px] py-[14px]',
                        isPhone
                          ? 'flex-col-reverse pb-[max(14px,env(safe-area-inset-bottom))]'
                          : 'items-center justify-end rounded-b-lg',
                      )}
                    >
                      {footer}
                    </div>
                  )}
                </m.div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          )}
        </AnimatePresence>
      </DialogPrimitive.Root>

      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Discard changes?"
        consequence="Your unsaved changes will be lost."
        cancelLabel="Go back"
        confirmLabel="Discard"
        confirmVariant="danger-outline"
        onConfirm={confirmDiscard}
      />
    </>
  );
}
