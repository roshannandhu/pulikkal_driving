import { motion } from 'motion/react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useReduceMotion } from '../motion/MotionProvider';
import { drawerIn, ringMount } from '../motion/transitions';
import { Button } from './Button';
import { cn } from './cn';
import { Skeleton } from './Skeleton';

export type QrCodeState = 'waiting' | 'showing' | 'refreshed' | 'timed_out' | 'connected';

export interface QrCodeProps {
  variant?: 'qr' | 'code';
  state: QrCodeState;
  payload?: string | null;
  pairingCode?: string | null;
  /** ISO timestamp when QR expires; drives countdown ring. */
  expiresAt?: string | null;
  /** Total window in seconds (default 60 s). */
  totalWindowSeconds?: number;
  linkedPhone?: string | null;
  onRetry?: () => void;
  className?: string;
}

interface QrMatrix {
  size: number;
  pathData: string;
}

function formatPairingCode(code: string): string {
  const clean = code.replace(/\s+/g, '').toUpperCase();
  if (clean.length === 8) return `${clean.slice(0, 4)} ${clean.slice(4)}`;
  return clean;
}

/**
 * CMP-QrCode (docs/07 §5.3, docs/08 M-qr-pulse).
 * Dynamically imports `qrcode` only when mounted in `qr` variant and renders a pure SVG path
 * (zero dangerouslySetInnerHTML). Countdown ring traces neatly around the white quiet-zone box
 * so corners never overlap the ring. Supports all 5 states and `variant="code"`.
 */
