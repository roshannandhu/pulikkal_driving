import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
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

  if (session.user.role === 'super_admin') {
    return <Redirect href="/(admin)/overview" />;
  }

  if (session.user.role === 'instructor') {
    return <Redirect href="/(instructor)/(tabs)" />;
  }

  return <Redirect href="/(staff)/(tabs)" />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.black,
    padding: space[4],
  },
  text: {
    fontSize: typeScale.body.sizePhone,
    color: colors.white,
  },
});
