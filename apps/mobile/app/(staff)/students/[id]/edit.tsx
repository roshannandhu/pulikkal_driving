import { useLocalSearchParams } from 'expo-router';
import { StudentFormScreen } from '../../../../src/screens/StudentFormScreen';

// MOB-STUDENT-FORM (edit), opened from the profile's "Edit details" action.
export default function EditStudentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <StudentFormScreen mode="edit" studentId={Number(id)} />;
}
