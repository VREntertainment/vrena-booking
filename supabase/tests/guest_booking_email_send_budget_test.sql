begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(3);

-- Ordinary callers are admitted below the shared ceiling.
select ok(public.issue_guest_booking_email_challenge(gen_random_uuid(),
  repeat('a',64),repeat('b',64),repeat('c',64)), 'Normal verification requests below the ceiling still work');

-- Isolated fixtures represent recent sends without sending any real mail.
insert into private.guest_booking_email_challenges (id,email_digest,client_digest,code_digest,expires_at)
select gen_random_uuid(),md5('email:'||id)||md5('email:'||id),
  md5('client:'||id)||md5('client:'||id),repeat('c',64),clock_timestamp()+interval '10 minutes'
from generate_series(1,59) id;
select ok(not public.issue_guest_booking_email_challenge(gen_random_uuid(),
  repeat('d',64),repeat('e',64),repeat('f',64)), 'A full shared short-window budget declines another send');

update private.guest_booking_email_challenges set created_at=clock_timestamp()-interval '20 minutes';
insert into private.guest_booking_email_challenges (id,email_digest,client_digest,code_digest,created_at,expires_at)
select gen_random_uuid(),md5('more-email:'||id)||md5('more-email:'||id),
  md5('more-client:'||id)||md5('more-client:'||id),repeat('c',64),
  clock_timestamp()-interval '20 minutes',clock_timestamp()-interval '10 minutes'
from generate_series(1,120) id;
select ok(not public.issue_guest_booking_email_challenge(gen_random_uuid(),
  repeat('d',64),repeat('e',64),repeat('f',64)), 'The shared hourly ceiling still applies between bursts');

select * from finish();
rollback;
