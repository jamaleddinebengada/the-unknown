-- Guests (anonymous users) may browse the feed but not react to real people's posts.
-- Non-destructive: only replaces the function body (same signature, same grants).
create or replace function public.wif_toggle_like(p_post uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare me wif_profiles := wif_me();
begin
  if wif_is_guest() or not me.onboarded then raise exception 'account_required'; end if;
  if exists (select 1 from wif_post_likes where post_id = p_post and user_id = me.id) then
    delete from wif_post_likes where post_id = p_post and user_id = me.id; return false;
  end if;
  insert into wif_post_likes (post_id, user_id) values (p_post, me.id); return true;
end $$;
