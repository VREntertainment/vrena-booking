begin;

-- Centre Mall is an event venue with shared player capacity, unlike the
-- permanent venues where every reservation occupies a whole arena.
create table private.centre_mall_slots (
  starts_at timestamp primary key,
  revision bigint not null default 0
);
alter table private.centre_mall_slots enable row level security;
revoke all on private.centre_mall_slots from public, anon, authenticated;

insert into private.centre_mall_slots (starts_at)
select slot
from (values (timestamp '2027-01-01 09:30'), (timestamp '2027-01-02 09:00'), (timestamp '2027-01-03 09:00')) as days(opens)
cross join lateral generate_series(opens, date_trunc('day',opens)+interval '21 hours 45 minutes', interval '15 minutes') as slots(slot);

create table private.centre_mall_requests (
  id uuid primary key,
  fingerprint text not null,
  response jsonb not null
);
alter table private.centre_mall_requests enable row level security;
revoke all on private.centre_mall_requests from public, anon, authenticated;

create index sessions_centre_mall_date_time on public.sessions(date,start_time)
where venue_key='centre-mall-vo-van-kiet' and deleted_at is null;

create function private.centre_mall_seats_booked(p_date date, p_time time, p_exclude uuid default null) returns integer
language sql stable security definer set search_path='' as $$
  select coalesce(sum(s.ticket_player_count),0)::integer from public.sessions s
  where s.venue_key='centre-mall-vo-van-kiet' and s.date=p_date and s.start_time=p_time
    and s.deleted_at is null and s.status<>'cancelled' and s.ticket_status<>'cancelled'
    and s.id is distinct from p_exclude
$$;
revoke all on function private.centre_mall_seats_booked(date,time,uuid) from public,anon,authenticated;

create function private.guard_centre_mall_capacity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.venue_key is distinct from old.venue_key
    and ('centre-mall-vo-van-kiet' in (new.venue_key,old.venue_key)) then
    raise exception 'Centre Mall reservations cannot move between venues.';
  end if;
  if new.venue_key<>'centre-mall-vo-van-kiet' then return new; end if;
  if new.booking_type<>'ticket' or new.booking_category<>'event'
     or new.duration_minutes<>15 or new.ticket_player_count is null
     or new.ticket_player_count not between 1 and 8 or new.max_players<>new.ticket_player_count
     or new.arena_count<>1 or new.ticket_status is null then
    raise exception 'Invalid Centre Mall reservation.';
  end if;
  if new.deleted_at is not null or new.status='cancelled' or new.ticket_status='cancelled' then return new; end if;
  if tg_op='UPDATE' and
    row(new.date,new.start_time,new.ticket_player_count,new.deleted_at is null,new.status='cancelled',new.ticket_status='cancelled')
      is not distinct from
    row(old.date,old.start_time,old.ticket_player_count,old.deleted_at is null,old.status='cancelled',old.ticket_status='cancelled')
    then return new;
  end if;
  -- The write lock serializes bookings at READ COMMITTED. The row version
  -- also forces stale repeatable-read transactions to retry.
  update private.centre_mall_slots set revision=revision+1 where starts_at=new.date+new.start_time;
  if not found then raise exception using errcode='22023', message='Centre Mall slot is outside event hours.'; end if;
  if private.centre_mall_seats_booked(new.date,new.start_time,new.id)+new.ticket_player_count>8 then
    raise exception using errcode='23P01', message='Centre Mall slot no longer has enough seats.';
  end if;
  return new;
end $$;
revoke all on function private.guard_centre_mall_capacity() from public,anon,authenticated;
create trigger sessions_centre_mall_capacity before insert or update on public.sessions
for each row execute function private.guard_centre_mall_capacity();

-- Leave both permanent venues on the current exclusive-arena ledger.
do $$
declare definition text; patched text;
begin
  definition := pg_get_functiondef('private.sync_session_arenas()'::regprocedure);
  patched := replace(definition, E'begin\n  if new.status', E'begin\n  if new.venue_key = ''centre-mall-vo-van-kiet'' then return new; end if;\n  if new.status');
  if patched=definition then raise exception 'Centre Mall arena sync base changed'; end if;
  execute patched;

  definition := pg_get_functiondef('private.sync_order_arena()'::regprocedure);
  patched := replace(definition, 'if not found or s.arena_count', 'if not found or s.venue_key = ''centre-mall-vo-van-kiet'' or s.arena_count');
  if patched=definition then raise exception 'Centre Mall order arena sync base changed'; end if;
  execute patched;
end $$;

insert into public.staff_locations(venue_key,name,active)
values ('centre-mall-vo-van-kiet','Centre Mall Võ Văn Kiệt',true)
on conflict (venue_key) do nothing;

create function public.centre_mall_availability(p_date date, p_staff boolean default false)
returns table(start_time time, remaining integer)
language sql stable security definer set search_path='' as $$
  select sl.starts_at::time,
    case when sl.starts_at <= now() at time zone 'Asia/Ho_Chi_Minh'
      and not (p_staff is true and private.staff_location_allowed('centre-mall-vo-van-kiet')) then 0
      else greatest(0,8-private.centre_mall_seats_booked(p_date,sl.starts_at::time)) end
  from private.centre_mall_slots sl
  where sl.starts_at >= p_date and sl.starts_at < p_date+1
  order by sl.starts_at
$$;
revoke all on function public.centre_mall_availability(date,boolean) from public;
grant execute on function public.centre_mall_availability(date,boolean) to anon,authenticated;

