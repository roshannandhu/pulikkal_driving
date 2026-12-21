import { ApiError, type AuthGoogleRequest } from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';
import { getLastLoginPath } from '../../lib/storage';

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => api.epAuth04(),
    staleTime: FIVE_MINUTES_MS,
    retryOnMount: false,
    retry: (failureCount, error) => {
      if (error instanceof ApiError) return false;
      return failureCount < 2;
    },
  });
}

export function usePublicBranch(slug: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.publicBranch(slug ?? ''),
    queryFn: () => api.epAuth05(slug!),
    enabled: Boolean(slug),
    staleTime: FIVE_MINUTES_MS,
    retry: (failureCount, error) => {
      if (error instanceof ApiError) return false;
      return failureCount < 2;
    },
  });
}

export function useGoogleLogin() {
  return useMutation({
    mutationFn: (body: AuthGoogleRequest) => api.epAuth01(body),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: () => api.epAuth03(),
    onSettled: () => {
      queryClient.clear();
      navigate(getLastLoginPath(), { replace: true });
    },
  });
}
