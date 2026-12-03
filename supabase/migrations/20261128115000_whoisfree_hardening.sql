-- Hardening: internal helpers must not be callable through the REST API.
-- No table or data is modified.
revoke execute on function public.wif_person(public.wif_profiles, public.wif_profiles, double precision) from public, anon, authenticated;
revoke execute on function public.wif_activity_json(public.wif_activities, public.wif_profiles, double precision) from public, anon, authenticated;
revoke execute on function public.wif_blocked(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.wif_require_admin() from public, anon, authenticated;
revoke execute on function public.wif_messages_before() from public, anon, authenticated;
revoke execute on function public.wif_messages_after() from public, anon, authenticated;
revoke execute on function public.wif_profiles_guard() from public, anon, authenticated;
-- wif_is_member stays callable by signed-in users: RLS policies on chat tables and chat storage use it.
alter function public.wif_age(date) set search_path = public;
alter function public.wif_band(double precision) set search_path = public;
