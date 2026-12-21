import type {
  AdminUpdateBranchRequest,
  EpAdm11Request,
  EpAdm13Request,
  EpAdm14Request,
} from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

export function useAdminSenders(refetchIntervalMs: number | false = 15_000) {
  return useQuery({
    queryKey: queryKeys.admin.senders,
    queryFn: () => api.epAdm10({ branch: null }),
    refetchInterval: refetchIntervalMs,
  });
}

export function useAdminSender(id: number | null, enabled: boolean, refetchIntervalMs: number | false = 2_000) {
  return useQuery({
    queryKey: queryKeys.admin.sender(id ?? 0),
    queryFn: () => api.epAdm12(id!, { branch: null }),
    enabled: enabled && id !== null && id > 0,
    refetchInterval: refetchIntervalMs,
    retry: false,
  });
}

export function useAdminBranches() {
  return useQuery({
    queryKey: queryKeys.admin.branches,
    queryFn: () => api.epAdm01({ branch: null }),
  });
}

export function useCreateSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EpAdm11Request) => api.epAdm11(body, { branch: null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
    },
  });
}

export function useUpdateSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpAdm13Request }) =>
      api.epAdm13(vars.id, vars.body, { branch: null }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
      queryClient.setQueryData(queryKeys.admin.sender(updated.id), updated);
    },
  });
}

export function useLinkSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpAdm14Request }) =>
      api.epAdm14(vars.id, vars.body, { branch: null }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
      queryClient.setQueryData(queryKeys.admin.sender(updated.id), updated);
    },
  });
}

export function useLogoutSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epAdm15(id, { branch: null }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
      queryClient.setQueryData(queryKeys.admin.sender(updated.id), updated);
    },
  });
}

export function usePauseAllSenders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paused: boolean) => api.epAdm16({ paused }, { branch: null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
    },
  });
}

export function useDeleteSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epAdm17(id, { branch: null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
    },
  });
}

export function useAssignBranchSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { branchId: number; body: AdminUpdateBranchRequest }) =>
      api.epAdm03(vars.branchId, vars.body, { branch: null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.branches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
    },
  });
}
