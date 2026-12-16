create or replace function public.issue_guest_booking_email_challenge(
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
  -- Serialize this globally so a burst cannot exceed the shared budget.
  perform pg_advisory_xact_lock(623716, 0);
  v_now := clock_timestamp();
  perform pg_advisory_xact_lock(623714, hashtext(p_client_digest));
  perform pg_advisory_xact_lock(623715, hashtext(p_email_digest));
  delete from private.guest_booking_email_challenges
    where created_at < v_now - interval '1 hour';
  if (select count(*) from private.guest_booking_email_challenges
        where created_at > v_now - interval '15 minutes') >= 60
     or (select count(*) from private.guest_booking_email_challenges
        where created_at > v_now - interval '1 hour') >= 180
     or (select count(*) from private.guest_booking_email_challenges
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

