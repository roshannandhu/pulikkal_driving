import type { EpRep01Query, ReportKind } from '@pulikkal/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

export function useReport(
  slug: string,
  kind: ReportKind | null,
  query: EpRep01Query,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.branch(slug).reports(kind ?? '', query as Record<string, unknown>),
    queryFn: () => api.epRep01(kind!, query),
    enabled: Boolean(slug) && kind !== null && enabled,
  });
}
