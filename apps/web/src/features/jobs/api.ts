import type {
  EpJob01Query,
  EpJob02Request,
  EpJob04Request,
  EpJob05Request,
} from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

/** EP-JOB-01: the jobs of the filter, newest first, with the totals of the filter. */
export function useJobs(slug: string, filters: Omit<EpJob01Query, 'cursor'>, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).jobsList(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epJob01({ ...filters, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug) && enabled,
  });
}

/** EP-JOB-03: one job with every payment, cancelled ones included. */
export function useJob(slug: string, id: number | null) {
  return useQuery({
    queryKey: queryKeys.branch(slug).jobDetail(id ?? 0),
    queryFn: () => api.epJob03(id!),
    enabled: Boolean(slug) && id !== null,
    retry: false,
  });
}

/**
 * The keys of docs/09 section 2.2 for EP-JOB-02 and EP-JOB-04 to 06. They are refreshed after a
 * refusal too, so a job that has moved on is shown as it now is.
 */
function useRefreshJobs(slug: string) {
  const queryClient = useQueryClient();
  return () => {
    const keys = queryKeys.branch(slug);
    void queryClient.invalidateQueries({ queryKey: keys.jobs });
    void queryClient.invalidateQueries({ queryKey: keys.transactions });
    void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
  };
}

export function useCreateJob(slug: string) {
  return useMutation({
    mutationFn: (vars: { body: EpJob02Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epJob02(vars.body, { idempotencyKey: vars.idempotencyKey })),
    onSettled: useRefreshJobs(slug),
  });
}

export function useUpdateJob(slug: string) {
  return useMutation({
    mutationFn: (vars: { id: number; body: EpJob04Request }) => api.epJob04(vars.id, vars.body),
    onSettled: useRefreshJobs(slug),
  });
}

export function useTakeJobPayment(slug: string) {
  return useMutation({
    mutationFn: (vars: { id: number; body: EpJob05Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epJob05(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSettled: useRefreshJobs(slug),
  });
}

export function useVoidJobPayment(slug: string) {
  return useMutation({
    mutationFn: (vars: { id: number; txnId: number; reason: string }) =>
      api.epJob06(vars.id, vars.txnId, { reason: vars.reason }),
    onSettled: useRefreshJobs(slug),
  });
}
