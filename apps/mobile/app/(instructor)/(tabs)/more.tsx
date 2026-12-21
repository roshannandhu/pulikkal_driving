import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { StyleSheet, Text, View } from 'react-native';
import { fontFamily } from '../../../src/ui/fonts';

export default function InstructorMoreTabPlaceholder() {
  return (
    <View style={styles.container}>
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        More (F15-S06)
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: space[5] },
  title: { fontFamily: fontFamily.sansSemiBold, fontSize: typeScale.cardTitle.sizePhone, color: colors.text },
});
