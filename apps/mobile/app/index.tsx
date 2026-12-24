import { colors, space } from '@pulikkal/shared/tokens';
import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { homeRouteOf } from '../src/lib/roles';
import { useSession } from '../src/session';

export default function IndexGate() {
  const session = useSession();

  if (session.status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.red} />
      </View>
    );
  }

  if (session.status === 'signed_out' || !session.user) {
    return <Redirect href="/login" />;
  }

  // docs/10 §4 step 6 (D-109): the four roles are named one by one; any other role goes to MOB-LOGIN.
  const home = homeRouteOf(session.user.role);
  if (!home) {
    return <Redirect href={{ pathname: '/login', params: { denied: '1' } }} />;
  }
  return <Redirect href={home} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.black,
    padding: space[4],
  },
});
