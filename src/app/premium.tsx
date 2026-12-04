import { Ionicons } from '@expo/vector-icons';
import { useAccountGate } from '@/components/AccountGate';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoMark } from '@/components/Logo';
import { useToast } from '@/components/Overlay';
import { GradientButton, IconButton } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { t, type TKey } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { buyPlan, getStorePlans, initPurchases, manageSubscription, restorePurchases, subscriptionsAvailable, type Billing, type PaidTier, type StorePlan } from '@/lib/subscriptions';
import { friendlyError } from '@/lib/supabase';
import { haptic } from '@/utils/format';

const FEATURES: Record<PaidTier, TKey[]> = {
  plus: ['pay.f.radius', 'pay.f.filters', 'pay.f.plan', 'pay.f.requests', 'pay.f.boost'],
  elite: ['pay.f.allPlus', 'pay.f.ai', 'pay.f.partners', 'pay.f.boosts', 'pay.f.themes'],
};

/** Paywall: real Google Play prices via RevenueCat; tier is granted on the server by the webhook. */
export default function Premium() {
  const router = useRouter();
  const gate = useAccountGate();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { session, boot, refresh } = useAuth();
  const [tier, setTier] = useState<PaidTier>('plus');
  const [billing, setBilling] = useState<Billing>('yearly');
  const [plans, setPlans] = useState<StorePlan[] | null>(subscriptionsAvailable ? null : []);
  const [busy, setBusy] = useState<string | null>(null);
  const current = (boot?.profile.tier ?? 'free') as 'free' | PaidTier;

  useEffect(() => {
    if (!subscriptionsAvailable || !session) return;
    initPurchases(session.user.id).then(getStorePlans).then(setPlans).catch((e) => { setPlans([]); toast(friendlyError(e), 'error'); });
  }, [session, toast]);

  const plan = plans?.find((p) => p.tier === tier && p.billing === billing) ?? null;
  const buy = async () => {
    if (!plan || !gate('buy')) return;
    setBusy('buy'); haptic.tap();
    try {
      if (await buyPlan(plan)) { haptic.success(); toast(t('pay.thanks'), 'success'); setTimeout(() => refresh(), 4000); }
    } catch (e) { toast(friendlyError(e), 'error'); } finally { setBusy(null); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} bounces={false}>
        <LinearGradient colors={[colors.primary, '#FFE45C', colors.cream]} style={[s.hero, { paddingTop: insets.top + 6 }]}>
          <View style={s.headRow}><IconButton name="close" label={t('common.cancel')} onPress={() => router.back()} /></View>
          <LogoMark size={70} bg={colors.white} />
          <Text style={s.title}>{tier === 'plus' ? 'WhoIsFree Plus' : 'WhoIsFree Elite'}</Text>
          <Text style={s.sub}>{t('pay.sub')}</Text>
          {current !== 'free' && <View style={s.current}><Ionicons name="checkmark-circle" size={16} color={colors.live} /><Text style={s.currentT}>{t('pay.current', { plan: current === 'plus' ? 'Plus' : 'Elite' })}</Text></View>}
        </LinearGradient>

        <View style={s.body}>
          <View style={s.seg}>
            {(['plus', 'elite'] as const).map((x) => (
              <Pressable key={x} onPress={() => { haptic.tap(); setTier(x); }} style={[s.segItem, tier === x && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: tier === x }}>
                <Text style={[s.segT, tier === x && { fontFamily: fonts.extrabold }]}>{x === 'plus' ? 'Plus' : 'Elite'}</Text>
              </Pressable>
            ))}
          </View>

          <View style={s.features}>
            {FEATURES[tier].map((k) => <View key={k} style={s.f}><View style={s.check}><Ionicons name="checkmark" size={14} color={colors.text} /></View><Text style={s.fT}>{t(k)}</Text></View>)}
          </View>

          <View style={{ gap: 10 }}>
            {(['yearly', 'monthly'] as const).map((b) => {
              const p = plans?.find((x) => x.tier === tier && x.billing === b);
              const on = billing === b;
              return (
                <Pressable key={b} onPress={() => { haptic.tap(); setBilling(b); }} style={[s.plan, on && s.planOn]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  <View style={[s.radio, on && s.radioOn]}>{on && <View style={s.radioDot} />}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.planT}>{t(b === 'yearly' ? 'pay.yearly' : 'pay.monthly')}</Text>
                    <Text style={s.planS}>{p ? (p.perMonth ? t('pay.perMonth', { price: p.perMonth }) : t('pay.renews')) : t('pay.priceFromStore')}</Text>
                  </View>
                  {plans === null ? <ActivityIndicator color={colors.text} /> : <Text style={s.price}>{p?.price ?? '—'}</Text>}
                  {b === 'yearly' && <View style={s.best}><Text style={s.bestT}>{t('pay.best')}</Text></View>}
                </Pressable>
              );
            })}
          </View>

          {subscriptionsAvailable ? (
            <GradientButton label={plan?.trial ? t('pay.startTrial', { trial: plan.trial }) : t('pay.continue')} loading={busy === 'buy'} disabled={!plan || current === tier} onPress={buy} />
          ) : (
            <View style={s.note}><Ionicons name="information-circle" size={20} color={colors.accent} /><Text style={s.noteT}>{t('premium.unavailable')}</Text></View>
          )}
          <View style={s.links}>
            <Text style={s.link} onPress={async () => { setBusy('restore'); try { const r = await restorePurchases(); toast(r === 'free' ? t('pay.nothing') : t('pay.restored'), r === 'free' ? 'info' : 'success'); refresh(); } catch (e) { toast(friendlyError(e), 'error'); } finally { setBusy(null); } }}>{t('pay.restore')}</Text>
            <Text style={s.link} onPress={() => manageSubscription()}>{t('pay.manage')}</Text>
          </View>
          <Text style={s.legal}>{t('pay.legal')}</Text>
          <View style={s.links}>
            <Text style={s.small} onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })}>{t('settings.terms')}</Text>
            <Text style={s.small} onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'privacy' } })}>{t('settings.privacy')}</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingBottom: 34, paddingHorizontal: 24 },
  headRow: { alignSelf: 'stretch', flexDirection: 'row' },
  title: { fontFamily: fonts.extrabold, fontSize: 28, color: colors.text, letterSpacing: -0.6, marginTop: 6 },
  sub: { fontFamily: fonts.medium, fontSize: 15, color: colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  current: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: colors.white },
  currentT: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  body: { marginTop: -18, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.white, padding: 20, gap: 18 },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 18, backgroundColor: colors.bg },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 14 },
  segOn: { backgroundColor: colors.primary },
  segT: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  features: { gap: 10 },
  f: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  check: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  fT: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  planOn: { borderColor: colors.text, backgroundColor: colors.cream },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.text },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.text },
  planT: { fontFamily: fonts.bold, fontSize: 15.5, color: colors.text },
  planS: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textMuted },
  price: { fontFamily: fonts.extrabold, fontSize: 16, color: colors.text },
  best: { position: 'absolute', right: 14, top: -10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.live },
  bestT: { fontFamily: fonts.bold, fontSize: 11, color: colors.white },
  note: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 14, borderRadius: 16, backgroundColor: colors.accentSoft },
  noteT: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.text, lineHeight: 19 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 22 },
  link: { fontFamily: fonts.bold, fontSize: 14, color: colors.text, textDecorationLine: 'underline', padding: 4 },
  legal: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.textMuted, textAlign: 'center', lineHeight: 16 },
  small: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, padding: 4 },
});
