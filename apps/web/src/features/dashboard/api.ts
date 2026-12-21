import { monthOf, todayIST } from '@pulikkal/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

export function useInstructorDashboard(slug: string) {
  return useQuery({
    queryKey: queryKeys.branch(slug).dashboardInstructor,
    queryFn: () => api.epDash02(),
    enabled: Boolean(slug),
  });
}

export function useDashboard(slug: string, month?: string) {
  const effectiveMonth = month || monthOf(todayIST());
  return useQuery({
    queryKey: queryKeys.branch(slug).dashboard(effectiveMonth),
    queryFn: () => api.epDash01({ month: effectiveMonth }),
    enabled: Boolean(slug),
    refetchInterval: 60_000,
  });
}

export function useAlerts(slug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.branch(slug).alerts,
    queryFn: () => api.epDash03(),
    enabled: Boolean(slug) && enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}
