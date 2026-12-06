begin;

-- Enforce the existing online-booking policy against the authenticated
-- account's recorded birthday. Do not use caller-supplied guest/contact data
-- as the account identity, or change the policy for unrecorded ages.
create function private.require_online_booking_minimum_age()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if v_actor is not null and exists (
    select 1 from public.profiles p
    where p.id = v_actor
      and p.deleted_at is null
      and p.birthday <= v_today
      and p.birthday > (v_today - interval '13 years')::date
  ) then
    raise exception using errcode = '42501',
      message = 'For players under 13, a parent or guardian must contact staff to arrange the booking.';
  end if;
end;
$$;
revoke all on function private.require_online_booking_minimum_age() from public, anon, authenticated;

-- Amend the installed definitions in place, preserving their signatures,
-- grants, venue/capacity checks, duplicate guards, and payment logic. The
-- compatibility RPCs and voucher wrappers delegate new bookings to these
-- implementations, so the policy does not depend on the client or transport.
do $migration$
declare
  target record;
  definition text;
  guard constant text := '  perform private.require_online_booking_minimum_age();';
begin
  for target in
    select * from (values
      ('public.create_ticket_booking(text,date,time,integer,integer,integer,text[],integer,integer,integer,text,text)'::regprocedure,
        '  perform private.guard_duplicate_ticket_booking(', 'before'),
      ('public.create_guest_ticket_booking(text,date,time,integer,integer,integer,text[],integer,integer,text,text,text,text)'::regprocedure,
        '  perform private.guard_duplicate_ticket_booking(', 'before'),
      ('public.create_cafe_ticket_booking_request(text,date,time,integer,integer,integer,text[],text,text,text,text)'::regprocedure,
        '  perform private.guard_duplicate_ticket_booking(', 'before'),
      ('private.create_sim_racing_booking(date,time,text,text)'::regprocedure,
        '    if v_customer.birthday > (now() at time zone ''Asia/Ho_Chi_Minh'')::date - interval ''13 years'' then raise exception ''A parent or guardian must make this booking.''; end if;', 'before'),
      ('public.reserve_centre_mall_ticket(date,time,integer,text,text,text,boolean,uuid)'::regprocedure,
        '  if not p_walk_in then' || E'\n' || '    if v_user_id is null then', 'after-idempotency')
    ) as t(signature, marker, method)
  loop
    definition := pg_get_functiondef(target.signature);
    if (length(definition) - length(replace(definition, target.marker, ''))) <> length(target.marker) then
      raise exception 'Online booking entry point changed; review minimum age guard for %', target.signature;
    end if;
    if target.method = 'after-idempotency' then
      definition := replace(definition, target.marker,
        '  if not p_walk_in then' || E'\n  ' || guard || E'\n' || '    if v_user_id is null then');
    else
      definition := replace(definition, target.marker, guard || E'\n' || target.marker);
    end if;
    execute definition;
  end loop;
end;
$migration$;

notify pgrst, 'reload schema';
commit;
