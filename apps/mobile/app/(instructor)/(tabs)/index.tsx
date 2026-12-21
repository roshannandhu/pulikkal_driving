import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { StyleSheet, Text, View } from 'react-native';
import { useSession } from '../../../src/session';
import { fontFamily } from '../../../src/ui/fonts';

export default function InstructorHomePlaceholder() {
  const session = useSession();
  return (
    <View style={styles.container}>
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        My students (placeholder)
      </Text>
      <Text style={styles.sub} maxFontSizeMultiplier={1.3}>
        Signed in as {session.user?.name ?? 'Instructor'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: space[5], gap: space[2] },
  title: { fontFamily: fontFamily.display, fontSize: typeScale.pageTitle.sizePhone, fontWeight: '700', color: colors.text },
  sub: { fontFamily: fontFamily.sans, fontSize: typeScale.body.sizePhone, color: colors.textMuted },
});
