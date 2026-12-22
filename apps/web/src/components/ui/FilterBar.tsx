import { Search, SlidersHorizontal } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button, ButtonGroup } from './Button';
import { cn } from './cn';
import { Dialog } from './Dialog';
import { Input } from './Input';
import { useIsPhone } from './use-is-phone';

export interface FilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  /** Number of active non-search filters (shown in "Filters (n)" on phones). */
  activeCount?: number;
  onClearAll?: () => void;
  /** Filters shown inline on desktop/tablet and inside a bottom sheet on phones. */
  filters?: ReactNode;
  /** Controls kept visible on phones alongside the search field (e.g. category control). */
  pinnedControls?: ReactNode;
  /** Classes for the search field on desktop and tablet (it is at most 300 px wide unless this says otherwise). */
  searchClassName?: string;
  /** Debounce delay in ms before calling onSearchChange (defaults to 300 ms per docs/07 §5.4). */
  debounceMs?: number;
  className?: string;
}

/**
 * CMP-FilterBar (docs/07 §5.4).
 * Debounced search (300 ms), inline filters on desktop/tablet, "Filters (n)" bottom sheet on phones.
 */
export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search…',
  activeCount = 0,
  onClearAll,
  filters,
  pinnedControls,
  searchClassName,
  debounceMs = 300,
  className,
}: FilterBarProps) {
  const isPhone = useIsPhone();
  const [draft, setDraft] = useState(searchValue);
  const [sheetOpen, setSheetOpen] = useState(false);
  const timerRef = useRef<number | null>(null);
  const onSearchChangeRef = useRef(onSearchChange);
  onSearchChangeRef.current = onSearchChange;

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setDraft(searchValue);
  }, [searchValue]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  function emitDebounced(next: string) {
    setDraft(next);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (debounceMs <= 0) {
      onSearchChangeRef.current(next);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onSearchChangeRef.current(next);
    }, debounceMs);
  }

  function clearNow() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setDraft('');
    onSearchChangeRef.current('');
  }

  const hasAnyActive = activeCount > 0 || draft.trim().length > 0;

  if (isPhone) {
    return (
      <>
        <div
          className={cn(
            'space-y-2.5 rounded-md border border-border bg-subtle px-4 py-3',
            className,
          )}
        >
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Input
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                leadingIcon={<Search className="h-4 w-4" />}
                clearable
                value={draft}
                onChange={(e) => emitDebounced(e.target.value)}
                onClear={clearNow}
              />
            </div>
            {filters && (
              <Button
                variant="secondary"
                icon={<SlidersHorizontal className="h-4 w-4" />}
                onClick={() => setSheetOpen(true)}
              >
                {activeCount > 0 ? `Filters (${activeCount})` : 'Filters'}
              </Button>
            )}
          </div>
          {pinnedControls && <div className="flex flex-wrap gap-2">{pinnedControls}</div>}
        </div>

        {filters && (
          <Dialog
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title="Filters"
            footer={
              <ButtonGroup className="flex-col-reverse items-stretch gap-2">
                {onClearAll && (
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => {
                      clearNow();
                      onClearAll();
                    }}
                  >
                    Clear
                  </Button>
                )}
                <Button variant="primary" fullWidth onClick={() => setSheetOpen(false)}>
                  Apply
                </Button>
              </ButtonGroup>
            }
          >
            <div className="flex flex-col gap-4">{filters}</div>
          </Dialog>
        )}
      </>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-md border border-border bg-subtle px-[18px] py-[14px]',
        className,
      )}
    >
      <div className={cn('min-w-[210px] flex-1 md:max-w-[300px]', searchClassName)}>
        <Input
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          leadingIcon={<Search className="h-4 w-4" />}
          clearable
          value={draft}
          onChange={(e) => emitDebounced(e.target.value)}
          onClear={clearNow}
          controlClassName="md:h-9"
        />
      </div>
      {pinnedControls}
      {filters}
      {hasAnyActive && onClearAll && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            clearNow();
            onClearAll();
          }}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}
