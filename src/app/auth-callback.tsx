import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { LogoMark } from '@/components/Logo';
import { useToast } from '@/components/Overlay';
import { GradientButton, TextField } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { completeRedirect, finishUpgradeIfReady, pendingUpgradeEmail, setPassword } from '@/lib/authFlows';
import { friendlyError } from '@/lib/supabase';

/**
 * Target of email confirmation, password reset and Google links: whoisfree://auth/callback (and the older whoisfree://auth-callback).
 * Works when the app was closed (cold start), in the background or already open: useLinkingURL covers all three.
 */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useAuth();
  const [state, setState] = useState<'working' | 'recovery' | 'expired' | 'failed' | 'confirmed'>('working');
  const [detail, setDetail] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    if (!url || done.current || !/auth(-|\/)callback/.test(url)) return;
    done.current = true;
    completeRedirect(url).then((r) => {
      if (r.ok) {
        if (r.type === 'recovery') { setState('recovery'); return; }
        if (r.type === 'signup' || r.type === 'email') toast(t('confirm.done'), 'success');
        if (pendingUpgradeEmail()) {
          // guest confirmed the email of their new account: finish the upgrade before routing (→ profile setup)
          finishUpgradeIfReady().then(async (ok) => { if (ok) { toast(t('upgrade.done'), 'success'); await refresh(); } router.replace('/'); })
            .catch((e) => { toast(friendlyError(e), 'error'); router.replace('/'); });
          return;
        }
        router.replace('/'); return;
      }
      // Email confirmed in the browser on another device / after reinstall: PKCE verifier is missing, but the address IS confirmed.
      if (r.code === 'verifier_missing') { setState('confirmed'); return; }
      setDetail(r.error ?? null);
      // Supabase reports expired / reused links as error=access_denied (+ error_code=otp_expired)
      setState(r.code === 'otp_expired' || r.error === 'access_denied' || /expired|invalid/i.test(r.error ?? '') ? 'expired' : 'failed');
    });
  }, [url, router, refresh, toast]);
  return (
    <View style={s.wrap}>
      <LogoMark size={84} />
      {state === 'working' && <ActivityIndicator color={colors.text} size="large" />}
      {(state === 'expired' || state === 'failed') && (
        <View style={s.card}>
          <Ionicons name="time-outline" size={30} color={colors.text} />
          <Text style={s.h}>{state === 'expired' ? t('auth.linkExpired') : t('auth.linkFailed')}</Text>
          {detail && state === 'failed' && friendlyError(new Error(detail)) !== detail ? <Text style={s.p}>{friendlyError(new Error(detail))}</Text> : null}
          <GradientButton label={t('auth.signIn')} onPress={() => router.replace('/auth/sign-in')} style={{ alignSelf: 'stretch' }} />
          <Text onPress={() => router.replace('/auth/reset')} style={s.link}>{t('auth.forgot')}</Text>
        </View>
      )}
      {state === 'confirmed' && (
        <View style={s.card}>
          <Ionicons name="checkmark-circle" size={34} color={colors.live} />
          <Text style={s.h}>{t('confirm.doneSignIn')}</Text>
          <GradientButton label={t('auth.signIn')} onPress={() => router.replace('/auth/sign-in')} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
      {state === 'recovery' && (
        <View style={s.card}>
          <Text style={s.h}>{t('auth.newPassword')}</Text>
          <TextField value={pw} onChangeText={setPw} secureTextEntry placeholder={t('auth.password')} icon="lock-closed-outline" />
          <GradientButton label={t('common.save')} loading={busy} disabled={pw.length < 8} style={{ alignSelf: 'stretch' }}
            onPress={async () => { setBusy(true); try { await setPassword(pw); toast(t('auth.passwordSaved'), 'success'); router.replace('/'); } catch (e) { toast(friendlyError(e), 'error'); } finally { setBusy(false); } }} />
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, padding: 24, backgroundColor: colors.primary },
  card: { alignSelf: 'stretch', alignItems: 'center', gap: 14, padding: 22, borderRadius: 28, backgroundColor: colors.white },
  h: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.text, textAlign: 'center' },
  p: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  link: { fontFamily: fonts.semibold, color: colors.accent, padding: 6 },
});
