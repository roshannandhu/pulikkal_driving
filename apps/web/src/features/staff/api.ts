import type {
  CreateStaffRequest,
  EpStf06Request,
  EpStf07Request,
  StaffQuery,
  UpdateStaffRequest,
} from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

export function useStaffList(slug: string, query?: StaffQuery) {
  return useQuery({
    queryKey: queryKeys.branch(slug).staffList((query ?? {}) as Record<string, unknown>),
    queryFn: () => api.epStf01(query),
    enabled: Boolean(slug),
  });
}

export function useStaffDetail(slug: string, id: number | null) {
  return useQuery({
    queryKey: queryKeys.branch(slug).staffDetail(id ?? 0),
    queryFn: () => api.epStf03(id!),
    enabled: Boolean(slug) && id !== null && id > 0,
    retry: false,
  });
}

export function useStaffSalaryYear(slug: string, id: number | null, year: string) {
  return useQuery({
    queryKey: queryKeys.branch(slug).staffSalary(id ?? 0, year),
    queryFn: () => api.epStf05(id!, { year }),
    enabled: Boolean(slug) && id !== null && id > 0 && /^\d{4}$/.test(year),
  });
}

export function useSalaryOverview(slug: string, month: string) {
  return useQuery({
    queryKey: queryKeys.branch(slug).salary(month),
    queryFn: () => api.epStf08({ month }),
    enabled: Boolean(slug) && /^\d{4}-\d{2}$/.test(month),
  });
}

function invalidateStaffSalary(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).staff });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'salary'] });
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).transactions });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
}

export function useCreateStaff(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateStaffRequest) => api.epStf02(body),
    onSuccess: () => invalidateStaffSalary(queryClient, slug),
  });
}

export function useUpdateStaff(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: UpdateStaffRequest }) => api.epStf04(vars.id, vars.body),
    onSuccess: () => invalidateStaffSalary(queryClient, slug),
  });
}

export function useUpdateSalaryPayable(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { staffId: number; month: string; body: EpStf06Request }) =>
      api.epStf06(vars.staffId, vars.month, vars.body),
    onSuccess: () => invalidateStaffSalary(queryClient, slug),
  });
}

export function usePaySalary(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { staffId: number; body: EpStf07Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epStf07(vars.staffId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => invalidateStaffSalary(queryClient, slug),
  });
}
