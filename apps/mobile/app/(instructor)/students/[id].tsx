import { useLocalSearchParams } from 'expo-router';
import { ClassTapScreen } from '../../../src/screens/ClassTapScreen';

// MOB-CLASS-TAP for an instructor (docs/10 section 3).
export default function InstructorStudentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ClassTapScreen studentId={Number(id)} viewer="instructor" />;
}
