-- Separate admission from the booking transaction so a failed booking does
-- not roll back the attempt budget. Store only the normalized code digest.
create table private.payment_voucher_booking_admission (
  request_id uuid primary key,
  booking_name text not null,
  actor_id uuid,
  code_digest bytea not null,
  created_at timestamptz not null
);
create index payment_voucher_booking_admission_created_idx
  on private.payment_voucher_booking_admission (created_at);
alter table private.payment_voucher_booking_admission enable row level security;
revoke all on private.payment_voucher_booking_admission from public, anon, authenticated;

create function public.admit_payment_voucher_booking(p_name text, p_code text, p_request_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $admit$
declare
  v_actor uuid := auth.uid();
  v_digest bytea;
  v_now timestamptz;
  v_admission private.payment_voucher_booking_admission%rowtype;
begin
  if p_request_id is null or p_code is null or p_code !~ '^[A-Za-z2-9]{8}$'
    or p_name is null or p_name not in ('create_ticket_booking','create_guest_ticket_booking','create_cafe_ticket_booking_request','create_sim_racing_booking') then
    return false;
  end if;
  -- Same lock as redemption keeps a retry from racing a completed request.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));
  if exists (select 1 from private.payment_voucher_booking_requests where id = p_request_id) then
    -- The booking RPC checks its original full fingerprint before returning.
    -- No voucher lookup can be reached with an already-completed request ID.
    return true;
  end if;
  v_digest := extensions.digest(pg_catalog.upper(p_code), 'sha256');
  perform pg_catalog.pg_advisory_xact_lock(623718, 0);
  v_now := pg_catalog.clock_timestamp();
  select * into v_admission from private.payment_voucher_booking_admission where request_id = p_request_id;
  if found and v_admission.created_at > v_now - interval '10 minutes' then
    return v_admission.booking_name = p_name
       and v_admission.actor_id is not distinct from v_actor
       and v_admission.code_digest = v_digest;
  end if;
  if found and (v_admission.booking_name <> p_name or v_admission.actor_id is distinct from v_actor
     or v_admission.code_digest <> v_digest) then
    return false;
  end if;
  delete from private.payment_voucher_booking_admission where created_at <= v_now - interval '1 hour';
  if (select count(*) from private.payment_voucher_booking_admission where created_at > v_now - interval '1 minute') >= 60
     or (select count(*) from private.payment_voucher_booking_admission where created_at > v_now - interval '1 hour') >= 300 then
    return false;
  end if;
  insert into private.payment_voucher_booking_admission(request_id, booking_name, actor_id, code_digest, created_at)
    values (p_request_id, p_name, v_actor, v_digest, v_now)
  on conflict (request_id) do update set created_at = excluded.created_at;
  return true;
end;
$admit$;
revoke all on function public.admit_payment_voucher_booking(text,text,uuid) from public;
grant execute on function public.admit_payment_voucher_booking(text,text,uuid) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
