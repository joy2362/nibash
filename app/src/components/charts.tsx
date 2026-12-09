import React from 'react';
import { View, Animated, Easing, Platform } from 'react-native';
import Svg, { Circle, Path, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
import { colors } from '../theme';
import { resolveColor } from './primitives';

export function Donut({
  legend, size = 88, stroke = 16, children,
}: { legend: { name: string; color: string; pct: number }[]; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = size / 2 - stroke / 2 - 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const gap = legend.length > 1 ? 3 : 0;
  let offsetAcc = 0;
  const segs = legend.length ? legend : [];
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: 'absolute' }}>
        <Circle cx={c} cy={c} r={r} stroke={colors.neutral800} strokeWidth={stroke} fill="none" />
        {segs.map((seg, i) => {
          const len = Math.max(0, (seg.pct / 100) * circumference - gap);
          const dasharray = `${len} ${circumference - len}`;
          const dashoffset = -offsetAcc;
          offsetAcc += (seg.pct / 100) * circumference;
          return (
            <Circle
              key={i}
              cx={c}
              cy={c}
              r={r}
              stroke={resolveColor(seg.color)}
              strokeWidth={stroke}
              strokeLinecap={legend.length > 1 ? 'butt' : 'round'}
              fill="none"
              strokeDasharray={dasharray}
              strokeDashoffset={dashoffset}
              transform={`rotate(-90 ${c} ${c})`}
            />
          );
        })}
      </Svg>
      {children}
    </View>
  );
}

/** Smooth area chart. Pass `width` from an onLayout measurement to fill a card. */
export function Sparkline({ values, width = 280, height = 90 }: { values: number[]; width?: number; height?: number }) {
  const max = Math.max(...values, 1);
  const n = Math.max(values.length - 1, 1);
  const pad = 6;
  const pts = values.map((v, i) => [pad + i * ((width - pad * 2) / n), height * 0.9 - (v / max) * (height * 0.75)]);
  // Catmull-Rom → cubic bezier for a smooth curve.
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  const area = `${d} L${pts[pts.length - 1][0]},${height} L${pts[0][0]},${height} Z`;
  const last = pts[pts.length - 1];
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <SvgGradient id="spark" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.accent} stopOpacity={0.35} />
          <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
        </SvgGradient>
      </Defs>
      <Path d={area} fill="url(#spark)" />
      <Path d={d} fill="none" stroke={colors.accent} strokeWidth={2.5} strokeLinecap="round" />
      <Circle cx={last[0]} cy={last[1]} r={6} fill={colors.accent} opacity={0.25} />
      <Circle cx={last[0]} cy={last[1]} r={3.5} fill={colors.accent} />
    </Svg>
  );
}

function Bar({ h, delay, highlight }: { h: number; delay: number; highlight: boolean }) {
  const v = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: Math.max(3, h), duration: 600, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [h]);
  return (
    <Animated.View
      style={{
        width: '72%',
        height: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
        backgroundColor: highlight ? colors.accent : colors.accent700,
        borderRadius: 6,
      }}
    />
  );
}

export function BarChart({ bars, height = 90 }: { bars: { h: number; label: string }[]; height?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height }}>
      {bars.map((b, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
          <Bar h={b.h} delay={i * 60} highlight={i === bars.length - 1} />
        </View>
      ))}
    </View>
  );
}

export const IS_NATIVE = Platform.OS !== 'web';
