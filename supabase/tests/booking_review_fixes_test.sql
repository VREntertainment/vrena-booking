-- Run on the local schema-only database. Every fixture rolls back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

do $$ begin
  if exists (select 1 from private.integration_settings where key = 'google_sheets_webhook_url' and nullif(value, '') is not null) then
    raise exception 'Run this test on a local schema-only database without integrations.';
  end if;
end $$;

-- Supply a fresh already-verified proof for each legitimate guest fixture.
-- This temporary helper is never installed as a deployed database function.
create function pg_temp.verified_booking_email(p_email text) returns text
language plpgsql volatile security definer set search_path=pg_catalog as $verified_guest_fixture$
declare
  v_proof text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into private.guest_booking_email_challenges
      (id,email_digest,client_digest,code_digest,expires_at,proof_digest,proof_expires_at)
    values (gen_random_uuid(),encode(extensions.digest(p_email,'sha256'),'hex'),
      repeat('1',64),repeat('2',64),now()+interval '5 minutes',
      encode(extensions.digest(v_proof,'sha256'),'hex'),now()+interval '5 minutes');
  perform set_config('request.headers',jsonb_build_object('x-vrena-guest-email-proof',v_proof)::text,true);
  return p_email;
end $verified_guest_fixture$;

select plan(27);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.role', 'anon', true);
select set_config('request.jwt.claim.sub', '', true);

select is(public.ticket_minimum_duration_minutes('cafe-des-stagiaires', date '2026-09-05', 5, 1), 45, 'Cafe five players fit 45 minutes');
select is(public.ticket_minimum_duration_minutes('cafe-des-stagiaires', date '2026-09-05', 8, 1), 45, 'Cafe eight players fit 45 minutes');
select is(public.ticket_minimum_duration_minutes('cafe-des-stagiaires', date '2026-09-05', 9, 1), 45, 'Cafe ninth guest fits the same block');
select is(public.ticket_minimum_duration_minutes('ha-do-centrosa', date '2026-09-05', 5, 1), 45, 'Ha Do accepts five guests in one block');
select is(public.ticket_minimum_duration_minutes('ha-do-centrosa', date '2026-09-05', 8, 2), 45, 'Ha Do two arenas fit eight players');

-- Exercise the actual deployed request endpoint, including profile/session writes,
-- duration validation and price calculation, for each relevant capacity boundary.
select is(
  (public.create_cafe_ticket_booking_request('individual', current_date + 40 + players, time '16:00', duration, players, 1,
    array['revolta'], '+8499900' || lpad(players::text, 4, '0'), 'Local booking regression', null, pg_temp.verified_booking_email('guest@example.org'))->>'ticket_total_price')::integer,
  expected_total, format('Cafe endpoint accepts %s players / %s minutes with the correct price', players, duration)
)
from (values
  (1,30,240000), (4,30,960000), (5,30,1140000), (6,30,1368000),
  (7,30,1596000), (8,30,1824000), (9,60,3648000), (16,60,3648000)
) cases(players,duration,expected_total);

select throws_ok($q$select public.create_cafe_ticket_booking_request('individual', current_date + 80, time '16:00', 30, 17, 1,
  array['revolta'], '+84999000999', 'Local regression', null, 'guest@example.org')$q$, 'P0001',
  'Invalid player count.', 'Cafe rejects more than sixteen guests');
select throws_ok($q$select public.create_cafe_ticket_booking_request('individual', current_date + 80, time '16:00', 30, 8, 2,
  array['revolta'], '+84999000998', 'Local regression', null, 'guest@example.org')$q$, 'P0001',
  'VRena Thao Dien bookings use one arena.', 'Cafe rejects a second arena');

set local timezone = 'UTC';
select is(public.ticket_booking_start_is_past(date '2026-09-05', time '12:00', timestamptz '2026-09-05 06:00+00'), true, 'Noon Vietnam is past at 13:00 Vietnam even in UTC');
select is(public.ticket_booking_start_is_past(date '2026-09-05', time '14:00', timestamptz '2026-09-05 06:00+00'), false, '14:00 Vietnam remains in the future at 13:00');
select is(public.ticket_booking_start_is_past(date '2026-09-05', time '00:00', timestamptz '2026-09-04 17:00+00'), true, 'Exact Vietnam midnight is not bookable');
set local timezone = 'America/New_York';
select is(public.ticket_booking_start_is_past(date '2026-09-05', time '00:15', timestamptz '2026-09-04 17:00+00'), false, 'Midnight boundary is independent of database session timezone');
set local timezone = 'UTC';

select throws_ok($q$select public.create_guest_ticket_booking('individual', current_date - 1, time '16:00', 30, 1, 1,
  array['revolta'], 0, 0, '+84999000997', 'Local regression', null, 'guest@example.org')$q$, 'P0001', 'Selected time is already past.', 'Guest Ha Do endpoint rejects a past slot');
select throws_ok($q$select public.create_cafe_ticket_booking_request('individual', current_date - 1, time '16:00', 30, 1, 1,
  array['revolta'], '+84999000996', 'Local regression', null, 'guest@example.org')$q$, 'P0001', 'Selected time is already past.', 'Cafe endpoint rejects a past slot');
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',gen_random_uuid())::text, true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok($q$select public.create_ticket_booking('individual', current_date - 1, time '16:00', 30, 1, 1,
  array['revolta'], 0, 0)$q$, 'P0001', 'Selected time is already past.', 'Authenticated Ha Do endpoint rejects a past slot');

select ok(not has_function_privilege('anon', 'public.ticket_minimum_duration_minutes(text,date,integer,integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.ticket_minimum_duration_minutes(text,date,integer,integer)', 'execute'), 'Capacity helper is not exposed to browser roles');
select ok(not has_function_privilege('anon', 'public.ticket_booking_start_is_past(date,time without time zone,timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.ticket_booking_start_is_past(date,time without time zone,timestamptz)', 'execute'), 'Time helper is not exposed to browser roles');
select ok(has_function_privilege('anon', 'public.create_cafe_ticket_booking_request(text,date,time without time zone,integer,integer,integer,text[],text,text,text)', 'execute'), 'Guest Cafe endpoint retains its existing grant');
select is((select count(*)::integer from public.staff_games where slug in ('revolta','city-z','station-zarya') and active), 3, 'All advertised ANVIO games are active staff choices');
select is((select count(*)::integer from public.sessions where venue_key='cafe-des-stagiaires' and ticket_status='confirmed' and date between current_date+41 and current_date+56), 8, 'Successful Cafe fixtures are confirmed immediately');

select * from finish();
rollback;
