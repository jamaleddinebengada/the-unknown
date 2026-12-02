import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { bootstrap, touch } from './api';
import { isSupabaseConfigured, supabase } from './supabase';
import type { Boot } from './types';

interface Ctx {
  ready: boolean;
  session: Session | null;
  boot: Boot | null;
  /** set when the server could not be reached or is not set up */
  bootError: string | null;
  refresh: () => Promise<Boot | null>;
  /** true right after a session could not be renewed (shown once on the sign-in screen) */
  expired: boolean;
  clearExpired: () => void;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

/** Email / Google accounts (persisted securely by supabase-js) + the WhoIsFree profile bootstrap. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [boot, setBoot] = useState<Boot | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const isAuthError = (m: string) => /JWT|refresh token|refresh_token|not_authenticated|invalid claim|session/i.test(m);

  const refresh = useCallback(async () => {
    try {
      const b = await bootstrap();
      setBoot(b); setBootError(null);
      return b;
    } catch (e) {
      const msg = (e as Error).message ?? 'error';
      if (isAuthError(msg)) {
        // token rejected → try one refresh; if the refresh token is gone too, sign out cleanly
        const { error } = await supabase.auth.refreshSession();
        if (!error) { try { const b = await bootstrap(); setBoot(b); setBootError(null); return b; } catch { /* fall through */ } }
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        setExpired(true); setBoot(null); setBootError(null);
        return null;
      }
      setBootError(msg);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) { setReady(true); return; }
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) { await supabase.auth.signOut({ scope: 'local' }).catch(() => {}); setExpired(true); setReady(true); return; }
      setSession(data.session);
      if (data.session) await refresh();
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // TOKEN_REFRESHED does not need a new bootstrap; SIGNED_IN / INITIAL_SESSION / USER_UPDATED do
      if (s && event !== 'TOKEN_REFRESHED') setTimeout(() => refresh(), 0);
      if (!s) { setBoot(null); setBootError(null); }
    });
    return () => sub.subscription.unsubscribe();
  }, [refresh]);

  // presence: "online" means active in the last 5 minutes
  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => { if (AppState.currentState === 'active') touch().catch(() => {}); }, 120_000);
    const st = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => { clearInterval(id); st.remove(); };
  }, [session, refresh]);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); setBoot(null); }, []);
  const clearExpired = useCallback(() => setExpired(false), []);
  const value = useMemo(() => ({ ready, session, boot, bootError, refresh, signOut, expired, clearExpired }), [ready, session, boot, bootError, refresh, signOut, expired, clearExpired]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
