import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '@/constants/theme';
import { t } from '@/i18n';
import { authProviders } from '@/lib/supabase';
import { LogoMark } from './Logo';
import { IconButton } from './ui';

/** Shared frame for sign-in / sign-up / reset / confirm: yellow header with the mark, white sheet. */
export function AuthFrame({ title, subtitle, icon, children }: { title: string; subtitle?: string; icon?: keyof typeof Ionicons.glyphMap; children: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.primary }} behavior="padding">{/* Android edge-to-edge does not resize the window for the keyboard, so pad on both platforms */}
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <LinearGradient colors={[colors.primary, '#FFE45C']} style={[s.head, { paddingTop: insets.top + 6 }]}>
          <View style={s.headRow}>
            <IconButton name="chevron-back" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/intro'))} />
          </View>
          <View style={s.mark}>
            {icon ? <View style={s.iconBubble}><Ionicons name={icon} size={34} color={colors.text} /></View> : <LogoMark size={74} bg={colors.white} />}
          </View>
          <View style={[s.blob, { right: -40, top: 30 }]} /><View style={[s.blob, { left: -30, bottom: -20, width: 90, height: 90 }]} />
        </LinearGradient>
        <View style={[s.sheet, { paddingBottom: insets.bottom + 28 }]}>
          <Text style={s.title}>{title}</Text>
          {subtitle ? <Text style={s.sub}>{subtitle}</Text> : null}
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Shown only if Google sign-in is switched on in Supabase (checked live). */
export function GoogleButton({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => { authProviders().then((p) => setEnabled(p.google)); }, []);
  if (!enabled) return null;
  return (
    <>
      <Pressable onPress={onPress} disabled={busy} style={({ pressed }) => [s.google, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={t('auth.google')}>
        <Svg width={20} height={20} viewBox="0 0 48 48">
          <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
          <Path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
          <Path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
          <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
        </Svg>
        <Text style={s.gText}>{busy ? '…' : t('auth.google')}</Text>
      </Pressable>
      <OrLine />
    </>
  );
}
export function OrLine() {
  return <View style={s.or}><View style={s.line} /><Text style={s.orText}>{t('common.or')}</Text><View style={s.line} /></View>;
}
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const s = StyleSheet.create({
  head: { height: 250, overflow: 'hidden' },
  headRow: { paddingHorizontal: 12, flexDirection: 'row' },
  mark: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 26 },
  iconBubble: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  blob: { position: 'absolute', width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.28)' },
  sheet: { flex: 1, marginTop: -28, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: colors.white, paddingHorizontal: 24, paddingTop: 28, gap: 16 },
  title: { fontFamily: fonts.extrabold, fontSize: 28, color: colors.text, letterSpacing: -0.6 },
  sub: { fontFamily: fonts.medium, fontSize: 15, color: colors.textMuted, lineHeight: 22, marginTop: -6 },
  google: { height: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  gText: { fontFamily: fonts.semibold, fontSize: 15.5, color: colors.text },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  orText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
});
