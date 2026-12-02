import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { CatIcon } from '@/components/CatIcon';
import { LogoMark } from '@/components/Logo';
import { Pulse } from '@/components/wif';
import { colors, fonts } from '@/constants/theme';
import { t } from '@/i18n';

function Ring({ size, delay }: { size: number; delay: number }) {
  const v = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => { if (!reduce) v.set(withDelay(delay, withRepeat(withTiming(1, { duration: 2600, easing: Easing.out(Easing.quad) }), -1))); }, [delay, reduce, v]);
  const st = useAnimatedStyle(() => ({ opacity: reduce ? 0.35 : 0.55 * (1 - v.value), transform: [{ scale: reduce ? 1 : 0.4 + v.value * 0.6 }] }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: colors.white }, st]} />;
}
function Float({ children, style, delay = 0 }: { children: React.ReactNode; style: object; delay?: number }) {
  const rm = useReducedMotion();
  const y = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => { if (!reduce) y.set(withDelay(delay, withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), -1, true))); }, [delay, reduce, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * y.value }] }));
  return <Animated.View entering={rm ? undefined : ZoomIn.delay(150 + delay / 4).springify()} style={[{ position: 'absolute' }, style, st]}>{children}</Animated.View>;
}
const Person = ({ size = 58, live }: { size?: number; live?: boolean }) => (
  <View style={[a.person, { width: size, height: size, borderRadius: size / 2 }]}>
    <Ionicons name="person" size={size * 0.5} color={colors.text} />
    {live && <View style={a.liveDot}><Pulse size={10} /></View>}
  </View>
);
const Pill = ({ icon, text, green }: { icon: keyof typeof Ionicons.glyphMap; text: string; green?: boolean }) => (
  <View style={a.pill}>{green ? <Pulse size={8} /> : <Ionicons name={icon} size={14} color={colors.text} />}<Text style={a.pillT}>{text}</Text></View>
);

/** Vector illustrations for the four onboarding slides (no emoji, no stock photos). */
export function IntroArt({ index, size }: { index: number; size: number }) {
  const rm = useReducedMotion();
  const c = size / 2;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Ring size={size} delay={0} /><Ring size={size} delay={900} /><Ring size={size} delay={1800} />
      <View style={[a.core, { width: size * 0.62, height: size * 0.62, borderRadius: size * 0.31 }]} />
      {index === 0 && (
        <>
          <Animated.View entering={rm ? undefined : FadeIn}><LogoMark size={size * 0.3} bg={colors.white} /></Animated.View>
          <Float style={{ left: c - size * 0.46, top: size * 0.1 }}><Person live /></Float>
          <Float style={{ right: c - size * 0.48, top: size * 0.3 }} delay={400}><Person size={50} live /></Float>
          <Float style={{ left: c - size * 0.34, bottom: size * 0.06 }} delay={800}><Person size={46} /></Float>
          <Float style={{ right: size * 0.02, bottom: size * 0.12 }} delay={300}><Pill icon="location" text={t('intro.pill.near')} green /></Float>
        </>
      )}
      {index === 1 && (
        <>
          <Float style={{ left: c - size * 0.36, top: c - 40 }}><Person size={78} live /></Float>
          <Float style={{ right: c - size * 0.36, top: c - 40 }} delay={500}><Person size={78} live /></Float>
          <Animated.View entering={rm ? undefined : ZoomIn.delay(500).springify()} style={a.bubble}><Ionicons name="chatbubbles" size={30} color={colors.text} /></Animated.View>
          <Float style={{ bottom: size * 0.08 }} delay={200}><Pill icon="checkmark-circle" text={t('intro.pill.match')} /></Float>
        </>
      )}
      {index === 2 && (
        <View style={a.grid}>
          {['coffee', 'padel', 'hiking', 'cinema', 'football', 'travel', 'gaming', 'networking', 'music'].map((id, k) => (
            <Animated.View key={id} entering={rm ? undefined : ZoomIn.delay(80 * k).springify()} style={a.tile}><CatIcon id={id} size={size * 0.1} /></Animated.View>
          ))}
        </View>
      )}
      {index === 3 && (
        <>
          <Animated.View entering={rm ? undefined : ZoomIn.springify()} style={a.shield}><MaterialCommunityIcons name="shield-check" size={size * 0.18} color={colors.text} /></Animated.View>
          <Float style={{ left: size * 0.02, top: size * 0.16 }}><Pill icon="navigate-circle" text={t('intro.pill.area')} /></Float>
          <Float style={{ right: size * 0.02, bottom: size * 0.16 }} delay={500}><Pill icon="time" text={t('intro.pill.expires')} /></Float>
        </>
      )}
    </View>
  );
}
const a = StyleSheet.create({
  core: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.35)' },
  person: { backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.white, shadowColor: colors.text, shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  liveDot: { position: 'absolute', right: 1, bottom: 1, padding: 3, borderRadius: 10, backgroundColor: colors.white },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.white, shadowColor: colors.text, shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  pillT: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  bubble: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.primary },
  grid: { width: '78%', flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  tile: { width: '28%', aspectRatio: 1, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', shadowColor: colors.text, shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
  shield: { width: '36%', aspectRatio: 1, borderRadius: 999, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
});
