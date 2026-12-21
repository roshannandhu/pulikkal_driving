import type {
  DuesQuery,
  EpPay08Request,
  EpPay11Request,
  PaymentsQuery,
  RecordPaymentRequest,
  RecordRefundRequest,
  VoidPaymentRequest,
} from '@pulikkal/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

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
    onSuccess: (_res, vars) => {
      invalidateMoneyQueries(queryClient, slug, vars.studentId);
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
