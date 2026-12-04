import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useToast } from '@/components/Overlay';
import { google, startGuest } from '@/lib/authFlows';
import { authProviders, friendlyError } from '@/lib/supabase';
import Svg, { Path } from 'react-native-svg';
import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { IntroArt } from '@/components/IntroArt';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GradientButton } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { getLanguage, t, type TKey } from '@/i18n';

const SLIDES = [{ key: '1' }, { key: '2' }, { key: '3' }, { key: '4' }];

function GoogleG() {
  return (
    <Svg width={19} height={19} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
      <Path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </Svg>
  );
}

/** Welcome: swipeable slides; the four entry actions stay visible on every slide (guest first — never forced to register). */
export default function Intro() {
  const [starting, setStarting] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [i, setI] = useState(0);
  const list = useRef<FlatList>(null);
  const [gBusy, setGBusy] = useState(false);
  const artH = Math.min(height * 0.36, 330);
  const onGoogle = async () => {
    setGBusy(true);
    try {
      if (!(await authProviders()).google) { toast(t('intro.googleOff'), 'info'); return; }
      if (await google()) router.replace('/');
    } catch (e) { toast(friendlyError(e), 'error'); } finally { setGBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <Pressable onPress={() => router.push('/language')} style={[s.langChip, { top: insets.top + 10 }]} hitSlop={8} accessibilityRole="button" accessibilityLabel="Language">
        <Ionicons name="globe-outline" size={15} color={colors.text} /><Text style={s.lang}>{getLanguage().toUpperCase()}</Text>
      </Pressable>
      <FlatList ref={list} data={SLIDES} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyExtractor={(x) => x.key}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ index }) => (
          <View style={{ width }}>
            <LinearGradient colors={[colors.primary, '#FFE45C']} style={[s.art, { height: artH + insets.top, paddingTop: insets.top }]}>
              {i === index ? <IntroArt index={index} size={Math.min(width - 48, artH - 30)} /> : null}
            </LinearGradient>
            <View style={s.copy}>
              <Text style={s.title}>{t(`intro.${index + 1}.title` as TKey)}</Text>
              <Text style={s.body}>{t(`intro.${index + 1}.body` as TKey)}</Text>
            </View>
          </View>
        )} />
      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={s.dots}>{SLIDES.map((x, k) => <Pressable key={x.key} hitSlop={6} onPress={() => list.current?.scrollToIndex({ index: k })}><View style={[s.dot, k === i && s.dotOn]} /></Pressable>)}</View>
        {/* 1 — primary: instant guest access, no email / password / phone */}
        <GradientButton testID="intro-start" label={t('intro.startNow')} icon="flash" loading={starting} disabled={starting} style={{ marginTop: 2 }}
          onPress={async () => { setStarting(true); try { await startGuest(); router.replace('/'); } catch (e) { toast(friendlyError(e), 'error'); } finally { setStarting(false); } }} />
        {/* 2 — Google (optional) */}
        <Pressable testID="intro-google" onPress={onGoogle} disabled={gBusy} style={({ pressed }) => [s.outline, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={t('auth.google')}>
          <GoogleG />
          <Text style={s.outlineT}>{gBusy ? '…' : t('auth.google')}</Text>
        </Pressable>
        {/* 3 — email account (optional) */}
        <Pressable testID="intro-signup" onPress={() => router.push('/auth/sign-up')} style={({ pressed }) => [s.outline, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Ionicons name="mail-outline" size={19} color={colors.text} /><Text style={s.outlineT}>{t('intro.createAccount')}</Text>
        </Pressable>
        {/* 4 — sign in */}
        <Pressable testID="intro-signin" onPress={() => router.push('/auth/sign-in')} style={{ alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 12 }} accessibilityRole="button">
          <Text style={s.link}>{t('intro.signInShort')}</Text>
        </Pressable>
        <Text style={s.legal}>{t('intro.guestNote')}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  outline: { height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.white },
  outlineT: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  langChip: { position: 'absolute', right: 16, zIndex: 5, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.75)' },
  art: { alignItems: 'center', justifyContent: 'center', borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  copy: { paddingHorizontal: 28, paddingTop: 18, gap: 6 },
  title: { fontFamily: fonts.extrabold, fontSize: 27, color: colors.text, letterSpacing: -0.8 },
  body: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 22, color: colors.textMuted },
  footer: { paddingHorizontal: 24, gap: 10 },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 26, backgroundColor: colors.text },
  next: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  skip: { fontFamily: fonts.semibold, fontSize: 15, color: colors.textMuted },
  link: { fontFamily: fonts.bold, fontSize: 15, color: colors.text, textDecorationLine: 'underline' },
  legal: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  lang: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
});
