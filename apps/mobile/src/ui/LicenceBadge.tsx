import { colors } from '@pulikkal/shared/tokens';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

// docs/07 section 4, CMP-LPlate licence variant: a black square with a white id-card glyph, beside the
// name of a Licence Only student, in the same place and at the same size (20) as the L plate.
// The glyph is lucide's id-card, drawn with react-native-svg (no icon package).
export function LicenceBadge() {
  return (
    <View style={styles.badge} accessibilityRole="image" accessibilityLabel="Licence Only student">
      <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
        <Rect x={2} y={5} width={20} height={14} rx={2} stroke={colors.white} strokeWidth={2} />
        <Circle cx={9} cy={11} r={2} stroke={colors.white} strokeWidth={2} />
        <Path
          d="M6.17 15a3 3 0 0 1 5.66 0"
          stroke={colors.white}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Path d="M16 10h2" stroke={colors.white} strokeWidth={2} strokeLinecap="round" />
        <Path d="M16 14h2" stroke={colors.white} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 20,
    height: 20,
    borderRadius: 4,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
