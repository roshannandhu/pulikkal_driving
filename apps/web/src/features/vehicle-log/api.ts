import type { EpVeh02Query, EpVeh03Request, EpVeh04Request } from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

/** EP-VEH-01: the active vehicles with their last end km (docs/09 SCR-VEHICLE-LOG). */
export function useLogVehicles(slug: string) {
  return useQuery({
    queryKey: queryKeys.branch(slug).vehicleLogVehicles,
    queryFn: () => api.epVeh01(),
    enabled: Boolean(slug),
  });
}

/** EP-VEH-02: the entries with their totals. The server gives a Vehicle In-charge only their own. */
export function useVehicleLog(slug: string, filters: Omit<EpVeh02Query, 'cursor'>, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).vehicleLogList(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epVeh02({ ...filters, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug) && enabled,
  });
}

/** The keys of docs/09 section 2.2 for EP-VEH-03 and EP-VEH-04. */
function invalidateVehicleLog(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  const keys = queryKeys.branch(slug);
  void queryClient.invalidateQueries({ queryKey: keys.vehicleLog });
  void queryClient.invalidateQueries({ queryKey: keys.transactions });
  void queryClient.invalidateQueries({ queryKey: keys.vehicles });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
}

export function useCreateVehicleLog(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpVeh03Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epVeh03(vars.body, { idempotencyKey: vars.idempotencyKey })),
    onSuccess: () => invalidateVehicleLog(queryClient, slug),
  });
}

export function useVoidVehicleLog(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpVeh04Request }) => api.epVeh04(vars.id, vars.body),
    onSuccess: () => invalidateVehicleLog(queryClient, slug),
  });
}
