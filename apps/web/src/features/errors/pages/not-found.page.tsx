import { MapPinOff } from 'lucide-react';
import { useNavigate } from 'react-router';
import { PageTransition } from '../../../components/motion/PageTransition';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useMe } from '../../auth/api';
import { homeForUser } from '../../../lib/branch-url';

export interface NotFoundPageProps {
  /** Render standalone full-page layout when outside the signed-in shell. */
  standalone?: boolean;
}

/**
 * SCR-NOT-FOUND (docs/09 §5).
 * Shown for unknown paths, unknown records, unknown branch slugs, or forbidden pages.
 */
export function NotFoundPage({ standalone = false }: NotFoundPageProps) {
  const navigate = useNavigate();
  const meQuery = useMe();
  const user = meQuery.data?.user;

  const destination = user ? homeForUser(user) : '/admin/login';
  const actionLabel = user ? 'Go to home' : 'Go to sign-in';

  return (
    <PageTransition
      className={
        standalone
          ? 'flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-8'
          : 'flex min-h-[60vh] flex-col items-center justify-center py-8'
      }
    >
      <div className="w-full max-w-md rounded-md border border-border bg-surface shadow-xs">
        <EmptyState
          icon={<MapPinOff />}
          message="Page not found. This page does not exist, or it belongs to another branch."
          primaryAction={{
            label: actionLabel,
            onClick: () => navigate(destination, { replace: true }),
          }}
        />
      </div>
    </PageTransition>
  );
}
