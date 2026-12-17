// Логотип POLARIS: вместо буквы «O» — компас (как в макете и на сайте).

import { Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/theme';

export function Compass({ size = 24, color = colors.navy }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={12} cy={12} r={9.6} fill="none" stroke={color} strokeWidth={1.7} />
      <Path d="M12 2.8 14.1 12h-4.2z" fill={colors.burgundy} />
      <Path d="M12 21.2 9.9 12h4.2z" fill={colors.burgundy} />
      <Path d="M2.8 12 12 9.9v4.2z" fill={color} />
      <Path d="M21.2 12 12 14.1V9.9z" fill={color} />
    </Svg>
  );
}

export function Logo({ size = 28, color = colors.navy }: { size?: number; color?: string }) {
  const text = { fontSize: size, fontWeight: '900' as const, color, letterSpacing: 0.5, lineHeight: size * 1.1 };
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="POLARIS" style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={text}>P</Text>
      <View style={{ marginHorizontal: size * 0.03 }}>
        <Compass size={size * 0.92} color={color} />
      </View>
      <Text style={text}>LARIS</Text>
    </View>
  );
}
