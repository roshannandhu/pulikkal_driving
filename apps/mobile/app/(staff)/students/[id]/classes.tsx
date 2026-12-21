import { useLocalSearchParams } from 'expo-router';
import { ClassTapScreen } from '../../../../src/screens/ClassTapScreen';

// MOB-CLASS-TAP for staff and Super Admin (docs/10 section 3).
export default function StaffStudentClassesRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ClassTapScreen studentId={Number(id)} viewer="staff" />;
}
