CREATE OR REPLACE FUNCTION public.reserve_centre_mall_ticket(p_date date, p_start_time time without time zone, p_players integer, p_name text, p_phone text, p_email text, p_walk_in boolean DEFAULT false, p_request_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_total integer := 140000*p_players;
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
  if not p_walk_in and (coalesce(v_phone,'') !~ '^\+[0-9]{8,15}$'
    or (v_email is not null and (length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or v_email like '%.invalid'))) then
    raise exception using errcode='22023',message='Enter a valid phone number and check the optional email.';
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
    perform private.require_online_booking_minimum_age();
  perform private.require_non_anonymous_booking_account();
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
    'private','open','ticket','event',v_source,'individual',p_players,140000,v_total,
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
    if v_user_id is null and v_email is not null then
      insert into private.guest_reservation_contacts(session_id,email,phone) values(v_id,v_email,v_phone);
    end if;
  end if;

  v_response := jsonb_build_object('session_id',v_id,'order_id',v_order_id,'ticket_reference',v_reference,
    'ticket_status','confirmed','ticket_total_price',v_total);
  if p_request_id is not null then
    insert into private.centre_mall_requests(id,fingerprint,response) values (p_request_id,v_fingerprint,v_response);
  end if;
  return v_response;
end $function$;
