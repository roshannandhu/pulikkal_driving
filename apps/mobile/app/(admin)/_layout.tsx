import { colors } from '@pulikkal/shared/tokens';
import { Redirect, Stack } from 'expo-router';
import { useSession } from '../../src/session';
import { HeaderMeta } from '../../src/ui/HeaderMeta';

export default function AdminLayout() {
  const session = useSession();

  if (session.status === 'signed_out' || !session.user) {
    return <Redirect href="/login" />;
  }

  if (session.user.role !== 'super_admin') {
    return <Redirect href="/" />;
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.black },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '700' },
        headerRight: () => <HeaderMeta />,
      }}
    >
      <Stack.Screen name="overview" options={{ headerTitle: 'Both branches' }} />
    </Stack>
  );
}
