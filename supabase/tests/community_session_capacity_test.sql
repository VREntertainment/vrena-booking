begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(9);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into auth.users(id, email) values
  ('97100000-0000-4000-8000-000000000001', 'capacity-owner@example.invalid'),
  ('97100000-0000-4000-8000-000000000002', 'capacity-first@example.invalid'),
  ('97100000-0000-4000-8000-000000000003', 'capacity-next@example.invalid');
insert into public.profiles(id, full_name, role, phone)
select id, 'Capacity fixture', 'player', '+9991' || right(id::text, 8)
from auth.users where id::text like '97100000%'
on conflict(id) do update set role = excluded.role, phone = excluded.phone;

insert into public.sessions(id, owner_id, name, date, start_time, max_players, game_options, visibility, invite_code)
values
  ('97100000-0000-4000-8000-000000000010', '97100000-0000-4000-8000-000000000001',
    'Capacity public fixture', current_date + 1200, '13:00', 1, array['laser-tag'], 'public', null),
  ('97100000-0000-4000-8000-000000000011', '97100000-0000-4000-8000-000000000001',
    'Capacity private fixture', current_date + 1200, '15:00', 1, array['laser-tag'], 'private', 'CAPACITY11');

select has_trigger('public', 'session_participants', 'session_participants_enforce_community_capacity',
  'Roster writes have a database capacity backstop');
select has_trigger('public', 'sessions', 'sessions_enforce_community_capacity',
  'Capacity edits have a database capacity backstop');
select ok(not has_function_privilege('authenticated', 'private.enforce_community_session_capacity()', 'execute')
          and not has_function_privilege('anon', 'private.enforce_community_session_capacity()', 'execute'),
  'Capacity guard is not an API callable by browser roles');

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"97100000-0000-4000-8000-000000000002","is_anonymous":false}', true);
select lives_ok($q$insert into public.session_participants(session_id,profile_id,display_name)
  values ('97100000-0000-4000-8000-000000000010', auth.uid(), 'First player')$q$,
  'Public join takes the available seat');
select lives_ok($q$select public.join_private_session_with_code('97100000-0000-4000-8000-000000000011', 'CAPACITY11', 'First player')$q$,
  'Private-code join takes the available seat');
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"97100000-0000-4000-8000-000000000003","is_anonymous":false}', true);
select lives_ok($q$insert into public.session_waitlist(session_id,profile_id,display_name)
  values ('97100000-0000-4000-8000-000000000010', auth.uid(), 'Next player')$q$,
  'Next player can join the public waitlist');
select lives_ok($q$select public.join_private_session_waitlist_with_code('97100000-0000-4000-8000-000000000011', 'CAPACITY11', 'Next player')$q$,
  'Next player can join the private waitlist with the code');

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.session_participants
set deleted_at = now()
where session_id in ('97100000-0000-4000-8000-000000000010','97100000-0000-4000-8000-000000000011')
  and profile_id = '97100000-0000-4000-8000-000000000002';
select is((select count(*) from public.session_participants
  where session_id in ('97100000-0000-4000-8000-000000000010','97100000-0000-4000-8000-000000000011')
    and profile_id = '97100000-0000-4000-8000-000000000003' and deleted_at is null), 2::bigint,
  'A departure promotes the waiting player in each session');
select is((select count(*) from public.session_waitlist
  where session_id in ('97100000-0000-4000-8000-000000000010','97100000-0000-4000-8000-000000000011')), 0::bigint,
  'Promotion removes both waitlist entries');
select * from finish();
rollback;
