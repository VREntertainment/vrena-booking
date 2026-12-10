begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into auth.users(id,email) values ('89200000-0000-4000-8000-000000000001','backfill-admin@example.invalid');
insert into public.profiles(id,full_name,role) values ('89200000-0000-4000-8000-000000000001','Games test','admin') on conflict(id) do update set role='admin';
insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at) values ('89200000-0000-4000-8000-000000000002','89200000-0000-4000-8000-000000000001','totp','verified','LOCAL-TEST-ONLY',now(),now());

insert into public.sessions(id,owner_id,name,date,start_time,max_players,game_options,booking_type,venue_key,status)
select ('89200000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'89200000-0000-4000-8000-000000000001','Backfill fixture',
case when i=15 then '2027-01-01'::date else '2026-11-01'::date+i end,'17:00',1,'{}','ticket',
case when i=14 then 'cafe-des-stagiaires' else 'ha-do-centrosa' end,
case when i=16 then 'cancelled' else 'open' end from generate_series(11,18) i;
update public.sessions set game_selection_explicit=id<>'89200000-0000-4000-8000-000000000017',confirmed_game_id='laser-limbo',game_options=array['laser-limbo','spatial-ops']
where id::text like '89200000-%';
update public.sessions set deleted_at=now() where id='89200000-0000-4000-8000-000000000018';
insert into public.staff_session_games_played(session_id,game_ids,confirmed_by) values
('89200000-0000-4000-8000-000000000012',array['city-z'],'89200000-0000-4000-8000-000000000001'),
('89200000-0000-4000-8000-000000000013','{}','89200000-0000-4000-8000-000000000001');
select is(private.backfill_ha_do_booked_games('2026-12-09'),1,'Only eligible missing Ha Do records are backfilled');
select is(private.backfill_ha_do_booked_games('2026-12-09'),0,'Backfill is idempotent');
select is((select game_ids from public.staff_session_games_played where session_id='89200000-0000-4000-8000-000000000011'),array['laser-limbo','spatial-ops'],'Explicit booked games are deduplicated and copied');
select ok((select confirmed_by is null and recording_source='booked_game_backfill' from public.staff_session_games_played where session_id='89200000-0000-4000-8000-000000000011'),'Imported games have honest provenance');
select is((select game_ids from public.staff_session_games_played where session_id='89200000-0000-4000-8000-000000000012'),array['city-z'],'Existing gameplay wins over booked games');
select is((select cardinality(game_ids) from public.staff_session_games_played where session_id='89200000-0000-4000-8000-000000000013'),0,'Explicit empty confirmation is preserved');
select is((select count(*)::integer from public.staff_session_games_played where session_id::text like '89200000-%'),3,'Other venues, future, cancelled, defaults and deleted bookings are excluded');
select ok(not has_function_privilege('authenticated','private.backfill_ha_do_booked_games(date)','execute'),'Clients cannot run the backfill');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"89200000-0000-4000-8000-000000000001","aal":"aal2"}',true);
select lives_ok($q$select public.staff_confirm_games_played('89200000-0000-4000-8000-000000000011',array['city-z'],(select updated_at from public.staff_session_games_played where session_id='89200000-0000-4000-8000-000000000011'))$q$,'Staff can revise imported games');
select ok((select recording_source='staff_confirmation' and confirmed_by='89200000-0000-4000-8000-000000000001' from public.staff_session_games_played where session_id='89200000-0000-4000-8000-000000000011'),'Staff confirmation replaces import provenance');
select * from finish();
rollback;
