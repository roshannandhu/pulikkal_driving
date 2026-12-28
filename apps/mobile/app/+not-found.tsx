import { colors } from '@pulikkal/shared/tokens';
import { Stack, useRouter } from 'expo-router';
import { View } from 'react-native';
import { resetToRoute } from '../src/lib/back-navigation';
import { homeRouteOf } from '../src/lib/roles';
import { useSession } from '../src/session';
import { EmptyState } from '../src/ui/EmptyState';

/** An address that does not exist (docs/10 section 9): a bad link or an old notification. */
export default function NotFoundScreen() {
  const router = useRouter();
  const session = useSession();
  const home = homeRouteOf(session.user?.role) ?? '/login';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
      <Stack.Screen options={{ headerShown: false }} />
      <EmptyState
        message="This page does not exist."
        actionLabel="Go home"
        onAction={() => resetToRoute(router, home)}
      />
    </View>
  );
}
