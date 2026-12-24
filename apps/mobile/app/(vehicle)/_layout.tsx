import { colors } from '@pulikkal/shared/tokens';
import { Redirect, Stack } from 'expo-router';
import { useSession } from '../../src/session';

// docs/10 §5 (D-109): the Vehicle In-charge's own route group. Its guard names the one role it lets in;
// everyone else goes to the index gate, which sends each role to its own screen.
export default function VehicleLayout() {
  const session = useSession();

  if (session.status === 'signed_out' || !session.user) {
    return <Redirect href="/login" />;
  }

  if (session.user.role !== 'vehicle_incharge') {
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
