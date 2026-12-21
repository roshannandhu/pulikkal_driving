import {
  epAud01QuerySchema,
  epAud01ResponseSchema,
  errorMessage,
  errorStatus,
  todayIST,
  type EpAud01Query,
} from '@pulikkal/shared';
import { MockHttpError, type RouteEntry } from './types';

export const auditRoutes: RouteEntry[] = [
  {
    ep: 'EP-AUD-01',
    method: 'GET',
    path: '/api/audit',
    branchScoped: true,
    query: epAud01QuerySchema,
    response: epAud01ResponseSchema,
    run({ query, branch }) {
      const q = query as EpAud01Query;
      const limit = q.limit ? Number(q.limit) : 50;
      if (q.cursor !== undefined && !/^\d+$/.test(q.cursor)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { cursor: 'Invalid cursor' },
        });
      }
      const offset = q.cursor ? Number(q.cursor) : 0;
      const needle = q.q?.trim().toLowerCase() ?? '';

      const filtered = branch!.activity.filter((row) => {
        const day = todayIST(new Date(row.at));
        if (q.from && day < q.from) return false;
        if (q.to && day > q.to) return false;
        if (q.action && row.action !== q.action) return false;
        if (q.entity && row.entity !== q.entity) return false;
        if (needle) {
          const hay = [row.summary, row.actor_name, row.action, row.entity, row.student?.name ?? '']
            .join(' ')
            .toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      });

      const items = filtered.slice(offset, offset + limit).map((a) => structuredClone(a));
      const nextCursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor: nextCursor };
    },
  },
];
