import { useLocalSearchParams } from 'expo-router';
import { JobScreen } from '../../../src/screens/JobScreen';

// MOB-JOB (one job): docs/10 §6.
export default function JobRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <JobScreen jobId={Number(id)} />;
}
