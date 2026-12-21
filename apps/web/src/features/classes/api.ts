import type {
  EpCls02Request,
  EpCls03Request,
  EpPay09Request,
  StudentLite,
} from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

function isStudentLite(item: unknown): item is StudentLite {
  return Boolean(item && typeof item === 'object' && 'classes' in item && !('money' in item));
}

export function useMyStudents(slug: string, q?: string) {
  const filters = q ? { q } : {};
  return useQuery({
    queryKey: queryKeys.branch(slug).studentsList({ role: 'instructor', ...filters }),
    queryFn: async () => {
      const res = await api.epStu01(q ? { q } : undefined);
      return {
        items: res.items.filter(isStudentLite),
        next_cursor: res.next_cursor,
      };
    },
    enabled: Boolean(slug),
  });
}

export function useClassLog(slug: string, studentId: number | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.branch(slug).studentClasses(studentId ?? 0),
    queryFn: () => api.epCls01(studentId!),
    enabled: Boolean(slug) && studentId !== null && studentId > 0 && enabled,
  });
}

export interface MarkClassVariables {
  studentId: number;
  body: EpCls02Request;
  idempotencyKey: string;
}

export function useMarkClass(slug: string) {
  const queryClient = useQueryClient();
  const keys = queryKeys.branch(slug);

  return useMutation({
    mutationFn: ({ studentId, body, idempotencyKey }: MarkClassVariables) =>
      withIdempotencyRetry(() => api.epCls02(studentId, body, { idempotencyKey })),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: keys.studentClasses(vars.studentId) });
      void queryClient.invalidateQueries({ queryKey: keys.studentDetail(vars.studentId) });
      void queryClient.invalidateQueries({ queryKey: keys.students });
      void queryClient.invalidateQueries({ queryKey: keys.dashboardInstructor });
    },
  });
}

/**
 * Instructor fee collection (EP-PAY-09, BR-FEE-15, D-073).
 */
export function useCollectFee(slug: string) {
  const queryClient = useQueryClient();
  const keys = queryKeys.branch(slug);

  return useMutation({
    mutationFn: (vars: {
      studentId: number;
      body: EpPay09Request;
      idempotencyKey: string;
    }) =>
      withIdempotencyRetry(() =>
        api.epPay09(vars.studentId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: keys.students });
      void queryClient.invalidateQueries({ queryKey: keys.studentDetail(vars.studentId) });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: keys.payments });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: keys.cash });
      void queryClient.invalidateQueries({ queryKey: keys.wa });
    },
  });
}

/**
 * Add extra classes with their fee (EP-CLS-03, BR-CLS-11, D-073).
 */
export function useAddExtraClasses(slug: string) {
  const queryClient = useQueryClient();
  const keys = queryKeys.branch(slug);

  return useMutation({
    mutationFn: (vars: {
      studentId: number;
      body: EpCls03Request;
      idempotencyKey: string;
    }) =>
      withIdempotencyRetry(() =>
        api.epCls03(vars.studentId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: keys.students });
      void queryClient.invalidateQueries({ queryKey: keys.studentDetail(vars.studentId) });
      void queryClient.invalidateQueries({ queryKey: keys.studentClasses(vars.studentId) });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: keys.wa });
    },
  });
}
