import {
  ApiError,
  type AuthCodeVerifyRequest,
  type AuthGoogleRequest,
  type AuthPasswordRequest,
  type AuthResetRequest,
  type MePasswordRequest,
} from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
  androidClearStoredPushToken,
  androidGetStoredPushToken,
  clearAndroidToken,
  isAndroidApp,
} from '../../lib/android';
import { api } from '../../lib/api';
import { resetNavigationHistory } from '../../lib/back-navigation';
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

/**
 * The signed-in instructor's five switches (BR-STU-18, D-093) from EP-AUTH-04; null for every other
 * role and while the session loads. A control that is off is not drawn (docs/09 SCR-MY-STUDENTS).
 */
export function useInstructorPermissions() {
  return useMe().data?.instructor ?? null;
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

// D-115: sign-in with a password (EP-AUTH-07 to EP-AUTH-11).
export function usePasswordLogin() {
  return useMutation({
    mutationFn: (body: AuthPasswordRequest) => api.epAuth07(body),
  });
}

// D-131: sign-in with a code emailed to the person (EP-AUTH-12, EP-AUTH-13).
export function useRequestLoginCode() {
  return useMutation({
    mutationFn: (email: string) => api.epAuth12({ email }),
  });
}

export function useVerifyLoginCode() {
  return useMutation({
    mutationFn: (body: AuthCodeVerifyRequest) => api.epAuth13(body),
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (login: string) => api.epAuth08({ login }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: AuthResetRequest) => api.epAuth09(body),
  });
}

export function useSetPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MePasswordRequest) => api.epAuth10(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
  });
}

export function useSetUsername() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (username: string | null) => api.epAuth11({ username }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async () => {
      if (isAndroidApp()) {
        try {
          const pushToken = await androidGetStoredPushToken();
          if (pushToken) {
            await api.epPush02({ token: pushToken });
            await androidClearStoredPushToken();
          }
        } catch {
          // D-119: push token cleanup failure never blocks sign-out.
        }
      }
      return api.epAuth03();
    },
    onSettled: async () => {
      if (isAndroidApp()) {
        await clearAndroidToken();
      }
      queryClient.clear();
      resetNavigationHistory();
      navigate(getLastLoginPath(), { replace: true });
    },
  });
}
