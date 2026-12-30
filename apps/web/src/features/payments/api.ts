import type {
  DuesQuery,
  EpPay08Request,
  EpPay11Request,
  EpPay15Request,
  PaymentsQuery,
  RecordPaymentRequest,
  RecordRefundRequest,
  VoidPaymentRequest,
} from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';
import { sendReceiptForWhatsApp } from './receipt-upload';

export function usePayments(slug: string, filters: Omit<PaymentsQuery, 'cursor'>) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).paymentsList(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epPay01({
        ...filters,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug),
  });
}

export function useReceipt(slug: string, paymentId: number | null) {
  return useQuery({
    queryKey: queryKeys.branch(slug).paymentDetail(paymentId ?? 0),
    queryFn: () => api.epPay04(paymentId!),
    enabled: Boolean(slug) && paymentId !== null && paymentId > 0,
    retry: false,
  });
}

export function useDues(slug: string, filters: Omit<DuesQuery, 'cursor'>) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).dues(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epPay06({
        ...filters,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug),
  });
}

function invalidateMoneyQueries(queryClient: ReturnType<typeof useQueryClient>, slug: string, studentId?: number) {
  const keys = queryKeys.branch(slug);
  void queryClient.invalidateQueries({ queryKey: keys.payments });
  void queryClient.invalidateQueries({ queryKey: keys.dues() });
  void queryClient.invalidateQueries({ queryKey: keys.students });
  if (studentId) {
    void queryClient.invalidateQueries({ queryKey: keys.studentDetail(studentId) });
  }
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
  void queryClient.invalidateQueries({ queryKey: keys.cash });
  void queryClient.invalidateQueries({ queryKey: keys.wa });
}

export function useRecordPayment(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      studentId: number;
      body: RecordPaymentRequest;
      idempotencyKey: string;
    }) =>
      withIdempotencyRetry(() =>
        api.epPay02(vars.studentId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (res, vars) => {
      invalidateMoneyQueries(queryClient, slug, vars.studentId);
      void sendReceiptForWhatsApp(queryClient, slug, res.payment.id, res.message);
    },
  });
}

export function useRecordRefund(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      studentId: number;
      body: RecordRefundRequest;
      idempotencyKey: string;
    }) =>
      withIdempotencyRetry(() =>
        api.epPay03(vars.studentId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_res, vars) => {
      invalidateMoneyQueries(queryClient, slug, vars.studentId);
    },
  });
}

export function useVoidPayment(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { paymentId: number; studentId?: number; body: VoidPaymentRequest }) =>
      api.epPay05(vars.paymentId, vars.body),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).paymentDetail(res.payment.id) });
      invalidateMoneyQueries(queryClient, slug, res.payment.student.id);
    },
  });
}

export function useRemindStudent(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { studentId: number; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epPay07(vars.studentId, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).dues() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).wa });
    },
  });
}

export function useRemindMany(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpPay08Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epPay08(vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_res, vars) => {
      if (!vars.body.dry_run) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).dues() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).wa });
      }
    },
  });
}

export function useCashWithInstructors(slug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.branch(slug).cashWithInstructors,
    queryFn: () => api.epPay10(),
    enabled: Boolean(slug) && enabled,
  });
}

export function useMarkCashReceived(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: EpPay11Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epPay11(vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => {
      const keys = queryKeys.branch(slug);
      void queryClient.invalidateQueries({ queryKey: keys.cash });
      void queryClient.invalidateQueries({ queryKey: keys.payments });
    },
  });
}

export function useCashHandovers(slug: string, instructorStaffId: number | null) {
  const filters =
    instructorStaffId !== null && instructorStaffId > 0
      ? { instructor_staff_id: String(instructorStaffId) }
      : {};
  return useQuery({
    queryKey: queryKeys.branch(slug).cashHandovers(filters),
    queryFn: () => api.epPay12(filters),
    enabled: Boolean(slug) && instructorStaffId !== null && instructorStaffId > 0,
  });
}

// Collections of instructors that wait for approval (EP-PAY-13 to 15, BR-FEE-19, D-133).
/** EP-PAY-13 (D-133): the waiting collections, 50 a page, refetched with the dashboard (D-139). */
export function usePendingCollections(slug: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).collectionsPending,
    queryFn: ({ pageParam }) => api.epPay13({ status: 'pending', ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug),
    refetchInterval: 60_000,
  });
}

/** What a decision changes (docs/09 section 2.2): the request list, the alert, the student and the dashboard. */
function invalidateCollectionQueries(queryClient: ReturnType<typeof useQueryClient>, slug: string) {
  const keys = queryKeys.branch(slug);
  void queryClient.invalidateQueries({ queryKey: keys.collections });
  void queryClient.invalidateQueries({ queryKey: keys.alerts });
  void queryClient.invalidateQueries({ queryKey: keys.students });
  void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
}

export function useApproveCollection(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epPay14(vars.id, { idempotencyKey: vars.idempotencyKey })),
    onSuccess: (res) => {
      const keys = queryKeys.branch(slug);
      void sendReceiptForWhatsApp(queryClient, slug, res.payment.id, res.message);
      invalidateCollectionQueries(queryClient, slug);
      // An approval makes the payment, its message and, for cash, the hand-over.
      void queryClient.invalidateQueries({ queryKey: keys.payments });
      void queryClient.invalidateQueries({ queryKey: keys.dues() });
      void queryClient.invalidateQueries({ queryKey: keys.cash });
      void queryClient.invalidateQueries({ queryKey: keys.wa });
    },
  });
}

export function useRejectCollection(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: EpPay15Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epPay15(vars.id, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: () => invalidateCollectionQueries(queryClient, slug),
  });
}
