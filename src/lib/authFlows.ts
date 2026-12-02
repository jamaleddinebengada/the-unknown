import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';

export const AUTH_REDIRECT = Linking.createURL('auth-callback');
const consumed = new Set<string>();

export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: AUTH_REDIRECT } });
  if (error) throw error;
  return { needsConfirmation: !data.session };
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
      if (error) throw error;
    } else if (q.token_hash && q.type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: q.token_hash, type: q.type as 'signup' | 'recovery' | 'email' | 'magiclink' | 'invite' | 'email_change' });
      if (error) throw error;
    } else if (q.access_token && q.refresh_token) {
      const { error } = await supabase.auth.setSession({ access_token: q.access_token, refresh_token: q.refresh_token });
      if (error) throw error;
    } else {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return { ok: false, type, error: 'Email link is invalid' };
    }
    return { ok: true, type };
  } catch (e) { return { ok: false, type, error: (e as Error).message }; }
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
