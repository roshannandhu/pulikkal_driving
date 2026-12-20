import { ChevronDown } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { cn } from './cn';
import { LaneDivider } from './LaneDivider';

export type TimelineDotTone = 'default' | 'warning' | 'success' | 'neutral';

export interface TimelineItem {
  id: string;
  title: ReactNode;
  meta: ReactNode;
  note?: ReactNode;
  tone?: TimelineDotTone;
  details?: ReactNode;
}

const dotToneClass: Record<TimelineDotTone, string> = {
  default: 'bg-red',
  warning: 'bg-warning',
  success: 'bg-success',
  neutral: 'bg-border-strong',
};

export interface TimelineProps {
  items: TimelineItem[];
  className?: string;
}

function TimelineRow({ item, isLast }: { item: TimelineItem; isLast: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const tone = item.tone ?? 'default';

  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      <div className="flex flex-col items-center">
        <span
          className={cn(
            'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full',
            dotToneClass[tone],
          )}
          aria-hidden="true"
        />
        {!isLast && <LaneDivider orientation="vertical" className="mt-1.5 min-h-6 flex-1" />}
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="break-words text-[14px] font-semibold leading-[1.35] text-text">
              {item.title}
            </p>
            <p className="mt-0.5 text-[12px] leading-[1.4] text-text-muted">{item.meta}</p>
          </div>
          {item.details && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
              className="relative inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 text-[12px] font-semibold text-text-secondary hover:bg-muted hover:text-text before:absolute before:-inset-x-1 before:-inset-y-[10px] before:content-[''] md:before:hidden"
            >
              <span>{expanded ? 'Hide' : 'Details'}</span>
              <ChevronDown
                className={cn('h-3.5 w-3.5', expanded && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
        {item.note && (
          <p className="mt-1 break-words text-[13px] leading-[1.45] text-text-secondary">
            {item.note}
          </p>
        )}
        {item.details && expanded && (
          <div className="mt-2 overflow-x-auto rounded-sm border border-border bg-subtle p-3 text-[12px] text-text-secondary">
            {item.details}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * CMP-Timeline (docs/07 §4 & §5.3).
 * Vertical lane-stripe spine with 10 px status dots; newest first; optional expandable details.
 */
export function Timeline({ items, className }: TimelineProps) {
  return (
    <ol className={cn('flex flex-col', className)}>
      {items.map((item, idx) => (
        <TimelineRow key={item.id} item={item} isLast={idx === items.length - 1} />
      ))}
    </ol>
  );
}
