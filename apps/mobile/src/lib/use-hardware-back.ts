// Wires the hardware Back rule (D-122) once for the whole app; screens add no handler for it.
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useSession } from '../session';
import { toast } from '../ui/Toast';
import {
  decideHardwareBack,
  EXIT_TOAST,
  resetToRoute,
  routeOfSegments,
  type MobileRouterLike,
} from './back-navigation';
import { leaveBranch } from './branch-switch';

export function useHardwareBack(): void {
  const router = useRouter();
  const segments = useSegments();
  const session = useSession();
  const queryClient = useQueryClient();
  const lastPressAt = useRef<number | null>(null);
  // Read through a ref so the listener is added once and keeps its place in Android's handler order.
  const latest = useRef({ router, segments, session, queryClient });
  latest.current = { router, segments, session, queryClient };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const { router: r, segments: segs, session: s, queryClient: qc } = latest.current;
      const nav = r as unknown as MobileRouterLike;
      const now = Date.now();
      const action = decideHardwareBack({
        role: s.user?.role,
        branchChosen: Boolean(s.selectedBranchSlug),
        route: routeOfSegments(segs),
        canGoBack: r.canGoBack(),
        now,
        lastPressAt: lastPressAt.current,
      });
      switch (action.type) {
        case 'default':
          return false;
        case 'exit':
          return false; // nothing handles it: the system closes the app
        case 'confirm_exit':
          lastPressAt.current = now;
          toast.info(EXIT_TOAST);
          return true;
        case 'go':
          resetToRoute(nav, action.target);
          return true;
        case 'leave_branch':
          void leaveBranch(nav, qc);
          return true;
      }
    });
    return () => sub.remove();
  }, []);
}
