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
select plan(4);
select throws_ok($q$select public.create_cafe_ticket_booking_request('individual', current_date + 90, '15:29', 30, 1, 1, array[]::text[], '+84901234568', null, null, 'guest@example.org')$q$, 'P0001', 'Selected time is outside VRena Thao Dien opening hours.', 'CS rejects starts before 15:30');
select lives_ok($q$select public.create_cafe_ticket_booking_request('individual', current_date + 90, '15:30', 30, 1, 1, array[]::text[], '+84901234568', null, null, pg_temp.verified_booking_email('guest@example.org'))$q$, 'CS accepts 15:30 and proceeds to guest validation');
select lives_ok($q$select public.create_cafe_ticket_booking_request('individual', current_date + 90, '22:30', 30, 1, 1, array[]::text[], '+84901234568', null, null, pg_temp.verified_booking_email('guest@example.org'))$q$, 'CS accepts a session ending at 23:00');
select throws_ok($q$select public.create_cafe_ticket_booking_request('individual', current_date + 90, '22:31', 30, 1, 1, array[]::text[], '+84901234568', null, null, 'guest@example.org')$q$, 'P0001', 'Selected time is outside VRena Thao Dien opening hours.', 'CS rejects sessions ending after 23:00');
select * from finish();
rollback;
