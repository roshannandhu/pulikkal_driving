import { Button } from './Button';
import { cn } from './cn';

export interface LoadMoreProps {
  count: number;
  hasMore: boolean;
  loading?: boolean;
  onLoadMore: () => void;
  className?: string;
}

/**
 * CMP-LoadMore (docs/07 §5.4).
 * Cursor-based list footer: "Showing {count}" and a secondary "Load more" button while `hasMore`.
 */
export function LoadMore({ count, hasMore, loading = false, onLoadMore, className }: LoadMoreProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-between gap-3 pt-4 sm:flex-row',
        className,
      )}
    >
      <p className="tabular text-[13px] text-text-secondary">Showing {count}</p>
      {hasMore && (
        <Button variant="secondary" size="md" loading={loading} onClick={onLoadMore}>
          Load more
        </Button>
      )}
    </div>
  );
}