export function QrCode({
  variant = 'qr',
  state,
  payload,
  pairingCode,
  expiresAt,
  totalWindowSeconds = 60,
  linkedPhone,
  onRetry,
  className,
}: QrCodeProps) {
  const { reduceMotion } = useReduceMotion();
  const [matrix, setMatrix] = useState<QrMatrix | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(totalWindowSeconds);
  const [pulseKey, setPulseKey] = useState(0);

  // Dynamically load `qrcode` ONLY when QR mode renders a payload (docs/07 §5.3, docs/08 §5).
  useEffect(() => {
    if (variant !== 'qr' || !payload || (state !== 'showing' && state !== 'refreshed')) {
      return;
    }
    let cancelled = false;
    setLoadFailed(false);
    void import('qrcode')
      .then((mod) => {
        if (cancelled) return;
        const qr = typeof mod.create === 'function' ? mod : mod.default;
        const created = qr.create(payload, { errorCorrectionLevel: 'M' });
        const size = created.modules.size;
        const data = created.modules.data;
        const parts: string[] = [];
        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            if (data[y * size + x]) {
              parts.push(`M${x},${y}h1v1h-1z`);
            }
          }
        }
        setMatrix({ size, pathData: parts.join('') });
        if (state === 'refreshed') {
          setPulseKey((k) => k + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [variant, payload, state]);

  // Countdown tick (1 s steps), stops once it reaches 0.
  useEffect(() => {
    if (!expiresAt || (state !== 'showing' && state !== 'refreshed')) return;
    let timer = 0;
    const update = () => {
      const diff = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSeconds(diff);
      if (diff === 0 && timer) {
        window.clearInterval(timer);
        timer = 0;
      }
    };
    update();
    timer = window.setInterval(update, 1000);
    return () => {
      if (timer) window.clearInterval(timer);
    };
  }, [expiresAt, state]);

  if (variant === 'code') {
    return (
      <div className={cn('flex max-w-full flex-col items-center gap-3 text-center', className)}>
        {state === 'waiting' && (
          <Skeleton shape="custom" delayMs={0} className="h-14 w-56 max-w-full rounded-sm" />
        )}
        {(state === 'showing' || state === 'refreshed') && pairingCode && (
          <div className="max-w-full rounded-md border border-border bg-surface px-4 py-4 shadow-xs sm:px-6">
            <p className="tabular font-display text-[36px] font-bold leading-none tracking-[0.2em] text-text sm:text-[40px]">
              {formatPairingCode(pairingCode)}
            </p>
          </div>
        )}
        {state === 'timed_out' && (
          <div className="space-y-3">
            <p className="text-[14px] font-medium text-text-secondary">Timed out. Try again.</p>
            {onRetry && (
              <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={onRetry}>
                Try again
              </Button>
            )}
          </div>
        )}
        {state === 'connected' && (
          <div className="flex flex-col items-center gap-2 text-success-text">
            <CheckCircle2 className="h-12 w-12 text-success" aria-hidden="true" />
            <p className="text-[15px] font-bold text-text">
              {linkedPhone ? `Linked to ${linkedPhone}` : 'Connected'}
            </p>
          </div>
        )}
        {expiresAt && (state === 'showing' || state === 'refreshed') && (
          <p className="tabular text-[12px] text-text-muted">Expires in {remainingSeconds} s</p>
        )}
      </div>
    );
  }

  const ratio = Math.min(Math.max(remainingSeconds / Math.max(totalWindowSeconds, 1), 0), 1);
  const frameSize = 276;
  const strokeW = 3;
  const effectiveState: QrCodeState = loadFailed ? 'timed_out' : state;

  return (
    <div className={cn('flex max-w-full flex-col items-center gap-3', className)}>
      <div
        className="relative flex w-full max-w-[276px] items-center justify-center p-1.5"
        style={{ aspectRatio: '1 / 1' }}
      >
        {/* Rounded-rect countdown border outside the white QR box (zero corner overlap) */}
        {expiresAt && (effectiveState === 'showing' || effectiveState === 'refreshed') && !reduceMotion && (
          <svg
            viewBox={`0 0 ${frameSize} ${frameSize}`}
            fill="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <rect
              x={strokeW / 2}
              y={strokeW / 2}
              width={frameSize - strokeW}
              height={frameSize - strokeW}
              rx={14}
              stroke="var(--color-border)"
              strokeWidth={strokeW}
            />
            <rect
              x={strokeW / 2}
              y={strokeW / 2}
              width={frameSize - strokeW}
              height={frameSize - strokeW}
              rx={14}
              pathLength={100}
              stroke="var(--color-red)"
              strokeWidth={strokeW}
              strokeLinecap="round"
              strokeDasharray={`${ratio * 100} 100`}
            />
          </svg>
        )}

        {/* M-qr-pulse ring (450 ms) */}
        {effectiveState === 'refreshed' && !reduceMotion && (
          <motion.div
            key={pulseKey}
            data-motion="M-qr-pulse"
            initial={{ opacity: 0.6, scale: 1 }}
            animate={{ opacity: 0, scale: 1.04 }}
            transition={ringMount}
            className="pointer-events-none absolute inset-0 rounded-[14px] border-2 border-red"
            aria-hidden="true"
          />
        )}

        {/* Core 240 px QR container with 16 px white quiet zone */}
        <div className="relative flex h-full w-full items-center justify-center rounded-md bg-white p-4 shadow-xs">
          {effectiveState === 'waiting' && (
            <Skeleton shape="custom" delayMs={0} className="aspect-square w-full max-w-[240px] rounded-sm" />
          )}

          {(effectiveState === 'showing' || effectiveState === 'refreshed') &&
            (matrix ? (
              <motion.svg
                key={effectiveState === 'refreshed' ? `qr-${pulseKey}` : 'qr-static'}
                role="img"
                aria-label="WhatsApp linking QR code"
                className="h-auto w-full max-w-[240px]"
                viewBox={`0 0 ${matrix.size} ${matrix.size}`}
                shapeRendering="crispEdges"
                initial={
                  effectiveState === 'refreshed' && !reduceMotion
                    ? { opacity: 0.4, scale: 0.98 }
                    : false
                }
                animate={{ opacity: 1, scale: 1 }}
                transition={drawerIn}
              >
                <rect width={matrix.size} height={matrix.size} fill="var(--color-white)" />
                <path d={matrix.pathData} fill="var(--color-black)" />
              </motion.svg>
            ) : (
              <Skeleton shape="custom" delayMs={0} className="aspect-square w-full max-w-[240px] rounded-sm" />
            ))}

          {effectiveState === 'timed_out' && (
            <div className="flex aspect-square w-full max-w-[240px] flex-col items-center justify-center gap-3 rounded-sm bg-subtle p-3 text-center">
              <p className="text-[14px] font-semibold text-text-secondary">
                {loadFailed ? 'Could not draw QR code. Try again.' : 'Timed out. Try again.'}
              </p>
              {onRetry && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<RefreshCw className="h-4 w-4" />}
                  onClick={onRetry}
                >
                  Try again
                </Button>
              )}
            </div>
          )}

          {effectiveState === 'connected' && (
            <div className="flex aspect-square w-full max-w-[240px] flex-col items-center justify-center gap-2 rounded-sm bg-success-soft p-3 text-center">
              <CheckCircle2 className="h-12 w-12 text-success" aria-hidden="true" />
              <p className="text-[15px] font-bold text-text">
                {linkedPhone ? `Linked to ${linkedPhone}` : 'Connected'}
              </p>
            </div>
          )}
        </div>
      </div>

      {expiresAt && (effectiveState === 'showing' || effectiveState === 'refreshed') && (
        <p className="tabular text-[12px] text-text-muted">Expires in {remainingSeconds} s</p>
      )}
    </div>
  );
}
