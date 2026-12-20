import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { Toaster as SonnerToaster, toast as sonnerToast } from 'sonner';
import { cn } from './cn';
import { useIsPhone } from './use-is-phone';

type ToastKind = 'success' | 'error' | 'info';

const barColor: Record<ToastKind, string> = {
  success: 'border-l-success',
  error: 'border-l-red',
  info: 'border-l-info',
};

function ToastBody({
  id,
  kind,
  message,
  detail,
}: {
  id: string | number;
  kind: ToastKind;
  message: string;
  detail?: string;
}) {
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'error' ? AlertCircle : Info;
  // info uses the infoBorder token on black for high icon contrast (>12:1).
  const iconTone =
    kind === 'success' ? 'text-success' : kind === 'error' ? 'text-red' : 'text-info-border';

  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live={kind === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'flex w-[calc(100vw-32px)] min-w-[260px] max-w-[400px] items-start gap-2.5 rounded-md border-l-4 bg-black px-4 py-3 text-[14px] leading-[1.4] text-white shadow-md md:w-auto',
        barColor[kind],
      )}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconTone)} aria-hidden="true" />
      <div className="min-w-0 flex-1 break-words">
        <p>{message}</p>
        {detail && <p className="mt-0.5 text-[12px] text-text-subtle">{detail}</p>}
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        title="Dismiss"
        onClick={() => sonnerToast.dismiss(id)}
        className="focus-ring-on-dark relative -mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-text-on-black hover:bg-charcoal hover:text-white before:absolute before:-inset-[10px] before:content-[''] md:before:hidden"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * CMP-Toast (docs/07 §5.5).
 * Black background, white text, 4 px left bar (success/red/info), max 3 visible.
 * Success and info auto-hide after 3.4 s; errors stay until dismissed.
 */
export function Toaster() {
  const isPhone = useIsPhone();

  return (
    <SonnerToaster
      position={isPhone ? 'bottom-center' : 'bottom-right'}
      visibleToasts={3}
      offset={isPhone ? { bottom: 'calc(var(--bottomnav-h) + env(safe-area-inset-bottom) + 16px)' } : 24}
      mobileOffset={{ bottom: 'calc(var(--bottomnav-h) + env(safe-area-inset-bottom) + 16px)' }}
      gap={8}
      style={{ zIndex: 'var(--z-toast)' } as React.CSSProperties}
      toastOptions={{
        unstyled: true,
      }}
    />
  );
}

export const toast = {
  success(message: string) {
    return sonnerToast.custom((id) => <ToastBody id={id} kind="success" message={message} />, {
      duration: 3400,
    });
  },
  info(message: string) {
    return sonnerToast.custom((id) => <ToastBody id={id} kind="info" message={message} />, {
      duration: 3400,
    });
  },
  error(message: string, detail?: string) {
    return sonnerToast.custom(
      (id) => <ToastBody id={id} kind="error" message={message} detail={detail} />,
      {
        duration: Infinity,
      },
    );
  },
  dismiss(id?: string | number) {
    sonnerToast.dismiss(id);
  },
};
