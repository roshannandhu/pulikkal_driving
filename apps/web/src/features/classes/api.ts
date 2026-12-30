import {
  ApiError,
  type EnrolRequest,
  type EpCls02Request,
  type EpCls03Request,
  type EpPay09Request,
  type InstructorStageRequest,
  type StudentLite,
} from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { queryKeys } from '../../lib/query-keys';

/**
 * A refusal with FORBIDDEN means a switch was turned off after the screen loaded: read the signed-in
 * user again so the control disappears (docs/09 SCR-MY-STUDENTS, D-093).
 */
function refreshMeOnForbidden(queryClient: ReturnType<typeof useQueryClient>) {
  return (err: unknown) => {
    if (err instanceof ApiError && err.code === 'FORBIDDEN') {
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    }
  };
}

function isStudentLite(item: unknown): item is StudentLite {
  return Boolean(item && typeof item === 'object' && 'classes' in item && !('money' in item));
}

/**
 * The instructor's "Students" (D-136): every current student of the branch, so every page is read
 * (200 at a time, the largest page of `05` §1), not only the first 50 (D-139).
 */
export function useMyStudents(slug: string, q?: string) {
  const filters = q ? { q } : {};
  return useQuery({
    queryKey: queryKeys.branch(slug).studentsList({ role: 'instructor', ...filters }),
    queryFn: async () => {
      const items: StudentLite[] = [];
      let cursor: string | undefined;
      do {
        const res = await api.epStu01({ ...filters, limit: '200', ...(cursor ? { cursor } : {}) });
        items.push(...res.items.filter(isStudentLite));
        cursor = res.next_cursor ?? undefined;
      } while (cursor);
      return { items, next_cursor: null };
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
 * Instructor fee collection (EP-PAY-09, BR-FEE-15, D-073). Since D-133 it is a request that waits for
 * approval: nothing is recorded yet, so payments, dues and messages are not read again (docs/09 §2.2).
 */
export function useCollectFee(slug: string) {
  const queryClient = useQueryClient();
  const keys = queryKeys.branch(slug);

  return useMutation({
    mutationFn: (vars: { studentId: number; body: EpPay09Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epPay09(vars.studentId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onError: refreshMeOnForbidden(queryClient),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: keys.students });
      void queryClient.invalidateQueries({ queryKey: keys.studentDetail(vars.studentId) });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: keys.collections });
      void queryClient.invalidateQueries({ queryKey: keys.alerts });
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
    mutationFn: (vars: { studentId: number; body: EpCls03Request; idempotencyKey: string }) =>
      withIdempotencyRetry(() =>
        api.epCls03(vars.studentId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onError: refreshMeOnForbidden(queryClient),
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

/**
 * The instructor sets the stage of a current student of the branch (EP-STU-18, BR-STU-17, D-092).
 */
export function useSetProgress(slug: string) {
  const queryClient = useQueryClient();
  const keys = queryKeys.branch(slug);

  return useMutation({
    mutationFn: (vars: {
      studentId: number;
      body: InstructorStageRequest;
      idempotencyKey: string;
    }) =>
      withIdempotencyRetry(() =>
        api.epStu18(vars.studentId, vars.body, { idempotencyKey: vars.idempotencyKey }),
      ),
    onError: refreshMeOnForbidden(queryClient),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: keys.students });
      void queryClient.invalidateQueries({ queryKey: keys.studentDetail(vars.studentId) });
      void queryClient.invalidateQueries({ queryKey: keys.groups });
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: keys.wa });
    },
  });
}

/**
 * The instructor adds a student at the standard fee (EP-STU-19, BR-STU-19, D-094).
 */
export function useEnrolStudent(slug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (vars: { body: EnrolRequest; idempotencyKey: string }) =>
      withIdempotencyRetry(() => api.epStu19(vars.body, { idempotencyKey: vars.idempotencyKey })),
    onError: refreshMeOnForbidden(queryClient),
    // D-136: the request writes only the waiting record, which the instructor's dashboard lists.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['b', slug, 'dashboard'] });
    },
  });
}
