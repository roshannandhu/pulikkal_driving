import type { ColorValue } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export type TabIconName = 'home' | 'students' | 'payments' | 'money' | 'more' | 'car';

export interface TabIconProps {
  name: TabIconName;
  color: ColorValue;
  size?: number;
}

/** 22 dp vector icons rendered via react-native-svg (zero extra icon dependencies). */
export function TabIcon({ name, color, size = 22 }: TabIconProps) {
  switch (name) {
    case 'home':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9.5z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'students':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx={9} cy={8} r={3.5} stroke={color} strokeWidth={2} />
          <Path
            d="M2.5 19.5a6.5 6.5 0 0 1 13 0"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Circle cx={17.5} cy={9.5} r={2.5} stroke={color} strokeWidth={2} />
          <Path
            d="M16.5 19.5a4.5 4.5 0 0 1 5-4.3"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'payments':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x={3} y={5} width={18} height={14} rx={2} stroke={color} strokeWidth={2} />
          <Line x1={3} y1={10} x2={21} y2={10} stroke={color} strokeWidth={2} />
          <Line x1={7} y1={15} x2={12} y2={15} stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'money':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} />
          <Path
            d="M9 8.5h6M9 11.5h6M10.5 8.5c2 0 3 1 3 2.5s-1 2.5-3 2.5H9l4 4"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'car':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5 16l1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Rect x={3} y={15} width={18} height={4} rx={1.5} stroke={color} strokeWidth={2} />
          <Circle cx={7} cy={19} r={1.5} fill={color} />
          <Circle cx={17} cy={19} r={1.5} fill={color} />
        </Svg>
      );
    case 'more':
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx={5} cy={12} r={1.8} fill={color} />
          <Circle cx={12} cy={12} r={1.8} fill={color} />
          <Circle cx={19} cy={12} r={1.8} fill={color} />
        </Svg>
      );
  }
}
