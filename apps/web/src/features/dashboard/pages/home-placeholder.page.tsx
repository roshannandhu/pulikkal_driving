import { useParams } from 'react-router';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { useMe } from '../../auth/api';
import { ROLE_LABELS } from '../../auth/labels';
import { getBranchShortName } from '../../../lib/branch-url';

export interface HomePlaceholderPageProps {
  area: 'admin' | 'branch';
}

/**
 * Temporary single-card home placeholder for Stage F07 (docs/14 §16 note F07).
 * Replaced by SCR-DASH / SCR-DASH-INSTRUCTOR in Stage F09 and SCR-ADMIN-OVERVIEW in Stage F13.
 */
export function HomePlaceholderPage({ area }: HomePlaceholderPageProps) {
  const { slug } = useParams();
  const meQuery = useMe();
  const user = meQuery.data?.user;
  const branches = meQuery.data?.branches ?? [];
  const currentBranch = area === 'branch' ? branches.find((b) => b.slug === slug) : undefined;

  if (!user) return null;

  const title =
    area === 'admin'
      ? 'Overview'
      : user.role === 'instructor'
        ? `Hello, ${user.name}`
        : 'Dashboard';

  const branchLabel =
    area === 'admin'
      ? 'Owner view (all branches)'
      : currentBranch
        ? `${currentBranch.name} (${getBranchShortName(currentBranch)})`
        : slug ?? '—';

  return (
    <div className="space-y-5">
      <div className="min-w-0">
        <h1 className="truncate text-[22px] font-bold leading-[1.2] tracking-[-0.02em] text-text md:text-[26px]">
          {title}
        </h1>
        <p className="mt-1 truncate text-[13px] text-text-secondary">{branchLabel}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Signed in</CardTitle>
        </CardHeader>
        <CardBody>
        <dl className="grid grid-cols-1 gap-4 text-[14px] sm:grid-cols-3">
          <div>
            <dt className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
              Name
            </dt>
            <dd className="mt-1 font-semibold text-text">{user.name}</dd>
          </div>
          <div>
            <dt className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
              Role
            </dt>
            <dd className="mt-1 font-semibold text-text">{ROLE_LABELS[user.role]}</dd>
          </div>
          <div>
            <dt className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
              Branch
            </dt>
            <dd className="mt-1 font-semibold text-text">{branchLabel}</dd>
          </div>
        </dl>
        </CardBody>
      </Card>
    </div>
  );
}
