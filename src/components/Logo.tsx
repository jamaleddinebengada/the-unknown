import Svg, { Circle, Line } from 'react-native-svg';
import { colors } from '@/constants/theme';

/** WhoIsFree mark: radar rings, clock hands, two people dots (same as the app icon). */
export function LogoMark({ size = 56, color = colors.text, bg = colors.primary }: { size?: number; color?: string; bg?: string | null }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {bg ? <Circle cx="50" cy="50" r="50" fill={bg} /> : null}
      <Circle cx="50" cy="50" r="30" stroke={color} strokeWidth="5.5" fill="none" />
      <Circle cx="50" cy="50" r="19.5" stroke={color} strokeWidth="5" fill="none" />
      <Line x1="50" y1="50" x2="50" y2="31" stroke={color} strokeWidth="5" strokeLinecap="round" />
      <Line x1="50" y1="50" x2="62.6" y2="53" stroke={color} strokeWidth="5" strokeLinecap="round" />
      <Circle cx="50" cy="50" r="3.6" fill={color} />
      <Circle cx="27" cy="30.7" r="6.5" fill="#FFFFFF" stroke={color} strokeWidth="2.6" />
      <Circle cx="74.6" cy="67.2" r="6.5" fill="#FFFFFF" stroke={color} strokeWidth="2.6" />
    </Svg>
  );
}
