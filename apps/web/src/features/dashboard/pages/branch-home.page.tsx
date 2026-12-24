import { useMe } from '../../auth/api';
import { VehicleLogPage } from '../../vehicle-log/pages/vehicle-log.page';
import { DashPage } from './dash.page';
import { DashInstructorPage } from './dash-instructor.page';

/**
 * Branch home route dispatcher for /b/:slug (docs/09 section 3). Each role is named (D-109):
 * instructors get SCR-DASH-INSTRUCTOR, the Vehicle In-charge SCR-VEHICLE-LOG, owner and staff
 * SCR-DASH. A role that is not named gets nothing.
 */
export function BranchHomePage() {
  const role = useMe().data?.user.role;
  switch (role) {
    case 'instructor':
      return <DashInstructorPage />;
    case 'vehicle_incharge':
      return <VehicleLogPage />;
    case 'super_admin':
    case 'staff':
      return <DashPage />;
    default:
      return null;
  }
}
