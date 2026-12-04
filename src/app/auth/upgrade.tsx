import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthFrame, GoogleButton } from '@/components/AuthForm';
import { useToast } from '@/components/Overlay';
import { GradientButton, TextField } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { t, type TKey } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { canResend, finishUpgradeIfReady, linkGoogle, noteResend, pendingUpgradeEmail, resendUpgrade, startUpgrade } from '@/lib/authFlows';
import { friendlyError } from '@/lib/supabase';
import { validateSignup, type SignupErrors } from '@/lib/validation';

function Check({ on, onPress, children, error, testID }: { on: boolean; onPress: () => void; children: ReactNode; error?: string; testID?: string }) {
  return (
    <View>
      <Pressable onPress={onPress} testID={testID} style={s.check} accessibilityRole="checkbox" accessibilityState={{ checked: on }} hitSlop={6}>
        <View style={[s.box, on && s.boxOn, !!error && !on && { borderColor: colors.danger }]}>{on && <Ionicons name="checkmark" size={16} color={colors.text} />}</View>
        <Text style={s.checkT}>{children}</Text>
      </Pressable>
      {!!error && !on && <Text style={s.err}>{t(error as TKey)}</Text>}
    </View>
  );
}
const Err = ({ k }: { k?: string }) => (k ? <Text style={s.err}>{t(k as TKey)}</Text> : null);

/**
 * Turns the temporary guest into a permanent account WITHOUT a new user id: everything the guest did
 * (settings, interests, AI companion conversations) stays. Email → confirmation link → password → profile setup (date of birth, 18+).
 */
export default function Upgrade() {
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [tried, setTried] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(pendingUpgradeEmail());
  const sending = useRef(false);

  const input = { firstName: 'Guest', email, password, confirm, adult, terms }; // the name is asked in profile setup
  const live = tried ? validateSignup(input) : errors;

  // While waiting for the email: check every 5 s and when the app comes back to the foreground.
  useEffect(() => {
    if (!sentTo) return;
    let stop = false;
    const check = async () => {
      try {
        if (stop || !(await finishUpgradeIfReady())) return;
        stop = true; toast(t('upgrade.done'), 'success'); await refresh(); router.replace('/');
      } catch (e) { toast(friendlyError(e), 'error'); }
    };
    const id = setInterval(check, 5000);
    const st = AppState.addEventListener('change', (a) => { if (a === 'active') check(); });
    return () => { stop = true; clearInterval(id); st.remove(); };
  }, [sentTo, refresh, router, toast]);

  const go = async () => {
    if (sending.current) return;
    setTried(true);
    const e = validateSignup(input); setErrors(e);
    if (Object.keys(e).length) return;
    sending.current = true; setBusy('email');
    try { await startUpgrade(email, password); noteResend(email.trim().toLowerCase()); setSentTo(email.trim().toLowerCase()); }
    catch (err) { toast(friendlyError(err), 'error'); }
    finally { sending.current = false; setBusy(null); }
  };

  if (sentTo) {
    return (
      <AuthFrame title={t('upgrade.checkTitle')} icon="mail-unread-outline">
        <Text style={s.p} testID="upgrade-sent">{t('upgrade.checkBody', { email: sentTo })}</Text>
        <View style={s.wait}><Ionicons name="sync" size={16} color={colors.textMuted} /><Text style={s.waitT}>{t('upgrade.waiting')}</Text></View>
        <GradientButton label={t('confirm.resend')} loading={busy === 'resend'} disabled={!!busy} onPress={async () => {
          const wait = canResend(sentTo);
          if (wait) { toast(t('confirm.resendIn', { s: wait }), 'info'); return; }
          setBusy('resend'); try { await resendUpgrade(); noteResend(sentTo); toast(t('confirm.resent'), 'success'); } catch (e) { toast(friendlyError(e), 'error'); } finally { setBusy(null); }
        }} />
        <Pressable onPress={() => setSentTo(null)} style={{ alignSelf: 'center', padding: 8 }}><Text style={s.linkT}>{t('upgrade.changeEmail')}</Text></Pressable>
        <Text style={s.small}>{t('upgrade.keepNote')}</Text>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title={t('upgrade.title')} subtitle={t('upgrade.sub')} icon="person-add-outline">
      <View style={s.keep}><Ionicons name="sparkles" size={18} color={colors.text} /><Text style={s.keepT}>{t('upgrade.keep')}</Text></View>
      <GoogleButton busy={busy === 'g'} onPress={async () => {
        setBusy('g');
        try { if (await linkGoogle()) { toast(t('upgrade.done'), 'success'); await refresh(); router.replace('/'); } }
        catch (e) { toast(friendlyError(e), 'error'); } finally { setBusy(null); }
      }} />
      <View style={s.field}><TextField value={email} onChangeText={setEmail} placeholder={t('auth.email')} testID="up-email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" icon="mail-outline" accessibilityLabel={t('auth.email')} /><Err k={live.email} /></View>
      <View style={s.field}><TextField value={password} onChangeText={setPassword} placeholder={t('auth.password')} testID="up-pass" secureTextEntry autoComplete="new-password" icon="lock-closed-outline" accessibilityLabel={t('auth.password')} /><Err k={live.password} />{!live.password && <Text style={s.hint}>{t('val.passwordHint')}</Text>}</View>
      <View style={s.field}><TextField value={confirm} onChangeText={setConfirm} placeholder={t('auth.confirmPassword')} testID="up-confirm" secureTextEntry autoComplete="new-password" icon="lock-closed-outline" accessibilityLabel={t('auth.confirmPassword')} /><Err k={live.confirm} /></View>
      <Check testID="up-adult" on={adult} onPress={() => setAdult(!adult)} error={live.adult}>{t('auth.adultCheck')}</Check>
      <Check testID="up-terms" on={terms} onPress={() => setTerms(!terms)} error={live.terms}>
        {t('auth.termsCheck1')}<Text style={s.link} onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })}>{t('settings.terms')}</Text>{t('auth.termsCheck2')}<Text style={s.link} onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'privacy' } })}>{t('settings.privacy')}</Text>
      </Check>
      <GradientButton testID="up-submit" label={t('upgrade.submit')} loading={busy === 'email'} disabled={!!busy} onPress={go} />
    </AuthFrame>
  );
}
const s = StyleSheet.create({
  field: { gap: 4 },
  err: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.danger, marginLeft: 6 },
  hint: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, marginLeft: 6 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkT: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.text, lineHeight: 19 },
  link: { fontFamily: fonts.bold, textDecorationLine: 'underline' },
  linkT: { fontFamily: fonts.semibold, color: colors.text, textDecorationLine: 'underline' },
  keep: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: '#FFF6C2' },
  keepT: { flex: 1, fontFamily: fonts.semibold, fontSize: 13.5, color: colors.text, lineHeight: 19 },
  p: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.textMuted },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  waitT: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  small: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
