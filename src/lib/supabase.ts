import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { chunkedStore } from './chunkedStore';
import { t, type TKey } from '@/i18n';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** False until EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set in .env */
export const isSupabaseConfigured = url.startsWith('http') && anonKey.length > 20;

// Native: session encrypted by the Android Keystore (expo-secure-store); old AsyncStorage sessions are migrated once.
const nativeStorage = chunkedStore(
  { get: (k) => SecureStore.getItemAsync(k), set: (k, v) => SecureStore.setItemAsync(k, v), del: (k) => SecureStore.deleteItemAsync(k) },
  { get: (k) => AsyncStorage.getItem(k), set: (k, v) => AsyncStorage.setItem(k, v), del: (k) => AsyncStorage.removeItem(k) },
);

export const supabase = createClient(
  isSupabaseConfigured ? url : 'https://not-configured.supabase.co',
  isSupabaseConfigured ? anonKey : 'not-configured-anon-key-placeholder',
  {
    auth: {
      storage: Platform.OS === 'web' ? (typeof window === 'undefined' ? undefined : AsyncStorage) : nativeStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
    },
  },
);

// Refresh tokens only while the app is in the foreground (Supabase RN guidance).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Which sign-in providers are switched on in Supabase (public endpoint). */
export async function authProviders(): Promise<{ google: boolean; emailConfirm: boolean }> {
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
    const j = await r.json();
    return { google: !!j?.external?.google, emailConfirm: !j?.mailer_autoconfirm };
  } catch { return { google: false, emailConfirm: true }; }
}

/** Public URL of a profile / activity / post photo (bucket wif-photos). */
export const photoUrl = (path?: string | null) =>
  path ? supabase.storage.from('wif-photos').getPublicUrl(path).data.publicUrl : undefined;

const ERRORS: [string, string][] = [
  ['Invalid Refresh Token', 'err.sessionExpired'],
  ['refresh_token_not_found', 'err.sessionExpired'],
  ['JWT expired', 'err.sessionExpired'],
  ['otp_expired', 'err.linkExpired'],
  ['Email link is invalid', 'err.linkExpired'],
  ['For security purposes, you can only request this after', 'err.waitResend'],
  ['email rate limit', 'err.emailRate'],
  ['over_email_send_rate_limit', 'err.emailRate'],
  ['over_request_rate_limit', 'err.tooMany'],
  ['Unable to validate email address', 'err.badEmail'],
  ['invalid format', 'err.badEmail'],
  ['weak_password', 'err.weakPassword'],
  ['Password should', 'err.weakPassword'],
  ['same_password', 'err.samePassword'],
  ['New password should be different', 'err.samePassword'],
  ['signup_disabled', 'err.signupOff'],
  ['Signups not allowed', 'err.signupOff'],
  ['under_18', 'err.under18'],
  ['profile_incomplete', 'err.profileIncomplete'],
  ['location_off', 'err.locationOff'],
  ['location_update_limit', 'err.locationLimit'],
  ['invalid_location', 'err.invalidLocation'],
  ['invalid_duration', 'err.invalidDuration'],
  ['pick_activity', 'err.pickActivity'],
  ['request_limit', 'err.requestLimit'],
  ['activity_full', 'err.activityFull'],
  ['activity_over', 'err.activityOver'],
  ['already_host', 'err.alreadyHost'],
  ['invalid_date', 'err.invalidDate'],
  ['not_available', 'err.notAvailable'],
  ['account_suspended', 'err.suspended'],
  ['no_profile', 'err.noProfile'],
  ['not_allowed', 'err.notAllowed'],
  ['rate_limited', 'err.rateLimited'],
  ['blocked', 'err.blocked'],
  ['camera_denied', 'err.cameraDenied'],
  ['Invalid login credentials', 'err.wrongCredentials'],
  ['Email not confirmed', 'err.notConfirmed'],
  ['already registered', 'err.alreadyRegistered'],
  ['user_already_exists', 'err.alreadyRegistered'],
  ['provider is not enabled', 'err.providerOff'],
  ['Could not find the function', 'err.serverNotReady'],
  ['does not exist', 'err.serverNotReady'],
  ['Network request failed', 'err.offline'],
  ['Failed to fetch', 'err.offline'],
  ['AuthRetryableFetchError', 'err.offline'],
  ['not_found', 'err.notFound'],
];

/** Turns server error codes into human sentences. */
export function friendlyError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  const name = (e as { name?: string; code?: string })?.name ?? '';
  const code = (e as { code?: string })?.code ?? '';
  if (!isSupabaseConfigured) return t('err.unreachable');
  const hit = ERRORS.find(([k]) => msg.includes(k) || name === k || code === k);
  if (hit) return t(hit[1] as TKey);
  // never show raw server/technical text to people
  return /^[\w.]+$/.test(msg) || msg.length > 140 || /schema|postgres|PGRST|JWT|sql/i.test(msg) ? t('err.generic') : msg;
}
