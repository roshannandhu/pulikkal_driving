import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { WifiOff } from 'lucide-react';
import { useEffect } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { toastIn, toastOut } from '../motion/transitions';
import { api } from '../../lib/api';
import { useIsOffline } from '../../lib/app-status';

const HEALTH_POLL_INTERVAL_MS = 10_000;

/**
 * SCR-ERROR offline strip (docs/09 §5).
 * Red strip 40 px high on desktop/tablet, 32 px on phones.
 * While visible, polls EP-AUTH-06 every 10 s; first success clears offline via observedFetch.
 */
export function OfflineBanner() {
  const isOffline = useIsOffline();
  const { reduceMotion } = useReduceMotion();

  useEffect(() => {
    if (!isOffline) return;

    const timer = window.setInterval(() => {
      void api.epAuth06().catch(() => {
        // Still offline; banner remains visible.
      });
    }, HEALTH_POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isOffline]);

  return (
    <AnimatePresence>
      {isOffline && (
        <m.div
          role="alert"
          aria-live="assertive"
          data-testid="offline-banner"
          data-shell-chrome="true"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0, transition: toastIn }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, transition: toastOut }}
          className="flex min-h-[32px] w-full items-center justify-center gap-2 bg-red px-4 py-1 text-center text-[12px] font-semibold text-white md:min-h-[40px] md:text-[13px]"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" aria-hidden="true" />
          <span className="md:hidden">No internet. Changes cannot be saved.</span>
          <span className="hidden md:inline">No internet connection. Changes cannot be saved.</span>
        </m.div>
      )}
    </AnimatePresence>
  );
}
