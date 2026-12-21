import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { fontFamily } from '../../../../src/ui/fonts';

export default function PayStudentPlaceholder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerTitle: 'Record payment' }} />
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        Record payment for student #{id} (Stage F16)
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: space[5] },
  title: { fontFamily: fontFamily.sansSemiBold, fontSize: typeScale.cardTitle.sizePhone, color: colors.text },
});
