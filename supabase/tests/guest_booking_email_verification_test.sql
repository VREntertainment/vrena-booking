begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(14);

select ok(not has_function_privilege('anon','public.issue_guest_booking_email_challenge(uuid,text,text,text)','execute'), 'Only the email service can issue a challenge');
select ok(not has_function_privilege('authenticated','public.verify_guest_booking_email_challenge(uuid,text,text)','execute'), 'Only the email service can verify a challenge');
select ok(not has_table_privilege('anon','private.guest_booking_email_challenges','select'), 'Guest cannot read challenge metadata');
select has_trigger('private','guest_reservation_contacts','require_guest_booking_email_proof','Canonical reservation contact inserts use the proof guard');
select ok((select count(*)=4 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind='f' and p.proname in (
    'create_cafe_ticket_booking_request','create_guest_ticket_booking','create_sim_racing_booking','reserve_centre_mall_ticket'
  ) and pg_get_functiondef(p.oid) ~* 'insert[[:space:]]+into[[:space:]]+private[.]guest_reservation_contacts'),
  'All four canonical public guest checkout paths persist a guarded contact');

select ok((select count(*)=5 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('private','public') and p.prokind='f'
  and p.proname in ('create_ticket_booking','create_cafe_ticket_booking_request','create_guest_ticket_booking','create_sim_racing_booking','reserve_centre_mall_ticket')
  and position('perform private.require_non_anonymous_booking_account();' in pg_get_functiondef(p.oid))>0),
  'All five online account paths distinguish registered from anonymous authentication');

select ok((select pg_get_functiondef('private.require_guest_booking_email_proof()'::regprocedure)
  !~ 'auth[.]uid|is_anonymous'), 'Guest contact proof applies regardless of the customer account session');

select set_config('test.guest_id',gen_random_uuid()::text,true);
select set_config('test.guest_proof',encode(extensions.gen_random_bytes(32),'hex'),true);
set local role service_role;
select ok(public.issue_guest_booking_email_challenge(current_setting('test.guest_id')::uuid,
  encode(extensions.digest('guest-confirmation@example.org','sha256'),'hex'),repeat('f',64),repeat('e',64)), 'Service issues short-lived challenge');
select ok(not public.issue_guest_booking_email_challenge(gen_random_uuid(),
  encode(extensions.digest('guest-confirmation@example.org','sha256'),'hex'),repeat('f',64),repeat('e',64)), 'Send cooldown applies before dispatch');
select ok(public.verify_guest_booking_email_challenge(current_setting('test.guest_id')::uuid,
  repeat('e',64),encode(extensions.digest(current_setting('test.guest_proof'),'sha256'),'hex')), 'Valid code authorizes a single booking proof');
reset role;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.role','anon',true);
select set_config('request.headers',jsonb_build_object('x-vrena-guest-email-proof',current_setting('test.guest_proof'))::text,true);
set local role anon;
select lives_ok($q$select public.create_sim_racing_booking(
  (now() at time zone 'Asia/Ho_Chi_Minh')::date+79,'09:00','+84988009182','Confirmed email guest','guest-confirmation@example.org')$q$,
  'A verified guest can book without a login');
reset role;
select ok((select consumed_at is not null from private.guest_booking_email_challenges where id=current_setting('test.guest_id')::uuid), 'Proof consumption is committed with a successful booking');
select ok(exists(select 1 from private.guest_reservation_contacts where email='guest-confirmation@example.org'), 'The normal contact record was preserved');
select ok(exists(select 1 from public.staff_orders where customer_email='guest-confirmation@example.org' and payment_status='unpaid'), 'A confirmed guest reservation still pays at the venue');
select * from finish();
rollback;
