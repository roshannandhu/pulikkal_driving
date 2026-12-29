import type {
  EpGrp02Request,
  EpGrp04Request,
  EpGrp05Request,
  EpGrp08Request,
  EpGrp09Request,
  EpGrp10Request,
} from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

export function useGroups(slug: string, archived = false) {
  return useQuery({
    queryKey: queryKeys.branch(slug).groupsList(archived),
    queryFn: () => api.epGrp01({ archived: archived ? 'yes' : 'no' }),
    enabled: Boolean(slug),
  });
}

/** `poll`: read again every 5 s, while "Check who joined" waits for the gateway (BR-GRP-14, D-113). */
export function useGroupDetail(slug: string, groupId: number | null, poll = false) {
  return useQuery({
    queryKey: queryKeys.branch(slug).groupDetail(groupId ?? 0),
    queryFn: () => api.epGrp03(groupId!),
    enabled: Boolean(slug) && groupId !== null && groupId > 0,
    retry: false,
    // Read again while something is on its way: a member being added (D-103) or a check (D-113).
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      return poll || data.members.some((m) => m.add_queued_at !== null) ? 5000 : false;
    },
  });
}

function invalidateGroups(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).groups });
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).students });
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).wa });
  // GROUP_TO_ADD, GROUP_WRONG_GENDER and STUDENT_NO_GROUP count what these calls change (D-129).
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).alerts });
}

export function useCreateBatchPeriod(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpGrp02Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epGrp02(vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => invalidateGroups(queryClient, slug),
  });
}

export function useUpdateGroup(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpGrp04Request }) =>
      api.epGrp04(vars.id, vars.body),
    onSuccess: () => invalidateGroups(queryClient, slug),
  });
}

export function useCheckGroupMembers(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epGrp11(vars.id, { idempotencyKey: vars.idempotencyKey })),
    onSuccess: () => invalidateGroups(queryClient, slug),
  });
}

export function useAddGroupMembers(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpGrp05Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epGrp05(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => invalidateGroups(queryClient, slug),
  });
}

export function useRemoveGroupMember(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { groupId: number; studentId: number }) =>
      api.epGrp06(vars.groupId, vars.studentId),
    onSuccess: () => invalidateGroups(queryClient, slug),
  });
}

export function useSendGroupInvites(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpGrp08Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epGrp08(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_data, vars) => {
      if (!vars.body.dry_run) {
        invalidateGroups(queryClient, slug);
      }
    },
  });
}

/** "Add on WhatsApp" (BR-GRP-13, D-103): the school's number adds the chosen To-add members. */
export function useAddOnWhatsApp(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpGrp10Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epGrp10(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (data, vars) => {
      // The answer is the group as it is now, so the rows show "Adding" at once.
      queryClient.setQueryData(queryKeys.branch(slug).groupDetail(vars.id), {
        group: data.group,
        members: data.members,
      });
      invalidateGroups(queryClient, slug);
    },
  });
}

/**
 * "Place waiting students" (BR-GRP-15, EP-GRP-12, D-129). `dryRun` lists who would be placed; the real
 * call places them. The two answers differ: `count` and `students`, or `placed`, `steps` and `remaining`.
 */
export function usePlaceWaiting(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; dryRun: boolean; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epGrp12(vars.id, { dry_run: vars.dryRun }, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_data, vars) => {
      if (!vars.dryRun) invalidateGroups(queryClient, slug);
    },
  });
}

/** "Bring in {n} not joined" (BR-GRP-16, EP-GRP-13, D-129). Same shape rule as `usePlaceWaiting`. */
export function useBringIn(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; dryRun: boolean; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epGrp13(vars.id, { dry_run: vars.dryRun }, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_data, vars) => {
      if (!vars.dryRun) invalidateGroups(queryClient, slug);
    },
  });
}

/** BR-GRP-11, D-096: staff say who is in the WhatsApp group now (or not). */
export function useMarkGroupMembersAdded(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpGrp09Request }) => api.epGrp09(vars.id, vars.body),
    onSuccess: () => invalidateGroups(queryClient, slug),
  });
}
