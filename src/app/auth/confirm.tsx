import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as IntentLauncher from 'expo-intent-launcher';
import { AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthFrame } from '@/components/AuthForm';
import { useToast } from '@/components/Overlay';
import { GradientButton } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { t } from '@/i18n';
import { canResend, noteResend, pendingEmail, resendConfirmation, tryFinishSignup } from '@/lib/authFlows';
import { friendlyError } from '@/lib/supabase';
import { haptic } from '@/utils/format';

/**
 * Email confirmation. Works even when the link opens in the browser: the email is confirmed on Supabase's side,
 * and when the user comes back, the app signs in with the credentials kept in memory (never stored).
 */
export default function Confirm() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ email?: string }>();
  const email = pendingEmail() ?? params.email ?? '';
  const [busy, setBusy] = useState(false);
  const [cool, setCool] = useState(60);
  const checking = useRef(false);

  const check = useCallback(async (silent: boolean) => {
    if (checking.current) return; checking.current = true;
    if (!silent) setBusy(true);
    try {
      const ok = await tryFinishSignup();
      if (ok) { haptic.success(); toast(t('confirm.done'), 'success'); router.replace('/'); }
      else if (!silent) toast(pendingEmail() ? t('confirm.notYet') : t('confirm.signInManually'), 'info');
    } catch (e) { if (!silent) toast(friendlyError(e), 'error'); }
    finally { checking.current = false; setBusy(false); }
  }, [router, toast]);

  // When the user comes back from the mail app / browser, check automatically.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(true); });
    const poll = setInterval(() => { if (AppState.currentState === 'active') check(true); }, 6000);
    return () => { sub.remove(); clearInterval(poll); };
  }, [check]);
  useEffect(() => { if (cool <= 0) return; const id = setTimeout(() => setCool((c) => c - 1), 1000); return () => clearTimeout(id); }, [cool]);

  const openMail = async () => {
    try {
      if (Platform.OS === 'android') await IntentLauncher.startActivityAsync('android.intent.action.MAIN', { category: 'android.intent.category.APP_EMAIL', flags: 0x10000000 });
      else await Linking.openURL('message://');
    } catch { toast(t('confirm.noMailApp'), 'info'); }
  };
  return (
    <AuthFrame title={t('confirm.title')} subtitle={t('confirm.body', { email })} icon="mail-unread-outline">
      <View style={s.steps}>
        {(['confirm.step1', 'confirm.step2', 'confirm.step3'] as const).map((k, i) => (
          <View key={k} style={s.step}><View style={s.num}><Text style={s.numT}>{i + 1}</Text></View><Text style={s.stepT}>{t(k)}</Text></View>
        ))}
      </View>
      <Pressable onPress={openMail} style={s.ghost} accessibilityRole="button"><Ionicons name="mail-open-outline" size={18} color={colors.text} /><Text style={s.ghostT}>{t('confirm.openMail')}</Text></Pressable>
      <GradientButton icon="checkmark-circle" label={t('confirm.check')} loading={busy} onPress={() => check(false)} />
      <Pressable disabled={cool > 0 || !email} style={[s.ghost, (cool > 0 || !email) && { opacity: 0.5 }]} accessibilityRole="button"
        onPress={async () => {
          const wait = canResend(email);
          if (wait > 0) { toast(t('confirm.resendLimit', { min: Math.ceil(wait / 60) }), 'info'); return; }
          try { await resendConfirmation(email); noteResend(email); setCool(60); toast(t('confirm.resent'), 'success'); } catch (e) { toast(friendlyError(e), 'error'); }
        }}>
        <Ionicons name="refresh" size={18} color={colors.text} />
        <Text style={s.ghostT}>{cool > 0 ? t('confirm.resendIn', { s: cool }) : t('confirm.resend')}</Text>
      </Pressable>
      <Text style={s.hint}>{t('confirm.spam')}</Text>
      <View style={s.links}>
        <Text onPress={() => router.replace({ pathname: '/auth/sign-up', params: { email } })} style={s.link}>{t('confirm.wrongEmail')}</Text>
        <Text onPress={() => router.replace('/auth/sign-in')} style={s.link}>{t('confirm.backToLogin')}</Text>
      </View>
    </AuthFrame>
  );
}
const s = StyleSheet.create({
  steps: { gap: 10, padding: 16, borderRadius: 20, backgroundColor: colors.cream },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  numT: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.text },
  stepT: { flex: 1, fontFamily: fonts.semibold, fontSize: 14.5, color: colors.text },
  ghost: { height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.white },
  ghostT: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  hint: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textMuted, textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.accent, padding: 6 },
});
