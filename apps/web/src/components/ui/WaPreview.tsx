import { CheckCheck, Copy, ExternalLink } from 'lucide-react';
import { useEffect } from 'react';
import { Badge } from './Badge';
import { type BadgeDescriptor } from './badge-tones';
import { Button } from './Button';
import { cn } from './cn';

export interface WaPreviewProps {
  branchName: string;
  body: string;
  timestamp?: string;
  statusBadge?: BadgeDescriptor;
  manualLink?: string | null;
  onCopy?: () => void;
  onMarkSent?: () => void;
  markSentLoading?: boolean;
  className?: string;
}

/**
 * CMP-WaPreview (docs/07 §5.3).
 * Phone-style WhatsApp bubble preview (max 360 px wide) with Malayalam font lazy-loaded,
 * status badge, and Copy text / Open in WhatsApp / Mark as sent actions below.
 */
export function WaPreview({
  branchName,
  body,
  timestamp = '4:15 pm',
  statusBadge,
  manualLink,
  onCopy,
  onMarkSent,
  markSentLoading = false,
  className,
}: WaPreviewProps) {
  useEffect(() => {
    void import('../../styles/malayalam-font.css');
  }, []);

  return (
    <div className={cn('w-full max-w-[360px] space-y-3', className)}>
      <div className="overflow-hidden rounded-md border border-border shadow-xs">
        {/* Header */}
        <div className="flex items-center gap-2.5 bg-whatsapp-dark px-3.5 py-2.5 text-white">
          <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-white">
            <img
              src="/brand/logo-64.webp"
              alt="Pulikkal Motor Driving School"
              width={28}
              height={28}
              className="h-full w-full object-cover"
            />
          </div>
          <span className="truncate text-[14px] font-semibold">{branchName}</span>
        </div>

        {/* Chat area */}
        <div className="ui-wa-chat-bg flex flex-col p-3.5">
          <div className="ml-auto max-w-[92%] rounded-[10px] rounded-br-[2px] bg-whatsapp-bubble px-3 py-2 text-text shadow-xs">
            <p
              lang="ml"
              className="whitespace-pre-wrap break-words font-ml text-[14px] leading-[1.7]"
            >
              {body}
            </p>
            <div className="mt-1 flex items-center justify-end gap-1 text-[11px] leading-none text-whatsapp-meta">
              <span className="tabular">{timestamp}</span>
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>

      {/* Status & actions */}
      {(statusBadge || onCopy || manualLink || onMarkSent) && (
        <div className="space-y-2.5">
          {statusBadge && (
            <div>
              <Badge tone={statusBadge.tone} dot>
                {statusBadge.label}
              </Badge>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {onCopy && (
              <Button
                variant="secondary"
                size="sm"
                icon={<Copy className="h-4 w-4" />}
                onClick={onCopy}
              >
                Copy text
              </Button>
            )}
            {manualLink && (
              <Button variant="whatsapp" size="sm" asChild>
                <a href={manualLink} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Open in WhatsApp</span>
                </a>
              </Button>
            )}
            {onMarkSent && (
              <Button
                variant="secondary"
                size="sm"
                loading={markSentLoading}
                onClick={onMarkSent}
              >
                Mark as sent
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
