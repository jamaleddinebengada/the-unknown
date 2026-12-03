import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useToast } from '@/components/Overlay';
import { startGuest } from '@/lib/authFlows';
import { friendlyError } from '@/lib/supabase';
import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { IntroArt } from '@/components/IntroArt';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GradientButton } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { getLanguage, t, type TKey } from '@/i18n';

const SLIDES = [{ key: '1' }, { key: '2' }, { key: '3' }, { key: '4' }];

/** Four onboarding screens, then sign-up / sign-in. */
export default function Intro() {
  const [starting, setStarting] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [i, setI] = useState(0);
  const list = useRef<FlatList>(null);
  const last = i === SLIDES.length - 1;
  const artH = Math.min(height * 0.48, 420);

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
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
      <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>
        <View style={s.dots}>{SLIDES.map((x, k) => <View key={x.key} style={[s.dot, k === i && s.dotOn]} />)}</View>
        {last ? (
          <>
            <GradientButton label={t('intro.go')} arrow loading={starting} onPress={async () => { setStarting(true); try { await startGuest(); router.replace('/'); } catch (e) { toast(friendlyError(e), 'error'); } finally { setStarting(false); } }} />
            <Pressable onPress={() => router.push('/auth/sign-up')} style={s.emailBtn} accessibilityRole="button"><Ionicons name="mail-outline" size={18} color={colors.text} /><Text style={s.emailT}>{t('intro.withEmail')}</Text></Pressable>
            <Pressable onPress={() => router.push('/auth/sign-in')} style={{ alignSelf: 'center', padding: 8 }}><Text style={s.link}>{t('intro.signIn')}</Text></Pressable>
            <Text style={s.legal}>{t('intro.adults')}</Text>
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable onPress={() => list.current?.scrollToIndex({ index: SLIDES.length - 1 })} hitSlop={10}><Text style={s.skip}>{t('common.skip')}</Text></Pressable>
            <Pressable onPress={() => list.current?.scrollToIndex({ index: i + 1 })} style={s.next} accessibilityRole="button" accessibilityLabel={t('common.continue')}>
              <Ionicons name={getLanguage() === 'ar' ? 'arrow-back' : 'arrow-forward'} size={24} color={colors.text} />
            </Pressable>
          </View>
        )}
        <Pressable onPress={() => router.push('/language')} style={{ alignSelf: 'center' }} hitSlop={8}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name="globe-outline" size={15} color={colors.textMuted} /><Text style={s.lang}>{getLanguage().toUpperCase()}</Text></View></Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  emailBtn: { height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.white },
  emailT: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  art: { alignItems: 'center', justifyContent: 'center', borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  copy: { paddingHorizontal: 28, paddingTop: 28, gap: 10 },
  title: { fontFamily: fonts.extrabold, fontSize: 32, color: colors.text, letterSpacing: -0.8 },
  body: { fontFamily: fonts.medium, fontSize: 17, lineHeight: 25, color: colors.textMuted },
  footer: { paddingHorizontal: 24, gap: 14 },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 26, backgroundColor: colors.text },
  next: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  skip: { fontFamily: fonts.semibold, fontSize: 15, color: colors.textMuted },
  link: { fontFamily: fonts.bold, fontSize: 15, color: colors.text, textDecorationLine: 'underline' },
  legal: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  lang: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textMuted },
});
