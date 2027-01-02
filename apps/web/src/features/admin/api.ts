import type {
  AdminAuditQuery,
  AdminCreateBranchRequest,
  AdminCreateUserRequest,
  AdminUpdateBranchRequest,
  AdminUpdateUserRequest,
  AdminUsersQuery,
  EpAdm11Request,
  EpAdm13Request,
  EpAdm14Request,
} from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

export function useAdminSenders(refetchIntervalMs: number | false = 15_000) {
  return useQuery({
    queryKey: queryKeys.admin.senders,
    queryFn: () => api.epAdm10(),
    refetchInterval: refetchIntervalMs,
  });
}

export function useAdminSender(
  id: number | null,
  enabled: boolean,
  refetchIntervalMs: number | false = 2_000,
) {
  return useQuery({
    queryKey: queryKeys.admin.sender(id ?? 0),
    queryFn: () => api.epAdm12(id!),
    enabled: enabled && id !== null && id > 0,
    refetchInterval: refetchIntervalMs,
    retry: false,
  });
}

export function useAdminBranches() {
  return useQuery({
    queryKey: queryKeys.admin.branches,
    queryFn: () => api.epAdm01(),
  });
}

export function useCreateBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AdminCreateBranchRequest) => api.epAdm02(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useUpdateBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: AdminUpdateBranchRequest }) =>
      api.epAdm03(vars.id, vars.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useAdminUsers(query: AdminUsersQuery) {
  return useQuery({
    queryKey: queryKeys.admin.users(query as Record<string, unknown>),
    queryFn: () => api.epAdm04(query),
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AdminCreateUserRequest) => api.epAdm05(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
      // D-149: a login may have added a staff record, so the branches' Staff and salary lists read again.
      void queryClient.invalidateQueries({ queryKey: ['b'] });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: AdminUpdateUserRequest }) =>
      api.epAdm06(vars.id, vars.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
      void queryClient.invalidateQueries({ queryKey: ['b'] });
    },
  });
}

export function useAdminAudit(
  filters: Omit<AdminAuditQuery, 'cursor'>,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: queryKeys.admin.audit(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epAdm08({
        ...filters,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled,
  });
}

export function useAdminOverview(month: string) {
  return useQuery({
    queryKey: queryKeys.admin.overview(month),
    queryFn: () => api.epAdm07({ month }),
    refetchInterval: 60_000,
  });
}

export function useCreateSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EpAdm11Request) => api.epAdm11(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
    },
  });
}

export function useUpdateSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpAdm13Request }) =>
      api.epAdm13(vars.id, vars.body),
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
      api.epAdm14(vars.id, vars.body),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
      queryClient.setQueryData(queryKeys.admin.sender(updated.id), updated);
    },
  });
}

export function useLogoutSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epAdm15(id),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
      queryClient.setQueryData(queryKeys.admin.sender(updated.id), updated);
    },
  });
}

export function usePauseAllSenders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paused: boolean) => api.epAdm16({ paused }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
  });
}

export function useDeleteSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epAdm17(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.senders });
    },
  });
}

export function useAssignBranchSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { branchId: number; body: AdminUpdateBranchRequest }) =>
      api.epAdm03(vars.branchId, vars.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
  });
}
