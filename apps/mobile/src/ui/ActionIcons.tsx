import { colors, radius } from '@pulikkal/shared/tokens';
import { StyleSheet, type ColorValue } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { PressScale } from '../motion/PressScale';

export type ActionIconName = 'call' | 'whatsapp';

const GLYPH_SIZE = 22;

interface GlyphProps {
  name: ActionIconName;
  color: ColorValue;
}

// Drawn on a 24 grid with 2 px strokes, like TabIcon (D-080, docs/10 section 2).
// Call: a handset of two pads and a curved handle. WhatsApp: a chat bubble with a small handset inside.
function ActionGlyph({ name, color }: GlyphProps) {
  if (name === 'call') {
    return (
      <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
        <Rect x={2.5} y={3} width={5.5} height={3.5} rx={1.5} stroke={color} strokeWidth={2} />
        <Rect x={16.5} y={16.75} width={3.5} height={5.5} rx={1.5} stroke={color} strokeWidth={2} />
        <Path
          d="M5.25 6.5C5.25 14.5 9.5 19.5 16.5 19.5"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 21l3.12-2.54A8.5 8.5 0 1 1 11.26 19.97z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Rect x={8.5} y={8} width={3.5} height={2.2} rx={1} stroke={color} strokeWidth={1.5} />
      <Rect x={12.5} y={12.6} width={2.4} height={3.4} rx={1} stroke={color} strokeWidth={1.5} />
      <Path
        d="M10.25 10.2C10.25 13 11.2 14.3 12.5 14.3"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export interface ActionIconButtonProps {
  name: ActionIconName;
  label: string;
  onPress: () => void;
}

/** A 44 × 44 dp touch target with one glyph and its accessibility label (docs/10 section 11). */
export function ActionIconButton({ name, label, onPress }: ActionIconButtonProps) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.button}
    >
      <ActionGlyph name={name} color={name === 'call' ? colors.text : colors.whatsapp} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
