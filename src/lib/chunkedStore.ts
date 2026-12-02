/**
 * Session storage for supabase-js backed by the Android Keystore / iOS Keychain (expo-secure-store).
 * SecureStore values should stay under ~2 KB, a Supabase session is larger → the value is split into chunks.
 * Sessions saved by older builds in AsyncStorage are moved over once, then removed from AsyncStorage.
 */
export type KV = {
  get: (k: string) => Promise<string | null>;
  set: (k: string, v: string) => Promise<void>;
  del: (k: string) => Promise<void>;
};
export const CHUNK = 1800;
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

export function chunkedStore(secure: KV, legacy?: KV) {
  async function read(key: string): Promise<string | null> {
    const k = safe(key);
    const n = await secure.get(`${k}.n`);
    if (n !== null) {
      const parts: string[] = [];
      for (let i = 0; i < Number(n); i++) {
        const p = await secure.get(`${k}.${i}`);
        if (p === null) return null; // corrupted → treat as signed out
        parts.push(p);
      }
      return parts.join('');
    }
    return null;
  }
  async function remove(key: string) {
    const k = safe(key);
    const n = Number((await secure.get(`${k}.n`)) ?? 0);
    await secure.del(`${k}.n`);
    for (let i = 0; i < n; i++) await secure.del(`${k}.${i}`);
  }
  async function write(key: string, value: string) {
    const k = safe(key);
    const old = Number((await secure.get(`${k}.n`)) ?? 0);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? [''];
    for (let i = 0; i < parts.length; i++) await secure.set(`${k}.${i}`, parts[i]);
    await secure.set(`${k}.n`, String(parts.length));
    for (let i = parts.length; i < old; i++) await secure.del(`${k}.${i}`);
  }
  return {
    async getItem(key: string) {
      const v = await read(key);
      if (v !== null || !legacy) return v;
      const old = await legacy.get(key);
      if (old !== null) { await write(key, old); await legacy.del(key); }
      return old;
    },
    setItem: write,
    async removeItem(key: string) { await remove(key); if (legacy) await legacy.del(key); },
  };
}
