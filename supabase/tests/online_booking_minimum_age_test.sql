begin;
set local search_path = public, extensions;
select plan(8);

select ok(
  not has_function_privilege('anon', 'private.require_online_booking_minimum_age()', 'execute')
  and not has_function_privilege('authenticated', 'private.require_online_booking_minimum_age()', 'execute'),
  'the policy helper is not callable by browser roles'
);

select is(
  (
    select count(*)
    from unnest(array[
      'public.create_ticket_booking(text,date,time,integer,integer,integer,text[],integer,integer,integer,text,text)'::regprocedure,
      'public.create_guest_ticket_booking(text,date,time,integer,integer,integer,text[],integer,integer,text,text,text,text)'::regprocedure,
      'public.create_cafe_ticket_booking_request(text,date,time,integer,integer,integer,text[],text,text,text,text)'::regprocedure
    ]) as f(signature)
    where strpos(pg_get_functiondef(f.signature), 'perform private.require_online_booking_minimum_age();') > 0
      and strpos(pg_get_functiondef(f.signature), 'perform private.require_online_booking_minimum_age();')
        < strpos(pg_get_functiondef(f.signature), 'perform private.guard_duplicate_ticket_booking(')
  ),
  3::bigint,
  'all VR ticket creation entry points enforce minimum age ahead of booking work'
);

select ok(
  pg_get_functiondef('private.create_sim_racing_booking(date,time,text,text)'::regprocedure)
    ~ 'perform private\.require_online_booking_minimum_age\(\);(.|\n)*v_phone := v_customer\.phone;',
  'SIM Racing enforces minimum age inside its signed-in booking branch'
);
select ok(
  pg_get_functiondef('public.reserve_centre_mall_ticket(date,time,integer,text,text,text,boolean,uuid)'::regprocedure)
    ~ 'if not p_walk_in then[[:space:]]+perform private\.require_online_booking_minimum_age\(\);',
  'Centre Mall applies the online age policy separately from staff walk-ins'
);

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into auth.users (id, email) values
  ('89000000-0000-4000-8000-000000000071', 'adult-age-policy@example.invalid'),
  ('89000000-0000-4000-8000-000000000072', 'boundary-age-policy@example.invalid'),
  ('89000000-0000-4000-8000-000000000073', 'unknown-age-policy@example.invalid');
insert into public.profiles (id, full_name, birthday) values
  ('89000000-0000-4000-8000-000000000071', 'Adult booking fixture', ((now() at time zone 'Asia/Ho_Chi_Minh')::date - interval '30 years')::date),
  ('89000000-0000-4000-8000-000000000072', 'Boundary booking fixture', ((now() at time zone 'Asia/Ho_Chi_Minh')::date - interval '13 years')::date),
  ('89000000-0000-4000-8000-000000000073', 'Legacy booking fixture', null)
on conflict (id) do update set birthday = excluded.birthday;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"89000000-0000-4000-8000-000000000071"}', true);
select lives_ok('select private.require_online_booking_minimum_age()', 'an adult may continue booking');
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"89000000-0000-4000-8000-000000000072"}', true);
select lives_ok('select private.require_online_booking_minimum_age()', 'an account that turns 13 today may continue under existing rules');
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"89000000-0000-4000-8000-000000000073"}', true);
select lives_ok('select private.require_online_booking_minimum_age()', 'legacy accounts without a birthday retain existing eligibility');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select lives_ok('select private.require_online_booking_minimum_age()', 'anonymous and guest behavior is unchanged by the authenticated policy');

select * from finish();
rollback;
