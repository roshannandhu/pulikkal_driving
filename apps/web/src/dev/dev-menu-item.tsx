import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Wrench } from 'lucide-react';
import { useNavigate } from 'react-router';

/**
 * Developer pages menu item (docs/17 §3).
 * Dynamically imported only in dev or mock mode so production builds omit it (T-MOCK-03).
 */
export function DevMenuItem({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate();

  return (
    <DropdownMenu.Item
      onSelect={() => {
        onNavigate?.();
        navigate('/dev/mock');
      }}
      className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-[14px] text-text outline-none hover:bg-muted focus:bg-muted"
    >
      <Wrench className="h-4 w-4 text-text-muted" aria-hidden="true" />
      <span>Developer pages</span>
    </DropdownMenu.Item>
  );
}
