import type {
  EpTxn01Query,
  EpTxn02Request,
  EpTxn03Request,
  EpTxn04Request,
  EpTxn05Query,
  EpTxn06Request,
  EpTxn07Request,
} from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

export function useTransactions(slug: string, filters: Omit<EpTxn01Query, 'cursor'>, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).transactionsList(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epTxn01({
        ...filters,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug) && enabled,
  });
}

export function useCategories(slug: string, query?: EpTxn05Query) {
  return useQuery({
    queryKey: [...queryKeys.branch(slug).categories, query ?? {}],
    queryFn: () => api.epTxn05(query),
    enabled: Boolean(slug),
  });
}

export function useVehicles(slug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.branch(slug).vehicles,
    queryFn: () => api.epTxn08(),
    enabled: Boolean(slug) && enabled,
  });
}

function invalidateMoney(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  const keys = queryKeys.branch(slug);
  void queryClient.invalidateQueries({ queryKey: keys.transactions });
  void queryClient.invalidateQueries({ queryKey: keys.vehicles });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
  void queryClient.invalidateQueries({ queryKey: keys.salary('') });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'salary'] });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'staff'] });
}

export function useCreateTransaction(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpTxn02Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epTxn02(vars.body, { idempotencyKey: vars.idempotencyKey })),
    onSuccess: () => invalidateMoney(queryClient, slug),
  });
}

export function useUpdateTransaction(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpTxn03Request }) => api.epTxn03(vars.id, vars.body),
    onSuccess: () => invalidateMoney(queryClient, slug),
  });
}

export function useVoidTransaction(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpTxn04Request }) => api.epTxn04(vars.id, vars.body),
    onSuccess: () => invalidateMoney(queryClient, slug),
  });
}

export function useCreateCategory(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EpTxn06Request) => api.epTxn06(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).categories });
    },
  });
}

export function useUpdateCategory(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpTxn07Request }) => api.epTxn07(vars.id, vars.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).categories });
    },
  });
}
