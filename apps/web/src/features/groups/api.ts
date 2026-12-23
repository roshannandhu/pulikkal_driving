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
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some((g) => g.wa_status === 'creating') ? 5000 : false;
    },
  });
}

export function useGroupDetail(slug: string, groupId: number | null) {
  return useQuery({
    queryKey: queryKeys.branch(slug).groupDetail(groupId ?? 0),
    queryFn: () => api.epGrp03(groupId!),
    enabled: Boolean(slug) && groupId !== null && groupId > 0,
    retry: false,
    // Read again while something is on its way: the group being created, or a member being added (D-103).
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      const moving =
        data.group.wa_status === 'creating' || data.members.some((m) => m.add_queued_at !== null);
      return moving ? 5000 : false;
    },
  });
}

function invalidateGroups(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).groups });
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).students });
  void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).wa });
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

export function useCreateWaGroup(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.epGrp07(id),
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

/** BR-GRP-11, D-096: staff say who is in the WhatsApp group now (or not). */
export function useMarkGroupMembersAdded(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpGrp09Request }) => api.epGrp09(vars.id, vars.body),
    onSuccess: () => invalidateGroups(queryClient, slug),
  });
}
