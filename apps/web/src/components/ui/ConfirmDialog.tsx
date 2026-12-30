import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useOverlayBackHandler } from '../../lib/back-navigation';
import { useReduceMotion } from '../motion/MotionProvider';
import { dialogIn, dialogOut, MOTION_CONSTANTS, sheetIn, sheetOut } from '../motion/transitions';
import { Button, ButtonGroup, type ButtonVariant } from './Button';
import { cn } from './cn';
import { Textarea } from './Textarea';
import { useIsPhone } from './use-is-phone';

export interface SoftRuleItem {
  code: string;
  message: string;
}

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  consequence?: ReactNode;
  confirmLabel?: string;
  confirmVariant?: ButtonVariant;
  cancelLabel?: string;
  loading?: boolean;
  /** Require a 5–200 char reason (BR-GEN-05). */
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  /** Soft-rule confirmations (BR-GEN-04). When set, defaults title="Please confirm" and confirmLabel="Continue anyway". */
  softRules?: SoftRuleItem[];
  onConfirm: (reason?: string) => void;
}

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Where focus goes when the confirm closes (docs/07 §5.5, T-UI-09, D-139): the control that opened it, or,
 * when that control is gone (an Approve whose row left the list), the next control after it on the page.
 */
function collectReturnTargets(): HTMLElement[] {
  const opener = document.activeElement;
  if (!(opener instanceof HTMLElement) || opener === document.body) return [];
  const tabbables = Array.from(document.querySelectorAll<HTMLElement>(TABBABLE));
  const at = tabbables.indexOf(opener);
  return [opener, ...(at >= 0 ? tabbables.slice(at + 1, at + 13) : [])];
}

/**
 * CMP-ConfirmDialog (docs/07 §5.5).
 * Width `sm` (440 px) on tablet/desktop, bottom sheet on phones, layer 95.
 * Dismiss button reads "Go back", never "Cancel". Supports reason (5–200 chars) and soft rules.
 * Focus moves to the dismiss button when it opens, stays inside, and goes back to the opener on close
 * (D-139): Enter can never act on the page behind.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  consequence,
  confirmLabel,
  confirmVariant = 'primary',
  cancelLabel = 'Go back',
  loading = false,
  requireReason = false,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter the reason (5 to 200 characters)',
  softRules,
  onConfirm,
}: ConfirmDialogProps) {
  const isPhone = useIsPhone();
  const { reduceMotion } = useReduceMotion();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // The opener is read while rendering the open, before focus moves into the dialog.
  const wasOpen = useRef(false);
  const returnTargets = useRef<HTMLElement[]>([]);
  if (open !== wasOpen.current) {
    wasOpen.current = open;
    if (open && typeof document !== 'undefined') returnTargets.current = collectReturnTargets();
  }

  useEffect(() => {
    if (!open) {
      setReason('');
      setReasonError(undefined);
    }
  }, [open]);

  useOverlayBackHandler(open, () => {
    if (!loading) onOpenChange(false);
  });

  const isSoftRule = Boolean(softRules && softRules.length > 0);
  const resolvedTitle = title ?? (isSoftRule ? 'Please confirm' : 'Are you sure?');
  const resolvedConfirmLabel = confirmLabel ?? (isSoftRule ? 'Continue anyway' : 'Confirm');

  function handleConfirmClick() {
    if (loading) return;
    if (requireReason) {
      const trimmed = reason.trim();
      if (trimmed.length < 5 || trimmed.length > 200) {
        setReasonError('Enter a reason between 5 and 200 characters.');
        textareaRef.current?.focus();
        return;
      }
      setReasonError(undefined);
      onConfirm(trimmed);
      return;
    }
    onConfirm();
  }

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
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <AlertDialog.Portal forceMount>
            <AlertDialog.Overlay forceMount asChild>
              <m.div
                data-motion={isPhone ? 'M-sheet' : 'M-dialog'}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: enterTransition }}
                exit={{ opacity: 0, transition: exitTransition }}
                className="fixed inset-0 z-(--z-confirm) bg-backdrop backdrop-blur-[2px]"
              />
            </AlertDialog.Overlay>
            <AlertDialog.Content
              forceMount
              asChild
              onEscapeKeyDown={(e) => {
                if (loading) e.preventDefault();
              }}
              onCloseAutoFocus={(e) => {
                // Opened from code (no Trigger): send focus back ourselves (T-UI-09).
                e.preventDefault();
                returnTargets.current.find((el) => el.isConnected && !el.hasAttribute('disabled'))?.focus({ preventScroll: true });
              }}
            >
              <m.div
                data-sheet={isPhone ? 'true' : undefined}
                data-motion={isPhone ? 'M-sheet' : 'M-dialog'}
                initial={panelInitial}
                animate={{ ...panelAnimate, transition: enterTransition }}
                exit={{ ...panelExit, transition: exitTransition }}
                className={cn(
                  'fixed z-(--z-confirm) flex flex-col bg-surface shadow-lg outline-none',
                  isPhone
                    ? 'inset-x-0 bottom-0 max-h-[92dvh] w-full rounded-t-[18px] rounded-b-none'
                    : 'left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-32px)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-lg',
                )}
              >
                <div className="px-[22px] pt-[18px] pb-3">
                  <AlertDialog.Title className="text-[17px] font-bold leading-[1.35] text-text">
                    {resolvedTitle}
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-2 text-[14px] leading-[1.5] text-text-secondary">
                    {consequence ?? (isSoftRule ? 'Review the note below before continuing.' : '')}
                  </AlertDialog.Description>
                </div>

                {(isSoftRule || requireReason) && (
                  <div className="flex-1 space-y-3 overflow-y-auto px-[22px] pb-4">
                    {isSoftRule && softRules && (
                      <ul className="space-y-2 rounded-sm border border-warning-border bg-warning-soft p-3 text-[13px] leading-[1.45] text-warning-text">
                        {softRules.map((rule) => (
                          <li key={rule.code}>{rule.message}</li>
                        ))}
                      </ul>
                    )}
                    {requireReason && (
                      <Textarea
                        ref={textareaRef}
                        label={reasonLabel}
                        required
                        maxLength={200}
                        value={reason}
                        onChange={(e) => {
                          setReason(e.target.value);
                          if (reasonError) setReasonError(undefined);
                        }}
                        placeholder={reasonPlaceholder}
                        error={reasonError}
                        onCtrlEnter={handleConfirmClick}
                      />
                    )}
                  </div>
                )}

                <div
                  className={cn(
                    'shrink-0 border-t border-border bg-subtle px-[22px] py-[14px]',
                    isPhone ? 'pb-[max(14px,env(safe-area-inset-bottom))]' : 'rounded-b-lg',
                  )}
                >
                  <ButtonGroup className="flex-col-reverse items-stretch gap-2 md:flex-row md:items-center md:justify-end">
                    {/* AlertDialog.Cancel takes the focus when the confirm opens (the safe button). */}
                    <AlertDialog.Cancel asChild>
                      <Button
                        variant="secondary"
                        size="md"
                        fullWidth={isPhone}
                        disabled={loading}
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenChange(false);
                        }}
                      >
                        {cancelLabel}
                      </Button>
                    </AlertDialog.Cancel>
                    <Button
                      variant={confirmVariant}
                      size="md"
                      fullWidth={isPhone}
                      loading={loading}
                      onClick={handleConfirmClick}
                    >
                      {resolvedConfirmLabel}
                    </Button>
                  </ButtonGroup>
                </div>
              </m.div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        )}
      </AnimatePresence>
    </AlertDialog.Root>
  );
}
