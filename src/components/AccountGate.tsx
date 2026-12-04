import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/Overlay';
import { GradientButton } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { t, type TKey } from '@/i18n';
import { useAuth } from '@/lib/auth';

/** Why the account is needed — each key has a short sentence in gate.<reason>. */
export type GateReason = 'contact' | 'free' | 'activity' | 'post' | 'chat' | 'buy' | 'profile';

const GateCtx = createContext<(reason: GateReason) => boolean>(() => true);

/**
 * Guests can browse, explore the radar, preview premium and talk to AI companions.
 * Everything that reaches real people (contact, availability, activities, posts, chats, purchases)
 * needs a permanent account with an age check. `useAccountGate()(reason)` returns true when allowed,
 * otherwise opens this sheet and returns false. The server enforces the same rule (account_required).
 */
export function AccountGateProvider({ children }: { children: ReactNode }) {
  const { guest } = useAuth();
  const [reason, setReason] = useState<GateReason | null>(null);
  const gate = useCallback((r: GateReason) => { if (!guest) return true; setReason(r); return false; }, [guest]);
  const close = () => setReason(null);
  return (
    <GateCtx.Provider value={gate}>
      {children}
      <BottomSheet visible={!!reason} onClose={close}>
        <View style={s.wrap} testID="gate-sheet">
          <View style={s.badge}><Ionicons name="shield-checkmark" size={30} color={colors.text} /></View>
          <Text style={s.title}>{t('gate.title')}</Text>
          {reason && <Text style={s.body}>{t(`gate.${reason}` as TKey)}</Text>}
          <View style={s.points}>
            {(['gate.p1', 'gate.p2', 'gate.p3'] as TKey[]).map((k) => (
              <View key={k} style={s.point}><Ionicons name="checkmark-circle" size={18} color={colors.success} /><Text style={s.pointT}>{t(k)}</Text></View>
            ))}
          </View>
          <GradientButton testID="gate-create" label={t('gate.create')} icon="person-add" style={{ alignSelf: 'stretch' }}
            onPress={() => { close(); router.push('/auth/upgrade'); }} />
          <Pressable testID="gate-later" onPress={close} hitSlop={8} style={{ padding: 6 }}><Text style={s.later}>{t('gate.later')}</Text></Pressable>
        </View>
      </BottomSheet>
    </GateCtx.Provider>
  );
}

export const useAccountGate = () => useContext(GateCtx);

/** Server errors a guest can hit when an action needs an account. */
export const isAccountError = (e: unknown) => /account_required|profile_incomplete/i.test(String((e as { message?: string })?.message ?? e));

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12, paddingTop: 4 },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.text, textAlign: 'center' },
  body: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
  points: { alignSelf: 'stretch', gap: 8, paddingVertical: 4 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointT: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  later: { fontFamily: fonts.semibold, fontSize: 15, color: colors.textMuted },
});
