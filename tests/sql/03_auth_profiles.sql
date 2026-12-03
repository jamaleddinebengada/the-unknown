\set ON_ERROR_STOP 1
-- Two independent accounts, profile creation idempotent, metadata name, RLS isolation, photo folder rule.
reset role;
insert into auth.users (id, email) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'one@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'two@example.com') on conflict do nothing;
set role authenticated;
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated","user_metadata":{"first_name":"Yasmine"}}';
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000001';
select 'A first bootstrap', wif_bootstrap()->'profile'->>'display_name';
select 'A second bootstrap (idempotent)', wif_bootstrap()->'profile'->>'id';
select 'A sees own profile row', count(*) from wif_profiles;
update wif_profiles set bio = 'hello' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
do $$ begin begin update wif_profiles set is_admin = true where id = auth.uid(); raise exception 'SHOULD FAIL'; exception when insufficient_privilege then raise notice 'A cannot make itself admin: ok'; end; end $$;
do $$ begin begin update wif_profiles set photo_path = 'bbbbbbbb-0000-0000-0000-000000000002/x.jpg' where id = auth.uid(); raise exception 'SHOULD FAIL'; exception when raise_exception then if sqlerrm <> 'invalid_photo' then raise; end if; raise notice 'A cannot use B photo folder: ok'; end; end $$;
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated","user_metadata":{}}';
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
select 'B bootstrap, no name yet', coalesce(wif_bootstrap()->'profile'->>'display_name', '(none)');
select 'B sees only own row', count(*), min(id::text) from wif_profiles;
update wif_profiles set bio = 'hacked' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
reset role;
select 'A bio unchanged by B', bio from wif_profiles where id = 'bbbbbbbb-0000-0000-0000-000000000001';
select 'profiles per account', id, count(*) from wif_profiles where id::text like 'bbbbbbbb%' group by id order by id;
