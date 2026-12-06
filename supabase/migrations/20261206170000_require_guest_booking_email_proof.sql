begin;

-- The four canonical guest checkout functions write the same private contact
-- record before a booking commits. A failure rolls back seats, orders, and
-- voucher changes, as well as proof consumption. Idempotent retries that
-- return a prior booking do not write another contact record.
create function private.require_guest_booking_email_proof() returns trigger
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_proof text;
begin
  if auth.role() = 'service_role' or
      (auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true') then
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
revoke all on function private.require_guest_booking_email_proof() from public, anon, authenticated, service_role;
create trigger require_guest_booking_email_proof
before insert on private.guest_reservation_contacts
for each row execute function private.require_guest_booking_email_proof();

-- A Supabase anonymous session can carry an auth.uid(), but it is not
-- a signed-in account for this purpose. Public booking routes must not
-- treat it as such before choosing the account/guest paths.
create function private.require_non_anonymous_booking_account() returns void
language plpgsql stable security definer
set search_path = pg_catalog
as $booking_account$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is not null and coalesce(auth.role(),'') <> 'service_role' and (
    auth.jwt()->>'is_anonymous' = 'true'
    or exists (select 1 from auth.users where id=v_actor and is_anonymous)
  ) then
    raise exception using errcode='28000', message='Sign out and verify your email to book as a guest.';
  end if;
end;
$booking_account$;
revoke all on function private.require_non_anonymous_booking_account() from public, anon, authenticated, service_role;

do $migration$
declare
  target regprocedure;
  definition text;
  marker constant text := 'perform private.require_online_booking_minimum_age();';
  guard constant text := 'perform private.require_non_anonymous_booking_account();';
begin
  foreach target in array array[
    'public.create_ticket_booking(text,date,time,integer,integer,integer,text[],integer,integer,integer,text,text)'::regprocedure,
    'public.create_guest_ticket_booking(text,date,time,integer,integer,integer,text[],integer,integer,text,text,text,text)'::regprocedure,
    'public.create_cafe_ticket_booking_request(text,date,time,integer,integer,integer,text[],text,text,text,text)'::regprocedure,
    'private.create_sim_racing_booking(date,time,text,text)'::regprocedure,
    'public.reserve_centre_mall_ticket(date,time,integer,text,text,text,boolean,uuid)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    if (length(definition) - length(replace(definition,marker,''))) <> length(marker) then
      raise exception 'Guest email proof: reviewed booking definition changed for %', target;
    end if;
    execute replace(definition,marker,marker||E'\n  '||guard);
  end loop;
end;
$migration$;

notify pgrst, 'reload schema';
commit;
