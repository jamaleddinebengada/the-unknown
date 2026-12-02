import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkedStore, CHUNK, type KV } from '../src/lib/chunkedStore.ts';

const mem = (): KV & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: async (k) => m.get(k) ?? null, set: async (k, v) => { if (v.length > 2048) throw new Error('too big'); if (!/^[\w.-]+$/.test(k)) throw new Error('bad key'); m.set(k, v); }, del: async (k) => { m.delete(k); } }; };

test('round-trips a large session in chunks under 2 KB', async () => {
  const s = mem(); const st = chunkedStore(s);
  const big = JSON.stringify({ access_token: 'x'.repeat(5000), refresh_token: 'r', user: { email: 'a@b.c' } });
  await st.setItem('sb-proj-auth-token', big);
  assert.equal(await st.getItem('sb-proj-auth-token'), big);
  assert.equal(s.m.get('sb-proj-auth-token.n'), String(Math.ceil(big.length / CHUNK)));
});
test('shrinking value removes stale chunks; remove clears all', async () => {
  const s = mem(); const st = chunkedStore(s);
  await st.setItem('k', 'a'.repeat(5000)); await st.setItem('k', 'short');
  assert.equal(await st.getItem('k'), 'short'); assert.equal(s.m.size, 2);
  await st.removeItem('k'); assert.equal(s.m.size, 0); assert.equal(await st.getItem('k'), null);
});
test('migrates a legacy AsyncStorage session once', async () => {
  const s = mem(); const l = mem(); l.m.set('sb-p-auth-token', '{"old":true}');
  const st = chunkedStore(s, l);
  assert.equal(await st.getItem('sb-p-auth-token'), '{"old":true}');
  assert.equal(l.m.size, 0); assert.equal(await st.getItem('sb-p-auth-token'), '{"old":true}');
});
test('corrupted chunk → null (signed out, no crash)', async () => {
  const s = mem(); const st = chunkedStore(s);
  await st.setItem('k', 'b'.repeat(4000)); s.m.delete('k.1');
  assert.equal(await st.getItem('k'), null);
});
