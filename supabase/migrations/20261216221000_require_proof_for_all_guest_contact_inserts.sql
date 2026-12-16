-- A guest contact always needs email proof, regardless of sign-in state.
-- Trusted server-side settlement remains compatible; signed-in account
-- checkout does not write a guest contact.
create or replace function private.require_guest_booking_email_proof() returns trigger
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_proof text;
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  v_proof := (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb)->>'x-vrena-guest-email-proof';
  if coalesce(v_proof, '') !~ '^[0-9a-f]{64}$' then
    raise exception using errcode='28000', message='Guest email verification required.';
  end if;
  update private.guest_booking_email_challenges
    set consumed_at = clock_timestamp()
    where proof_digest = encode(extensions.digest(v_proof, 'sha256'), 'hex')
      and email_digest = encode(extensions.digest(lower(btrim(new.email)), 'sha256'), 'hex')
      and proof_expires_at > clock_timestamp() and consumed_at is null;
  if not found then
    raise exception using errcode='28000', message='Guest email verification required.';
  end if;
  return new;
end;
$$;
