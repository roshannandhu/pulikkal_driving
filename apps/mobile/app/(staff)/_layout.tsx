import { colors } from '@pulikkal/shared/tokens';
import { Redirect, Stack } from 'expo-router';
import { useSession } from '../../src/session';

export default function StaffLayout() {
  const session = useSession();

  if (session.status === 'signed_out' || !session.user) {
    return <Redirect href="/login" />;
  }

  if (session.user.role === 'instructor') {
    return <Redirect href="/(instructor)/(tabs)" />;
  }

  if (session.user.role === 'super_admin' && !session.selectedBranchSlug) {
    return <Redirect href="/(admin)/overview" />;
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.black },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}
