import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { fontFamily } from '../../../src/ui/fonts';

export default function SafetyPlaceholder() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerTitle: 'Road Safety Class' }} />
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        Road Safety Class (Stage F17)
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: space[5] },
  title: { fontFamily: fontFamily.sansSemiBold, fontSize: typeScale.cardTitle.sizePhone, color: colors.text },
});
