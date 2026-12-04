import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';

export const AUTH_REDIRECT = Linking.createURL('auth/callback');
const consumed = new Set<string>();

export async function signUp(email: string, password: string, firstName?: string) {
  const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: AUTH_REDIRECT, data: firstName ? { first_name: firstName } : undefined } });
  if (error) throw error;
  // With email-enumeration protection Supabase answers "ok" for an existing address but returns no identity.
  const alreadyRegistered = !!data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0;
  return { needsConfirmation: !data.session && !alreadyRegistered, alreadyRegistered };
}
export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
}
/** Use the app without email: anonymous Supabase session (secure, kept in the Android Keystore). */
export async function startGuest() {
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
}
/** Client-side resend limit: 60 s between emails, at most 3 per 15 minutes per address (Supabase also limits). Returns seconds to wait. */
const sends = new Map<string, number[]>();
export function canResend(email: string, now = Date.now()): number {
  const list = (sends.get(email) ?? []).filter((x) => now - x < 15 * 60_000);
  if (list.length && now - list[list.length - 1] < 60_000) return Math.ceil((60_000 - (now - list[list.length - 1])) / 1000);
  if (list.length >= 3) return Math.ceil((15 * 60_000 - (now - list[0])) / 1000);
  return 0;
}
export function noteResend(email: string, now = Date.now()) { sends.set(email, [...(sends.get(email) ?? []), now]); }
/** Sends the confirmation email again. */
export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: AUTH_REDIRECT } });
  if (error) throw error;
}
/** Credentials kept in memory only (never stored) so the app can finish sign-in by itself once the email is confirmed. */
let pending: { email: string; password: string } | null = null;
export const setPendingSignup = (email: string, password: string) => { pending = { email: email.trim().toLowerCase(), password }; };
export const pendingEmail = () => pending?.email ?? null;
/** Returns true when the email has been confirmed (sign-in works), false while it is still unconfirmed. */
export async function tryFinishSignup(): Promise<boolean> {
  if (!pending) return false;
  const { error } = await supabase.auth.signInWithPassword(pending);
  if (!error) { pending = null; return true; }
  if (/not confirmed/i.test(error.message)) return false;
  throw error;
}
export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${AUTH_REDIRECT}?type=recovery` });
  if (error) throw error;
}
export async function setPassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
/** Reads query + fragment parameters (Supabase puts errors in the fragment). */
export function linkParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const [rest, frag = ''] = url.split('#');
  const query = rest.includes('?') ? rest.slice(rest.indexOf('?') + 1) : '';
  for (const part of [query, frag]) for (const kv of part.split('&')) {
    if (!kv) continue; const i = kv.indexOf('=');
    const k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i)); const v = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    out[k] = v;
  }
  return out;
}
/** Handles whoisfree://auth-callback?code=… (PKCE), ?token_hash=…&type=…, or #access_token=… links. */
export async function completeRedirect(url: string): Promise<{ ok: boolean; type: string | null; error?: string; code?: string }> {
  const q = linkParams(url);
  const type = q.type ?? null;
  if (q.error || q.error_description) return { ok: false, type, error: q.error_description || q.error, code: q.error_code };
  try {
    if (q.code && !consumed.has(q.code)) {
      consumed.add(q.code);
      const { error } = await supabase.auth.exchangeCodeForSession(q.code);
      if (error) {
        if (/code verifier|code_verifier|flow_state/i.test(error.message)) return { ok: false, type, code: 'verifier_missing', error: error.message };
        throw error;
      }
    } else if (q.token_hash && q.type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: q.token_hash, type: q.type as 'signup' | 'recovery' | 'email' | 'magiclink' | 'invite' | 'email_change' });
      if (error) throw error;
    } else if (q.access_token && q.refresh_token) {
      const { error } = await supabase.auth.setSession({ access_token: q.access_token, refresh_token: q.refresh_token });
      if (error) throw error;
    } else {
      // no auth parameters: fine if we are already signed in (link opened twice), otherwise the link is unusable
      const { data } = await supabase.auth.getSession();
      if (!data.session) return { ok: false, type, error: 'missing_params' };
    }
    return { ok: true, type };
  } catch (e) {
    if (/already been used|expired|invalid/i.test((e as Error).message)) return { ok: false, type, code: 'otp_expired', error: (e as Error).message }; return { ok: false, type, error: (e as Error).message }; }
}
/** Google sign-in (needs the Google provider enabled in Supabase). */
export async function google() {
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true } });
  if (error) throw error;
  if (!data?.url) throw new Error('provider is not enabled');
  const res = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
  if (res.type !== 'success') return false;
  const done = await completeRedirect(res.url);
  if (!done.ok) throw new Error(done.error ?? 'Sign-in failed');
  return true;
}

/* ---------- Guest → permanent account (same user id: profile, settings and AI chats are kept) ---------- */
// The password can only be set once the email is verified, so it waits in memory (never stored on disk).
let upgradePw: string | null = null;
let upgradeEmail: string | null = null;
export const pendingUpgradeEmail = () => upgradeEmail;
/** Step 1: attach an email to the anonymous user; Supabase sends a confirmation link to it. */
export async function startUpgrade(email: string, password: string) {
  const e = email.trim().toLowerCase();
  const { error } = await supabase.auth.updateUser({ email: e }, { emailRedirectTo: AUTH_REDIRECT });
  if (error) throw error;
  upgradePw = password; upgradeEmail = e;
}
/** Asks Supabase to send the confirmation link again (same address). */
export async function resendUpgrade() {
  if (!upgradeEmail) throw new Error('missing_email');
  const { error } = await supabase.auth.updateUser({ email: upgradeEmail }, { emailRedirectTo: AUTH_REDIRECT });
  if (error) throw error;
}
/**
 * Step 2: once the email is confirmed the user is no longer anonymous. Renews the token (the server reads
 * the is_anonymous claim) and sets the password. Returns true when the account is permanent.
 */
export async function finishUpgradeIfReady(): Promise<boolean> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.is_anonymous) return false;
  await supabase.auth.refreshSession();
  if (upgradePw) {
    const { error: pe } = await supabase.auth.updateUser({ password: upgradePw });
    if (pe) throw pe;
    upgradePw = null; upgradeEmail = null;
  }
  return true;
}
/** Google upgrade: links a Google identity to the guest (needs Google + manual linking enabled in Supabase). */
export async function linkGoogle() {
  const { data, error } = await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true } });
  if (error) throw error;
  if (!data?.url) throw new Error('provider is not enabled');
  const res = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
  if (res.type !== 'success') return false;
  const done = await completeRedirect(res.url);
  if (!done.ok) throw new Error(done.error ?? 'Sign-in failed');
  await supabase.auth.refreshSession();
  return true;
}
