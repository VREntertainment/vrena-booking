begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

select set_config(
  'request.jwt.claims',
  '{"sub":"51111111-1111-4111-8111-111111111111","role":"service_role","is_anonymous":false}',
  true
);

insert into auth.users (id, email)
values
  ('51111111-1111-4111-8111-111111111111', 'push-owner@example.invalid'),
  ('52222222-2222-4222-8222-222222222222', 'aal2-admin@example.invalid'),
  ('53333333-3333-4333-8333-333333333333', 'message-author@example.invalid');

insert into public.profiles (id, email, full_name, role)
values
  ('51111111-1111-4111-8111-111111111111', 'push-owner@example.invalid', 'Push Owner', 'player'),
  ('52222222-2222-4222-8222-222222222222', 'aal2-admin@example.invalid', 'AAL2 Admin', 'admin'),
  ('53333333-3333-4333-8333-333333333333', 'message-author@example.invalid', 'Message Author', 'player')
on conflict (id) do update
set email = excluded.email,
    full_name = excluded.full_name,
    role = excluded.role;

insert into auth.mfa_factors (
  id,
  user_id,
  friendly_name,
  factor_type,
  status,
  created_at,
  updated_at,
  secret
) values (
  '52ffffff-ffff-4fff-8fff-ffffffffffff',
  '52222222-2222-4222-8222-222222222222',
  'Security fixture',
  'totp',
  'verified',
  now(),
  now(),
  'SECURITY-FIXTURE-ONLY'
);

insert into public.sessions (
  id,
  owner_id,
  name,
  date,
  start_time,
  max_players,
  visibility,
  booking_type
) values (
  '5aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '51111111-1111-4111-8111-111111111111',
  'AAL2 message fixture',
  current_date + 1,
  '10:00',
  4,
  'public',
  'community'
);

select ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'push_subscriptions'
      and policyname = 'users create own push subscriptions'
      and position('apple' in coalesce(with_check, '')) > 0
      and position('mozilla' in coalesce(with_check, '')) > 0
      and position('windows' in coalesce(with_check, '')) > 0
  ),
  'push subscription inserts enforce the provider allowlist'
);

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"51111111-1111-4111-8111-111111111111","role":"authenticated","email":"push-owner@example.invalid","aal":"aal1","is_anonymous":false}',
  true
);

select lives_ok(
  $$
    insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
    values (
      '51111111-1111-4111-8111-111111111111',
      'https://web.push.apple.com/VALID-TOKEN',
      'p256dh-fixture',
      'auth-fixture'
    )
  $$,
  'a recognized Apple Web Push subscription remains valid'
);

select throws_ok(
  $$
    insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
    values (
      '51111111-1111-4111-8111-111111111111',
      'https://169.254.169.254/latest/meta-data',
      'p256dh-fixture',
      'auth-fixture'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "push_subscriptions"',
  'a private-network HTTPS endpoint cannot be registered'
);

select throws_ok(
  $$
    insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
    values (
      '51111111-1111-4111-8111-111111111111',
      'https://web.push.apple.com.evil.example/push',
      'p256dh-fixture',
      'auth-fixture'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "push_subscriptions"',
  'a deceptive push-provider hostname cannot be registered'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"52222222-2222-4222-8222-222222222222","role":"authenticated","email":"aal2-admin@example.invalid","aal":"aal1","is_anonymous":false}',
  true
);

select is(
  public.current_staff_role_rank(),
  0,
  'an AAL1 admin receives no staff rank'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"52222222-2222-4222-8222-222222222222","role":"authenticated","email":"aal2-admin@example.invalid","aal":"aal2","is_anonymous":false}',
  true
);

select is(
  public.current_staff_role_rank(),
  100,
  'a verified AAL2 admin retains the admin rank'
);

select * from finish();
rollback;
