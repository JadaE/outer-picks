// Trimmed from Galaxy Gridiron's ui.tsx: only what the Picks screen uses (Stars, Header, Card, Tap, T).
import React, { createContext, useContext, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, useWindowDimensions, type PressableProps } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { useInsets as useSafeAreaInsets } from './safe';
import { C, T as TYPE, titleSize } from './theme';
import { InfoButton, InfoKey } from './screens/Info';

export type Me = { user_id: string; username: string; display_name?: string; avatar?: string };
export type Ctx = { me: Me; leagueName: string; openLeagues: () => void; go: (tab: string) => void };
export const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

export type TapProps = Omit<PressableProps, 'accessibilityLabel'> & (
  | { label: string; accessibilityLabel?: string }
  | { label?: string; accessibilityLabel: string }
) & { pressedOpacity?: number };

/** Shared accessible button wrapper: enforces role="button", a spoken label, hitSlop, and pressed feedback. */
export function Tap({
  label,
  accessibilityLabel,
  accessibilityRole = 'button',
  hitSlop = 6,
  pressedOpacity = 0.72,
  style,
  ...rest
}: TapProps) {
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={hitSlop}
      style={state => [
        typeof style === 'function' ? style(state) : style,
        state.pressed && pressedOpacity < 1 ? { opacity: pressedOpacity } : null,
      ]}
      {...rest}
    />
  );
}

export function Stars({ w, h, n = 40, seed = 7 }: { w: number; h: number; n?: number; seed?: number }) {
  const stars = useMemo(() => {
    let s = seed; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, r: rnd() * 1.3 + 0.3, o: rnd() * 0.7 + 0.25 }));
  }, [w, h, n, seed]);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill as any} pointerEvents="none">
      {stars.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#fff" opacity={p.o} />)}
    </Svg>
  );
}

export function Header({ title, subtitle, right, pill, info }: { title: string; subtitle?: string; right?: React.ReactNode; pill?: string; info?: InfoKey }) {
  const { width } = useWindowDimensions();
  const { leagueName, openLeagues } = useApp();
  const insets = useSafeAreaInsets();
  const [hh, setHh] = useState(160);
  return (
    <LinearGradient colors={['#2A1B5E', '#151A3A', C.bg]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={[s.header, { paddingTop: Math.max(44, insets.top + 14) }]}
      onLayout={e => { const h = Math.ceil(e.nativeEvent.layout.height); if (Math.abs(h - hh) > 2) setHh(h); }}>
      <LinearGradient colors={['rgba(198,76,255,0.35)', 'rgba(198,76,255,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.9 }} style={StyleSheet.absoluteFill} />
      <Stars w={width} h={hh} />
      {pill ? (
        <Tap onPress={openLeagues} label="Switch league or player" style={s.leaguePill}>
          <Text style={s.leaguePillTxt} numberOfLines={1}>{pill}</Text>
        </Tap>
      ) : (
        <Tap onPress={openLeagues} label={`Switch league, current ${leagueName}`} style={s.leaguePill}>
          <Text style={s.leaguePillTxt} numberOfLines={1}>{leagueName} ▾</Text>
        </Tap>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={[s.title, { flexShrink: 1, fontSize: titleSize(width) }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{title}</Text>{info ? <InfoButton k={info} /> : null}</View>
          {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
    </LinearGradient>
  );
}

export function Card({ title, emoji, children, accent, right, style }: { title?: string; emoji?: string; children: React.ReactNode; accent?: string; right?: React.ReactNode; style?: any }) {
  return (
    <View style={[s.card, accent ? { borderColor: accent + '66' } : null, style]}>
      {accent ? <LinearGradient colors={[accent + '30', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} /> : null}
      {title ? (
        <View style={s.cardHead}>
          <Text style={s.cardTitle}>{emoji ? emoji + '  ' : ''}{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export const T = {
  body: { color: C.text, fontSize: TYPE.md, lineHeight: 20 } as const,
  sub: { color: C.sub, fontSize: TYPE.sm, lineHeight: 17 } as const,
  big: { color: C.text, fontSize: 28, fontWeight: '800' } as const,
};

export const s = StyleSheet.create({
  header: { paddingTop: 44, paddingHorizontal: 16, paddingBottom: 20, overflow: 'hidden' },
  leaguePill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 10, maxWidth: '90%' },
  leaguePillTxt: { color: C.text, fontSize: TYPE.sm, fontWeight: '600' },
  title: { color: C.text, fontSize: TYPE.xxl, fontWeight: '800', letterSpacing: 0.3 },
  subtitle: { color: '#C9C3F5', fontSize: 13, marginTop: 3 },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  cardTitle: { color: C.text, fontSize: 15, fontWeight: '700', flexShrink: 1, paddingRight: 8 },
});
