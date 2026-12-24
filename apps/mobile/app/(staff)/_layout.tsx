import { colors } from '@pulikkal/shared/tokens';
import { Redirect, Stack } from 'expo-router';
import { mayOpenStaffTabs } from '../../src/lib/roles';
import { useSession } from '../../src/session';

export default function StaffLayout() {
  const session = useSession();

  if (session.status === 'signed_out' || !session.user) {
    return <Redirect href="/login" />;
  }

  // docs/10 §5 (D-109): this guard admits staff and a Super Admin with a chosen branch, and nobody else.
  // Everyone else goes to the index gate, which sends each role to its own screen.
  if (!mayOpenStaffTabs(session.user.role, session.selectedBranchSlug)) {
    return <Redirect href="/" />;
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