create function public.reserve_centre_mall_ticket(
  p_date date, p_start_time time, p_players integer, p_name text, p_phone text, p_email text,
  p_walk_in boolean default false, p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_customer public.profiles;
  v_customer_id uuid;
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_order_id uuid;
  v_name text := nullif(btrim(p_name),'');
  v_phone text := public.normalize_guest_ticket_phone(p_phone);
  v_email text := nullif(lower(btrim(p_email)),'');
  v_reference text := 'CM-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  v_source text := case when p_walk_in then 'walk_in' else 'website' end;
  v_total integer := 170000*p_players;
  v_fingerprint text;
  v_existing private.centre_mall_requests;
  v_response jsonb;
begin
  if p_players is null or p_players not between 1 and 8 or p_walk_in is null then
    raise exception using errcode='22023',message='Invalid player count.';
  end if;
  if p_walk_in then
    if coalesce(public.current_staff_role_rank(),0)<20 or not private.staff_location_allowed('centre-mall-vo-van-kiet') then
      raise exception using errcode='42501', message='Centre Mall staff access required.';
    end if;
  elsif p_date+p_start_time <= now() at time zone 'Asia/Ho_Chi_Minh' then
    raise exception using errcode='22023',message='Selected time is already past.';
  end if;

  if v_name is null or length(v_name)>80 then raise exception using errcode='22023', message='Enter a valid full name.'; end if;
  if not p_walk_in and (coalesce(v_phone,'') !~ '^\+[0-9]{8,15}$' or v_email is null
    or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or v_email like '%.invalid') then
    raise exception using errcode='22023',message='Enter a valid phone number and email.';
  end if;
  if not exists(select 1 from private.centre_mall_slots sl where sl.starts_at=p_date+p_start_time) then
    raise exception using errcode='22023',message='Centre Mall slot is outside event hours.';
  end if;

  if p_request_id is not null then
    v_fingerprint := md5(jsonb_build_array(v_user_id,p_date,p_start_time,p_players,v_name,v_phone,v_email,p_walk_in)::text);
    perform pg_advisory_xact_lock(hashtextextended('centre-mall-request:'||p_request_id::text,0));
    select * into v_existing from private.centre_mall_requests r where r.id=p_request_id;
    if found then
      if v_existing.fingerprint<>v_fingerprint then
        raise exception using errcode='22023', message='Reservation details changed. Retry with a new request.';
      end if;
      return v_existing.response;
    end if;
  end if;

  if not p_walk_in then
    if v_user_id is null then
      perform public.consume_guest_ticket_booking_rate_limit(v_phone,p_date,p_start_time,'individual');
      select * into v_customer from public.ensure_guest_ticket_profile(v_phone,v_name);
    else
      select * into v_customer from public.profiles where id=v_user_id and deleted_at is null;
      if not found then raise exception using errcode='22023',message='Booking account profile unavailable.'; end if;
      if nullif(btrim(v_customer.phone),'') is null or nullif(btrim(v_customer.email),'') is null then
        update public.profiles
        set phone=coalesce(nullif(btrim(phone),''),v_phone), email=coalesce(nullif(btrim(email),''),v_email)
        where id=v_user_id
        returning * into v_customer;
      end if;
    end if;
    v_customer_id := v_customer.id;
  end if;

  insert into public.sessions (name,date,start_time,duration_minutes,max_players,game_options,owner_id,
    visibility,status,booking_type,booking_category,booking_source,ticket_type,ticket_player_count,
    ticket_unit_price,ticket_total_price,ticket_status,ticket_reference,ticket_customer_id,venue_key)
  values ('Centre Mall Võ Văn Kiệt',p_date,p_start_time,15,p_players,array[]::text[],coalesce(v_customer_id,v_user_id),
    'private','open','ticket','event',v_source,'individual',p_players,170000,v_total,
    'confirmed',v_reference,v_customer_id,'centre-mall-vo-van-kiet')
  returning id into v_id;

  insert into public.staff_orders (customer_id,customer_name,customer_phone,customer_email,session_id,
    booking_date,booking_time,players_count,arena_id,subtotal,total,payment_method,payment_status,order_status,booking_source,internal_note)
  values (v_customer_id,v_name,v_phone,v_email,v_id,p_date,p_start_time,p_players,'centre-mall:arena-1',v_total,v_total,
    'unpaid','unpaid','confirmed',v_source,'Centre Mall pop-up. Reference: '||v_reference)
  returning id into v_order_id;

  if not p_walk_in then
    insert into public.session_participants(session_id,profile_id,display_name,payment_amount)
      values (v_id,v_customer_id,v_name,v_total);
    if v_user_id is null then
      insert into private.guest_reservation_contacts(session_id,email,phone) values(v_id,v_email,v_phone);
    end if;
  end if;

  v_response := jsonb_build_object('session_id',v_id,'order_id',v_order_id,'ticket_reference',v_reference,
    'ticket_status','confirmed','ticket_total_price',v_total);
  if p_request_id is not null then
    insert into private.centre_mall_requests(id,fingerprint,response) values (p_request_id,v_fingerprint,v_response);
  end if;
  return v_response;
end $$;
revoke all on function public.reserve_centre_mall_ticket(date,time,integer,text,text,text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.reserve_centre_mall_ticket(date,time,integer,text,text,text,boolean,uuid) to anon,authenticated;

commit;
