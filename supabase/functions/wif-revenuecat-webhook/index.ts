// wif-revenuecat-webhook — the only place a WhoIsFree paid tier is granted.
// RevenueCat → Integrations → Webhooks: URL https://<project>.supabase.co/functions/v1/wif-revenuecat-webhook,
// Authorization header = secret WIF_REVENUECAT_WEBHOOK_AUTH. Deploy with verify_jwt = false (checked here instead).
import { createClient } from 'npm:@supabase/supabase-js@2';

const ACTIVE = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE', 'SUBSCRIPTION_EXTENDED', 'TEMPORARY_ENTITLEMENT_GRANT']);
const INACTIVE = new Set(['EXPIRATION', 'SUBSCRIPTION_PAUSED']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const secret = Deno.env.get('WIF_REVENUECAT_WEBHOOK_AUTH');
  if (!secret) return new Response('webhook not configured', { status: 503 });
  if (req.headers.get('Authorization') !== secret) return new Response('unauthorized', { status: 401 });
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const ev = (await req.json().catch(() => null))?.event;
  if (!ev?.type) return new Response('bad request', { status: 400 });
  if (ev.environment === 'SANDBOX' && Deno.env.get('WIF_ALLOW_SANDBOX') !== 'true') return Response.json({ ok: true, skipped: 'sandbox' });

  const ids = [ev.app_user_id, ev.original_app_user_id, ...(ev.aliases ?? []), ...(ev.transferred_to ?? [])].filter((x: unknown): x is string => typeof x === 'string' && UUID.test(x));
  if (!ids.length) return Response.json({ ok: true, skipped: 'no user id' });
  const ents: string[] = [...(ev.entitlement_ids ?? []), ...(ev.entitlement_id ? [ev.entitlement_id] : [])];
  const evTier = ents.includes('elite') ? 'elite' : ents.includes('plus') ? 'plus' : null;
  let tier: 'free' | 'plus' | 'elite' | null = null;
  if (ACTIVE.has(ev.type) && evTier) tier = evTier;
  else if (INACTIVE.has(ev.type)) tier = 'free';
  if (!tier) return Response.json({ ok: true, unchanged: ev.type });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  for (const id of new Set(ids)) {
    const { data: p } = await admin.from('wif_profiles').select('tier').eq('id', id).maybeSingle();
    if (!p) continue;
    if (tier === 'free' && evTier && p.tier !== evTier) continue; // an old lower plan expiring must not downgrade an upgrade
    await admin.from('wif_profiles').update({ tier }).eq('id', id);
    await admin.from('wif_audit').insert({ actor: null, action: `subscription:${ev.type}`, target: id, data: { tier, product: ev.product_id ?? null, env: ev.environment ?? null } });
  }
  return Response.json({ ok: true, tier });
});
