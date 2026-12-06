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
set local search_path=public,extensions;
select no_plan();
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select public.ensure_guest_ticket_profile('+84900000771','PRIVATE SAVED NAME');
select set_config('test.unit_price',(public.ticket_tariff_unit_price('ha-do-centrosa','individual',current_date+61,'16:00'))::text,true);
select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.role','anon',true);
set local role anon;
select is(public.create_guest_ticket_booking('individual',current_date+61,'16:00',60,2,1,array['revolta'],current_setting('test.unit_price')::integer,current_setting('test.unit_price')::integer*4,'+84900000771',null, null, pg_temp.verified_booking_email('guest@example.org'))->>'guest_name',null::text,'Ha Do omitted name never discloses saved name');
select is(public.create_cafe_ticket_booking_request('individual',current_date+61,'16:00',60,2,1,array['revolta'],'+84900000771','  ', null, pg_temp.verified_booking_email('guest@example.org'))->>'guest_name',null::text,'Thao Dien whitespace never discloses saved name');
select is(public.create_cafe_ticket_booking_request('individual',current_date+62,'16:00',60,2,1,array['revolta'],'+84900000771','Supplied Name', null, pg_temp.verified_booking_email('guest@example.org'))->>'guest_name','Supplied Name','Supplied guest name still returned');
reset role;
select * from finish();
rollback;
