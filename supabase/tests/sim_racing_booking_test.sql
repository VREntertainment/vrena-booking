begin;
create extension if not exists pgtap with schema extensions;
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
set local search_path = public, extensions;
select plan(3);
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
select public.create_sim_racing_booking((now() at time zone 'Asia/Ho_Chi_Minh')::date+10,'09:00','0900000099','SIM rollback test', pg_temp.verified_booking_email('guest@example.org'));
reset role;
do $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date+10; s public.sessions%rowtype;
begin
  select * into strict s from public.sessions where confirmed_game_id='sim-racing' and date=d;
  assert s.venue_key='ha-do-centrosa' and s.duration_minutes=15 and s.max_players=1 and s.arena_count=0 and s.ticket_total_price=150000;
  assert exists(select 1 from public.staff_orders where session_id=s.id and total=150000 and arena_id='sim-racing-1' and payment_status='unpaid' and booking_source='website');
  assert not exists(select 1 from public.sim_racing_available_times(d) where start_time='09:00');
  assert exists(select 1 from public.sim_racing_available_times(d) where start_time='09:15');
  assert exists(select 1 from public.sim_racing_available_times(d) where start_time='21:30');
  assert not exists(select 1 from public.sim_racing_available_times(d) where start_time > '21:30');
  begin
    perform public.create_sim_racing_booking(d,'21:45','0900000098','After cutoff', 'guest@example.org');
    raise exception 'TEST FAILED: late slot permitted';
  exception when raise_exception then
    if SQLERRM <> 'Choose a 15-minute SIM Racing slot between 09:00 and 21:30.' then raise; end if;
  end;
  begin
    perform public.create_sim_racing_booking(d,'09:00','0900000098','Second driver', 'guest@example.org');
    raise exception 'TEST FAILED: duplicate permitted';
  exception when raise_exception then
    if SQLERRM <> 'This simulator slot was just booked. Please choose another time.' then raise; end if;
  end;
  begin
    perform public.create_sim_racing_booking(d,'09:05','0900000098','Wrong slot', 'guest@example.org');
    raise exception 'TEST FAILED: non-grid slot permitted';
  exception when raise_exception then
    if SQLERRM <> 'Choose a 15-minute SIM Racing slot between 09:00 and 21:30.' then raise; end if;
  end;
  perform public.create_sim_racing_booking(d,'09:15','0900000098','Next driver', pg_temp.verified_booking_email('guest@example.org'));
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  begin
    update public.sessions set venue_key='cafe-des-stagiaires' where id=s.id;
    raise exception 'TEST FAILED: Thao Dien permitted';
  exception when check_violation then null; end;
  begin
    update public.sessions set duration_minutes=30 where id=s.id;
    raise exception 'TEST FAILED: wrong duration permitted';
  exception when check_violation then null; end;
  update public.sessions set status='cancelled',ticket_status='cancelled' where id=s.id;
  assert exists(select 1 from public.sim_racing_available_times(d) where start_time='09:00');
end $$;
select pass('SIM Racing: price, duration, venue, capacity, adjacent slots, guest access, and cancellation verified');
select ok(not has_function_privilege('anon', 'public.staff_update_sim_racing_booking(uuid,jsonb)', 'execute'), 'Guests cannot edit SIM Racing bookings');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1"}',true);
select throws_ok($q$select public.staff_update_sim_racing_booking(gen_random_uuid(),'{}'::jsonb)$q$, 'P0001', 'Staff access required.', 'SIM Racing edits reject callers without staff authorization');
reset role;
select * from finish();

rollback;
