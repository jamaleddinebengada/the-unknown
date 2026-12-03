import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthFrame, GoogleButton } from '@/components/AuthForm';
import { useToast } from '@/components/Overlay';
import { GradientButton, TextField } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { t, type TKey } from '@/i18n';
import { google, setPendingSignup, signUp } from '@/lib/authFlows';
import { friendlyError } from '@/lib/supabase';
import { validateSignup, type SignupErrors } from '@/lib/validation';

function Check({ on, onPress, children, error, testID }: { on: boolean; onPress: () => void; children: React.ReactNode; error?: string; testID?: string }) {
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

/** Email registration: first name, email, password ×2, 18+ and terms consent. */
export default function SignUp() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ email?: string }>();
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const sending = useRef(false); // blocks double taps even before React re-renders

  const input = { firstName, email, password, confirm, adult, terms };
  const live = tried ? validateSignup(input) : errors;
  const go = async () => {
    if (sending.current) return;
    setTried(true);
    const e = validateSignup(input); setErrors(e);
    if (Object.keys(e).length) return;
    sending.current = true; setBusy('email');
    try {
      const r = await signUp(email, password, firstName.trim());
      if (r.alreadyRegistered) { toast(t('err.alreadyRegistered'), 'error'); return; }
      if (r.needsConfirmation) { setPendingSignup(email, password); router.replace({ pathname: '/auth/confirm', params: { email: email.trim().toLowerCase() } }); }
    } catch (err) { toast(friendlyError(err), 'error'); }
    finally { sending.current = false; setBusy(null); }
  };
  return (
    <AuthFrame title={t('auth.signUp')} subtitle={t('auth.createSub')}>
      <GoogleButton busy={busy === 'g'} onPress={async () => { setBusy('g'); try { await google(); } catch (e) { toast(friendlyError(e), 'error'); } finally { setBusy(null); } }} />
      <View style={s.field}><TextField value={firstName} onChangeText={setFirstName} placeholder={t('auth.firstName')} testID="su-first" autoCapitalize="words" autoComplete="given-name" icon="person-outline" accessibilityLabel={t('auth.firstName')} maxLength={30} /><Err k={live.firstName} /></View>
      <View style={s.field}><TextField value={email} onChangeText={setEmail} placeholder={t('auth.email')} testID="su-email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" icon="mail-outline" accessibilityLabel={t('auth.email')} /><Err k={live.email} /></View>
      <View style={s.field}><TextField value={password} onChangeText={setPassword} placeholder={t('auth.password')} testID="su-pass" secureTextEntry autoComplete="new-password" icon="lock-closed-outline" accessibilityLabel={t('auth.password')} /><Err k={live.password} />{!live.password && <Text style={s.hint}>{t('val.passwordHint')}</Text>}</View>
      <View style={s.field}><TextField value={confirm} onChangeText={setConfirm} placeholder={t('auth.confirmPassword')} testID="su-confirm" secureTextEntry autoComplete="new-password" icon="lock-closed-outline" accessibilityLabel={t('auth.confirmPassword')} /><Err k={live.confirm} /></View>
      <Check testID="su-adult" on={adult} onPress={() => setAdult(!adult)} error={live.adult}>{t('auth.adultCheck')}</Check>
      <Check testID="su-terms" on={terms} onPress={() => setTerms(!terms)} error={live.terms}>
        {t('auth.termsCheck1')}<Text style={s.link} onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })}>{t('settings.terms')}</Text>{t('auth.termsCheck2')}<Text style={s.link} onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'privacy' } })}>{t('settings.privacy')}</Text>
      </Check>
      <GradientButton testID="su-submit" label={t('auth.signUp')} loading={busy === 'email'} disabled={!!busy} onPress={go} />
      <Pressable onPress={() => router.replace('/auth/sign-in')} style={{ alignSelf: 'center', padding: 8 }}><Text style={{ fontFamily: fonts.semibold, color: colors.text }}>{t('auth.haveAccount')}</Text></Pressable>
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
});
