import type {
  BulkCommitRequest,
  BulkValidateRequest,
  CreateStudentRequest,
  DeleteStudentRequest,
  DiscountRequest,
  EpStu24Request,
  EpStu25Request,
  LearnersPassedRequest,
  LearnersTestDateRequest,
  StaffQuery,
  StudentsQuery,
  TestDateRequest,
  UpdateStudentRequest,
} from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';
import { sendReceiptForWhatsApp } from '../payments/receipt-upload';

const THIRTY_SECONDS_MS = 30_000;
const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function useStudents(slug: string, filters: Omit<StudentsQuery, 'cursor'> = {}) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).studentsList(filters as Record<string, unknown>),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.epStu01({
        ...filters,
        limit: filters.limit ?? '50',
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    staleTime: THIRTY_SECONDS_MS,
    enabled: Boolean(slug),
  });
}

export function useStaff(slug: string, query: StaffQuery = {}) {
  return useQuery({
    queryKey: queryKeys.branch(slug).staffList(query as Record<string, unknown>),
    queryFn: () => api.epStf01(query),
    staleTime: FIVE_MINUTES_MS,
    enabled: Boolean(slug),
  });
}

export function useStudentSearch(slug: string, q: string) {
  const trimmed = q.trim();
  return useQuery({
    queryKey: queryKeys.branch(slug).search(trimmed),
    queryFn: () => api.epDash04({ q: trimmed }),
    enabled: Boolean(slug) && trimmed.length >= 2,
    staleTime: THIRTY_SECONDS_MS,
  });
}

export function useStudent(slug: string, id: number | null) {
  return useQuery({
    queryKey: queryKeys.branch(slug).studentDetail(id ?? 0),
    queryFn: () => api.epStu03(id!),
    enabled: Boolean(slug) && id !== null && id > 0,
    staleTime: THIRTY_SECONDS_MS,
  });
}

export function useCreateStudent(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { body: CreateStudentRequest; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epStu02(args.body, { idempotencyKey: args.idempotencyKey })),
    onSuccess: (res) => {
      const bk = queryKeys.branch(slug);
      // D-138: a first payment's receipt goes with its WhatsApp message.
      void sendReceiptForWhatsApp(queryClient, slug, res.payment?.id, res.message);
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: bk.payments });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: bk.wa });
    },
  });
}

/** EP-STU-23 (D-136): the waiting students, refetched with the dashboard (every 60 s). */
/** EP-STU-23 (D-136): the waiting students, 50 a page ("Show more" reads the next, D-139). */
export function usePendingStudents(slug: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).pendingStudentsList('pending'),
    queryFn: ({ pageParam }) => api.epStu23({ status: 'pending', ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug) && enabled,
    refetchInterval: 60_000,
  });
}

/** EP-STU-24 (D-136): what an approval changes (docs/09 section 2.2). */
export function useApprovePendingStudent(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpStu24Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epStu24(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      for (const queryKey of [
        bk.pendingStudents,
        bk.students,
        ['b', slug, 'dashboard'],
        bk.alerts,
        bk.groups,
        bk.wa,
        bk.collections,
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

/** EP-STU-25 (D-136). */
export function useRejectPendingStudent(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpStu25Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epStu25(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      for (const queryKey of [bk.pendingStudents, ['b', slug, 'dashboard'], bk.alerts]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useUpdateStudent(slug: string, id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateStudentRequest) => api.epStu04(id, body),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      // A gender edit can leave a student in a group of the other gender: GROUP_WRONG_GENDER (D-129).
      void queryClient.invalidateQueries({ queryKey: bk.alerts });
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: bk.groups });
    },
  });
}

export function useArchiveStudent(slug: string, id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => api.epStu05(id, { reason }),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: bk.groups });
    },
  });
}

/**
 * D-120: the student goes with their payments, classes, messages and group place. Their own
 * queries are dropped, not refetched (a refetch answers NOT_FOUND), and only once the profile has
 * left the screen: a profile still on screen asks again for a query that was dropped under it.
 */
export function useDeleteStudent(slug: string, id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: DeleteStudentRequest) => api.epStu22(id, body),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      const cache = queryClient.getQueryCache();
      const profile = cache.find({ queryKey: bk.studentDetail(id) });
      const forget = () => {
        queryClient.removeQueries({ queryKey: bk.studentDetail(id) });
        queryClient.removeQueries({ queryKey: [...bk.students, id] }); // classes, history, messages
        queryClient.removeQueries({ queryKey: bk.paymentsList({ student_id: String(id) }) });
        void queryClient.invalidateQueries({ queryKey: bk.students });
        void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
        void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
        void queryClient.invalidateQueries({ queryKey: bk.groups });
        void queryClient.invalidateQueries({ queryKey: bk.payments });
        void queryClient.invalidateQueries({ queryKey: bk.cash });
        void queryClient.invalidateQueries({ queryKey: bk.wa });
        void queryClient.invalidateQueries({ queryKey: bk.safety });
        void queryClient.invalidateQueries({ queryKey: bk.alerts });
      };
      if (!profile?.isActive()) {
        forget();
        return;
      }
      const stop = cache.subscribe((event) => {
        if (event.type === 'observerRemoved' && event.query === profile && !profile.isActive()) {
          stop();
          forget();
        }
      });
    },
  });
}

export function useRestoreStudent(slug: string, id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.epStu06(id),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: bk.groups });
    },
  });
}

export function useStudentHistory(slug: string, id: number) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).studentHistory(id),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.epStu14(id, pageParam ? { cursor: pageParam } : undefined),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled: Boolean(slug) && id > 0,
    staleTime: THIRTY_SECONDS_MS,
  });
}

export function useValidateImport(_slug: string) {
  return useMutation({
    mutationFn: (body: BulkValidateRequest) => api.epStu09(body),
  });
}

export function useCommitImport(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkCommitRequest) => api.epStu10(body),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: bk.payments });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: bk.wa });
    },
  });
}

export function useMarkLearnersPassed(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: LearnersPassedRequest; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epStu07(vars.body, { idempotencyKey: vars.idempotencyKey })),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: bk.groups });
      void queryClient.invalidateQueries({ queryKey: bk.wa });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
    },
  });
}

export function useSetTestDate(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: TestDateRequest; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epStu08(vars.body, { idempotencyKey: vars.idempotencyKey })),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
    },
  });
}

/** BR-STU-21, D-106: the learner's test date of one or many students. */
export function useSetLearnersTestDate(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: LearnersTestDateRequest; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epStu21(vars.body, { idempotencyKey: vars.idempotencyKey })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).students });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
    },
  });
}

/** BR-FEE-18, D-095: the whole discount of one student; the fee to pay moves by the difference. */
export function useGiveDiscount(slug: string, id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: DiscountRequest; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epStu17(id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => {
      const bk = queryKeys.branch(slug);
      void queryClient.invalidateQueries({ queryKey: bk.students });
      void queryClient.invalidateQueries({ queryKey: bk.payments });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: bk.studentHistory(id) });
    },
  });
}

/** BR-STU-16: the folders of past students, one for each instructor. */
export function usePastFolders(slug: string) {
  return useQuery({
    queryKey: queryKeys.branch(slug).pastFolders,
    queryFn: () => api.epStu16(),
    staleTime: THIRTY_SECONDS_MS,
    enabled: Boolean(slug),
  });
}
