import type {
  EpWa03Request,
  EpWa04Request,
  EpWa06Query,
  EpWa10Request,
  EpWa11Request,
  EpWa13Request,
  WaTemplateKind,
} from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

export function useWaStatus(slug: string, refetchIntervalMs: number | false = 30_000) {
  return useQuery({
    queryKey: queryKeys.branch(slug).waStatus,
    queryFn: () => api.epWa01(),
    enabled: Boolean(slug),
    refetchInterval: refetchIntervalMs,
  });
}

/** EP-WA-14 (D-097): the link state of the branch's number, read while a link dialog is open. */
export function useBranchLink(
  slug: string,
  enabled: boolean,
  refetchIntervalMs: number | false = 2_000,
) {
  return useQuery({
    queryKey: queryKeys.branch(slug).waLink,
    queryFn: () => api.epWa14(),
    enabled: Boolean(slug) && enabled,
    refetchInterval: refetchIntervalMs,
    retry: false,
  });
}

/** EP-WA-15 (D-148): staff pause or resume their branch's number; the card updates from the answer. */
export function usePauseSending(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paused: boolean) => api.epWa15({ paused }),
    onSuccess: (status) => queryClient.setQueryData(queryKeys.branch(slug).waStatus, status),
  });
}

/** EP-WA-16 (D-148): staff ask the gateway to log their branch's number out. */
export function useDisconnectSender(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.epWa16(),
    onSuccess: (status) => queryClient.setQueryData(queryKeys.branch(slug).waStatus, status),
  });
}

/** EP-WA-13 (D-097): branch staff start linking their own branch's number. */
export function useStartBranchLink(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EpWa13Request) => api.epWa13(body),
    onSuccess: (state) => {
      queryClient.setQueryData(queryKeys.branch(slug).waLink, state);
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).waStatus });
    },
  });
}

export function useWaTemplates(slug: string) {
  return useQuery({
    queryKey: queryKeys.branch(slug).waTemplates,
    queryFn: () => api.epWa02(),
    enabled: Boolean(slug),
  });
}

export function useSaveWaTemplate(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { kind: WaTemplateKind; body: EpWa03Request }) =>
      api.epWa03(vars.kind, vars.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).waTemplates });
    },
  });
}

export function usePreviewWaTemplate(
  slug: string,
  kind: WaTemplateKind,
  body: EpWa04Request,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['b', slug, 'wa', 'preview', kind, body.body ?? '', body.student_id ?? null] as const,
    queryFn: () => api.epWa04(kind, body),
    enabled: Boolean(slug) && enabled,
    retry: false,
    staleTime: 10_000,
  });
}

export function useWaMessages(slug: string, filters: Omit<EpWa06Query, 'cursor'>) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).waOutbox(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epWa06({
        ...filters,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug),
  });
}

export function useStudentMessages(slug: string, studentId: number | null) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).studentMessages(studentId ?? 0),
    queryFn: ({ pageParam }) =>
      api.epStu15(studentId!, pageParam ? { cursor: pageParam } : undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug) && studentId !== null && studentId > 0,
  });
}

function invalidateWaQueries(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).wa });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'students'] });
}

export function useRetryWaMessage(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epWa07(id),
    onSuccess: () => invalidateWaQueries(queryClient, slug),
  });
}

export function useCancelWaMessage(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epWa08(id),
    onSuccess: () => invalidateWaQueries(queryClient, slug),
  });
}

export function useMarkWaMessageSent(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epWa09(id),
    onSuccess: () => invalidateWaQueries(queryClient, slug),
  });
}

export function useWaEstimate(slug: string, count: number, enabled: boolean) {
  return useQuery({
    queryKey: ['b', slug, 'wa', 'estimate', count] as const,
    queryFn: () => api.epWa12({ count: String(count) }),
    enabled: Boolean(slug) && enabled && count >= 1 && count <= 5000,
    retry: false,
  });
}

export function useAnnounce(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpWa10Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epWa10(vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_res, vars) => {
      if (!vars.body.dry_run) {
        invalidateWaQueries(queryClient, slug);
      }
    },
  });
}

export function useSendTemplate(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpWa11Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epWa11(vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_res, vars) => {
      if (!vars.body.dry_run) {
        invalidateWaQueries(queryClient, slug);
      }
    },
  });
}
