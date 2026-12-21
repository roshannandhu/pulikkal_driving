import type {
  EpSaf01Query,
  EpSaf02Request,
  EpSaf04Request,
  EpSaf05Request,
  EpSaf06Request,
  EpSaf08Request,
  EpSaf09Request,
  EpSaf10Query,
} from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

export function useSafetyClasses(slug: string, filters: Omit<EpSaf01Query, 'cursor'> = {}) {
  return useQuery({
    queryKey: queryKeys.branch(slug).safetyList(filters as Record<string, unknown>),
    queryFn: () => api.epSaf01(filters),
    enabled: Boolean(slug),
  });
}

export function useSafetyClassDetail(slug: string, classId: number | null) {
  return useQuery({
    queryKey: queryKeys.branch(slug).safetyDetail(classId ?? 0),
    queryFn: () => api.epSaf03(classId!),
    enabled: Boolean(slug) && classId !== null && classId > 0,
    retry: false,
  });
}

export function useSafetyCandidates(slug: string, query: EpSaf10Query, enabled = true) {
  return useQuery({
    queryKey: queryKeys.branch(slug).safetyCandidates(query as Record<string, unknown>),
    queryFn: () => api.epSaf10(query),
    enabled: Boolean(slug) && enabled,
  });
}

function invalidateSafety(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).safety });
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).students });
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).wa });
}

export function useCreateSafetyClass(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpSaf02Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epSaf02(vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => invalidateSafety(queryClient, slug),
  });
}

export function useUpdateSafetyClass(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpSaf04Request }) =>
      api.epSaf04(vars.id, vars.body),
    onSuccess: () => invalidateSafety(queryClient, slug),
  });
}

export function useCancelSafetyClass(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpSaf05Request }) =>
      api.epSaf05(vars.id, vars.body),
    onSuccess: () => invalidateSafety(queryClient, slug),
  });
}

export function useAddSafetyInvitees(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpSaf06Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epSaf06(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => invalidateSafety(queryClient, slug),
  });
}

export function useRemoveSafetyInvitee(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { classId: number; studentId: number }) =>
      api.epSaf07(vars.classId, vars.studentId),
    onSuccess: () => invalidateSafety(queryClient, slug),
  });
}

export function useSaveSafetyAttendance(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpSaf08Request }) =>
      api.epSaf08(vars.id, vars.body),
    onSuccess: () => invalidateSafety(queryClient, slug),
  });
}

export function useCopySafetyClass(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpSaf09Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epSaf09(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => invalidateSafety(queryClient, slug),
  });
}
