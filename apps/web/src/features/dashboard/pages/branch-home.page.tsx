import { useMe } from '../../auth/api';
import { DashPage } from './dash.page';
import { DashInstructorPage } from './dash-instructor.page';

/**
 * Branch home route dispatcher for /b/:slug.
 * Instructors get SCR-DASH-INSTRUCTOR; owner and staff get SCR-DASH.
 */
export function BranchHomePage() {
  const meQuery = useMe();
  if (meQuery.data?.user.role === 'instructor') {
    return <DashInstructorPage />;
  }
  return <DashPage />;
}
