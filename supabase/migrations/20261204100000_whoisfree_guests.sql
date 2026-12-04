-- WhoIsFree — instant guest access (Supabase anonymous auth).
-- Guests can browse (people, activities, radar), preview premium and try AI companions.
-- They cannot contact real users, publish, appear in discovery or buy until they own a real account AND finish the
-- 18+ profile: every contact/publish function already requires wif_profiles.onboarded, and onboarding is refused to guests here.

alter table public.wif_profiles add column if not exists is_guest boolean not null default false;

create or replace function public.wif_is_guest() returns boolean language sql stable set search_path = public as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

-- Guests can never become discoverable / onboarded.
create or replace function public.wif_profiles_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.birth_date is not null and new.birth_date > (current_date - interval '18 years')::date then raise exception 'under_18'; end if;
  if new.birth_date is not null and new.birth_date < date '1900-01-01' then raise exception 'invalid_birth_date'; end if;
  if new.photo_path is not null and split_part(new.photo_path, '/', 1) <> new.id::text then raise exception 'invalid_photo'; end if;
  if exists (select 1 from unnest(new.gallery) g where split_part(g, '/', 1) <> new.id::text) then raise exception 'invalid_photo'; end if;
  if new.onboarded and (new.display_name is null or new.birth_date is null) then raise exception 'profile_incomplete'; end if;
  if new.onboarded and (new.is_guest or wif_is_guest()) then raise exception 'account_required'; end if;
  return new;
end $$;

-- Creates or refreshes the profile; keeps is_guest in sync with the session (an upgraded guest keeps the same id and all data).
create or replace function public.wif_bootstrap() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); g boolean := wif_is_guest(); p wif_profiles; z wif_zones; a wif_availability;
begin
  if u is null then raise exception 'not_authenticated'; end if;
  insert into wif_profiles (id, display_name, is_guest)
  values (u, nullif(left(btrim(coalesce(auth.jwt() -> 'user_metadata' ->> 'first_name', '')), 30), ''), g)
  on conflict (id) do nothing;
  update wif_profiles set last_active_at = now(), is_guest = g where id = u returning * into p;
  select * into z from wif_zones where user_id = u;
  select * into a from wif_availability where user_id = u and ends_at > now() order by created_at desc limit 1;
  return jsonb_build_object('profile', to_jsonb(p), 'guest', g,
    'zone', case when z.user_id is null then null else jsonb_build_object('enabled', z.enabled, 'city', z.city, 'country_code', z.country_code,
      'updated_at', z.updated_at, 'expired', z.updated_at < now() - interval '14 days') end,
    'availability', case when a.id is null then null else to_jsonb(a) end,
    'unread', (select count(*) from wif_notifications where user_id = u and read_at is null));
end $$;

-- AI companions: guests get a smaller daily allowance.
create or replace function public.wif_ai_context(p_user uuid, p_companion uuid, p_daily_limit int default 80) returns jsonb language plpgsql security definer set search_path = public as $$
declare h wif_companion_chats; c wif_companions; used int; prof record; lim int;
begin
  select * into c from wif_companions where id = p_companion and active;
  if not found then raise exception 'not_found'; end if;
  select * into h from wif_companion_chats where user_id = p_user and companion_id = p_companion;
  if not found then raise exception 'not_disclosed'; end if;
  lim := case when exists (select 1 from auth.users where id = p_user and is_anonymous) then least(p_daily_limit, 20) else p_daily_limit end;
  select coalesce(n, 0) into used from wif_ai_usage where user_id = p_user and day = current_date;
  if coalesce(used, 0) >= lim then raise exception 'ai_daily_limit'; end if;
  select split_part(coalesce(display_name, ''), ' ', 1) as first, interests into prof from wif_profiles where id = p_user;
  return jsonb_build_object(
    'chat_id', h.id, 'name', c.name, 'persona', c.persona, 'memory_enabled', h.memory_enabled, 'memory', h.memory, 'turns', h.turns,
    'user_first_name', nullif(prof.first, ''), 'user_interests', to_jsonb(coalesce(prof.interests, '{}')),
    'history', (select coalesce(jsonb_agg(x order by x.id), '[]') from (
      select m.id, m.role, m.body from wif_companion_messages m where m.chat_id = h.id order by m.id desc limit 20) x));
end $$;

-- Automatic cleanup of abandoned guest accounts (no activity for 30 days). Registered accounts are never touched.
create or replace function public.wif_cleanup_guests() returns int language plpgsql security definer set search_path = public, auth as $$
declare n int;
begin
  delete from auth.users u
  where u.is_anonymous
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.wif_profiles p where p.id = u.id and p.last_active_at > now() - interval '30 days');
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.wif_cleanup_guests() from public, anon, authenticated;
revoke execute on function public.wif_is_guest() from public, anon;
grant execute on function public.wif_is_guest() to authenticated;
revoke execute on function public.wif_profiles_guard() from public, anon, authenticated;
revoke execute on function public.wif_ai_context(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.wif_ai_context(uuid, uuid, int) to service_role;

create extension if not exists pg_cron;
select cron.schedule('wif-cleanup-guests', '17 3 * * *', 'select public.wif_cleanup_guests()');
