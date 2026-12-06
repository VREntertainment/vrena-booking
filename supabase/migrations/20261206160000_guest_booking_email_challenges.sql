begin;

create table private.guest_booking_email_challenges (
  id uuid primary key,
  email_digest text not null check (email_digest ~ '^[0-9a-f]{64}$'),
  client_digest text not null check (client_digest ~ '^[0-9a-f]{64}$'),
  code_digest text not null check (code_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  remaining_attempts integer not null default 5 check (remaining_attempts between 0 and 5),
  proof_digest text unique check (proof_digest ~ '^[0-9a-f]{64}$'),
  proof_expires_at timestamptz,
  consumed_at timestamptz
);
alter table private.guest_booking_email_challenges enable row level security;
revoke all on private.guest_booking_email_challenges from public, anon, authenticated, service_role;
create index on private.guest_booking_email_challenges (email_digest, created_at desc);
create index on private.guest_booking_email_challenges (client_digest, created_at desc);
create index on private.guest_booking_email_challenges (created_at);

-- Counts are serialized across concurrently submitted sends. Do not store the
-- recipient, network address, verification code, or usable booking proof.
create function public.issue_guest_booking_email_challenge(
  p_id uuid, p_email_digest text, p_client_digest text, p_code_digest text
) returns boolean
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  if p_id is null or
      coalesce(p_email_digest, '') !~ '^[0-9a-f]{64}$' or
      coalesce(p_client_digest, '') !~ '^[0-9a-f]{64}$' or
      coalesce(p_code_digest, '') !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  perform pg_advisory_xact_lock(623714, hashtext(p_client_digest));
  perform pg_advisory_xact_lock(623715, hashtext(p_email_digest));
  delete from private.guest_booking_email_challenges
    where created_at < v_now - interval '1 hour';
  if (select count(*) from private.guest_booking_email_challenges
        where email_digest = p_email_digest and created_at > v_now - interval '1 minute') > 0
     or (select count(*) from private.guest_booking_email_challenges
        where email_digest = p_email_digest and created_at > v_now - interval '1 hour') >= 4
     or (select count(*) from private.guest_booking_email_challenges
        where client_digest = p_client_digest and created_at > v_now - interval '15 minutes') >= 25 then
    return false;
  end if;
  insert into private.guest_booking_email_challenges
    (id, email_digest, client_digest, code_digest, created_at, expires_at)
    values (p_id, p_email_digest, p_client_digest, p_code_digest, v_now, v_now + interval '10 minutes');
  return true;
end;
$$;

create function public.verify_guest_booking_email_challenge(
  p_id uuid, p_code_digest text, p_proof_digest text
) returns boolean
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_row private.guest_booking_email_challenges%rowtype;
begin
  if p_id is null or
      coalesce(p_code_digest, '') !~ '^[0-9a-f]{64}$' or
      coalesce(p_proof_digest, '') !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  select * into v_row from private.guest_booking_email_challenges where id = p_id for update;
  if not found or v_row.expires_at <= clock_timestamp() or
      v_row.remaining_attempts < 1 or v_row.proof_digest is not null then
    return false;
  end if;
  if v_row.code_digest <> p_code_digest then
    update private.guest_booking_email_challenges
      set remaining_attempts = remaining_attempts - 1 where id = p_id;
    return false;
  end if;
  update private.guest_booking_email_challenges
    set proof_digest = p_proof_digest, proof_expires_at = clock_timestamp() + interval '15 minutes',
        remaining_attempts = 0
    where id = p_id;
  return true;
end;
$$;

revoke all on function public.issue_guest_booking_email_challenge(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.verify_guest_booking_email_challenge(uuid,text,text) from public, anon, authenticated;
grant execute on function public.issue_guest_booking_email_challenge(uuid,text,text,text) to service_role;
grant execute on function public.verify_guest_booking_email_challenge(uuid,text,text) to service_role;

notify pgrst, 'reload schema';
commit;
