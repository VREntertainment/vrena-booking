begin;
set local lock_timeout = '5s';

-- Client history, profiles, staff records, payment data and loyalty ledgers stay in place.
-- Keep historical interactions in a non-API schema. Drop clubs and their codes below.
create schema retired_social_history;
revoke all on schema retired_social_history from public, anon, authenticated, service_role;

drop policy "users create own community sessions" on public.sessions;
drop policy "users join allowed sessions as themselves" on public.session_participants;
create policy "staff create operational sessions" on public.sessions for insert to authenticated
with check (
  owner_id = (select auth.uid()) and (select public.current_staff_role_rank()) >= 20
  and status = 'open' and deleted_at is null and booking_type = 'community'
  and club_id is null and invite_code is null and challenge_target_id is null
  and challenge_status is null and challenge_accepted_at is null and challenge_declined_at is null
  and ticket_type is null and ticket_player_count is null and ticket_total_price is null
  and ticket_unit_price is null and ticket_status is null and ticket_reference is null
  and ticket_customer_id is null
);
create policy "staff record own operational participation" on public.session_participants
for insert to authenticated with check (
  (select public.current_staff_role_rank()) >= 20 and profile_id = (select auth.uid())
  and deleted_at is null and exists (
    select from public.sessions s where s.id = session_id and s.owner_id = (select auth.uid())
      and s.deleted_at is null and s.status = 'open' and s.booking_type = 'community'
  )
);

-- No community votes, public rosters or cross-player lookups. Existing venue
-- restrictions continue to apply to staff and the booking calendar.
create policy "only staff edit sessions" on public.sessions as restrictive for update
to authenticated using ((select public.current_staff_role_rank()) >= 20)
with check ((select public.current_staff_role_rank()) >= 20 and club_id is null);
create policy "private play history" on public.session_participants as restrictive for select
to authenticated using (profile_id = (select auth.uid()) or (select public.current_staff_role_rank()) >= 20);
create policy "only staff edit participants" on public.session_participants as restrictive for update
to authenticated using ((select public.current_staff_role_rank()) >= 20);
create policy "private award history" on public.profile_achievement_awards as restrictive for select
to authenticated using (profile_id = (select auth.uid()) or (select public.current_staff_role_rank()) >= 20);

create or replace function private.can_view_session_row(p_session_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select from public.sessions s where s.id = p_session_id and s.deleted_at is null
    and (s.owner_id = (select auth.uid()) or s.ticket_customer_id = (select auth.uid())
      or exists (select from public.session_participants sp where sp.session_id = s.id
        and sp.profile_id = (select auth.uid()) and sp.deleted_at is null)
      or (public.current_staff_role_rank() >= 20 and
        (not private.staff_location_scoped() or private.staff_location_session_allowed(s.id))))
  );
$$;

-- Preserve the staff editor's per-client calculation, without retaining any
-- listing, PIN, search or cross-client ranking endpoint. Reuse the deployed
-- score formulas in order so game overrides and historical results agree.
do $$
declare
  old_names text[] := array['get_leaderboard_players_page_session_only','get_leaderboard_players_page',
                            'get_leaderboard_players_page_v2','get_leaderboard_players_page_v3'];
  new_names text[] := array['client_session_totals','client_result_totals','client_game_totals','client_play_totals'];
  definition text;
  i int;
begin
  for i in 1..4 loop
    select pg_get_functiondef(p.oid) into strict definition
    from pg_proc p where pronamespace='public'::regnamespace and proname=old_names[i];
    definition := replace(definition, 'public.' || old_names[i] || '(', 'private.' || new_names[i] || '(');
    definition := replace(definition, ', p_club_id uuid DEFAULT NULL::uuid, p_club_pin text DEFAULT NULL::text', '');
    if i = 1 then
      definition := regexp_replace(definition, $re$as rank_by,\s+nullif\(regexp_replace\(upper\(coalesce\(p_club_pin,.*?as club_pin$re$, 'as rank_by');
      definition := regexp_replace(definition, 'selected_club as \(.*?metric_rows as \(',
        'filtered_rows as (select * from base_rows where profile_id = p_profile_id), metric_rows as (');
    else
      definition := replace(definition, 'public.' || old_names[i-1] || '(', 'private.' || new_names[i-1] || '(');
      definition := regexp_replace(definition, 'null,\s+p_club_id,\s+p_club_pin', 'p_profile_id');
    end if;
    if definition ~* '(club|public\.get_leaderboard|pin_code)' then
      raise exception 'Unexpected client stats source %', i;
    end if;
    execute definition;
    execute format('revoke all on function private.%I from public, anon, authenticated, service_role',new_names[i]);
  end loop;
end $$;

create function public.staff_get_client_play_stats(p_profile_id uuid, p_game_id text default null, p_calculated boolean default false)
returns setof jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(public.current_staff_role_rank(),0) < 50
    or not exists (select from staff_location_scope.profiles where id = p_profile_id and deleted_at is null)
  then raise exception 'Staff client access required.' using errcode='42501';
  end if;
  if p_calculated then
    return query select to_jsonb(stats) - array['leaderboard_rank','leaderboard_distinct_rank',
    'leaderboard_higher_metric_value','leaderboard_metric_value','leaderboard_total_count']
    from private.client_game_totals(p_profile_id => p_profile_id, p_game_id => p_game_id) stats
    where stats.profile_id = p_profile_id;
  else
    return query select to_jsonb(stats) - array['leaderboard_rank','leaderboard_distinct_rank',
    'leaderboard_higher_metric_value','leaderboard_metric_value','leaderboard_total_count']
    from private.client_play_totals(p_profile_id => p_profile_id, p_game_id => p_game_id) stats
    where stats.profile_id = p_profile_id;
  end if;
end;
$$;
revoke all on function public.staff_get_client_play_stats(uuid,text,boolean) from public, anon;
grant execute on function public.staff_get_client_play_stats(uuid,text,boolean) to authenticated;

-- The calendar keeps occupancy and assigned-venue checks, without a directory,
-- invitations, codes or rosters for unrelated players.
CREATE OR REPLACE FUNCTION private.calendar_slots(p_start_date date DEFAULT NULL::date, p_end_date date DEFAULT NULL::date, p_limit integer DEFAULT 120, p_offset integer DEFAULT 0, p_include_blocked_times boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_actor_rank integer := coalesce(public.current_staff_role_rank(), 0);
  v_limit integer := least(greatest(coalesce(p_limit, 120), 1), 500);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_scoped boolean := v_actor_rank between 20 and 99;
  v_allowed_venues text[];
  v_sessions jsonb := '[]'::jsonb;
  v_score_adjustments jsonb := '{}'::jsonb;
  v_blocked_times jsonb := '[]'::jsonb;
  v_has_more_after boolean := false;
begin
  -- Resolve the authenticated PIN actor's assigned venues once per request.
  if v_scoped then
    select coalesce(array_agg(l.venue_key), '{}'::text[]) into v_allowed_venues
    from public.staff_access_locations() l;
  end if;
  with selected_sessions as materialized (
    select s.*
    from public.sessions s
    where s.deleted_at is null
      and (not v_scoped or s.venue_key = any(v_allowed_venues))
      and s.status <> 'cancelled'
      and (p_start_date is null or s.date >= p_start_date)
      and (p_end_date is null or s.date <= p_end_date)
    order by s.date asc, s.start_time asc, s.id asc
    limit v_limit
    offset v_offset
  ),
  participant_rows as (
    select
      sp.session_id,
      jsonb_agg(
        jsonb_build_object(
          'id', sp.id,
          'profile_id', case when v_actor_rank >= 50 or sp.profile_id = v_actor or s.owner_id = v_actor then sp.profile_id else null end,
          'display_name', sp.display_name,
          'avatar_url', sp.avatar_url,
          'avatar_emoji', sp.avatar_emoji,
          'avatar_initials', sp.avatar_initials,
          'avatar_color', sp.avatar_color,
          'avatar_text_color', sp.avatar_text_color,
          'profile_motto', sp.profile_motto,
          'checked_in', case when v_actor_rank >= 50 or sp.profile_id = v_actor or s.owner_id = v_actor then sp.checked_in else null end
        )
        order by sp.id
      ) as session_participants
    from public.session_participants sp
    join selected_sessions s on s.id = sp.session_id
    where sp.deleted_at is null
      and (v_actor_rank >= 50 or sp.profile_id = v_actor)
    group by sp.session_id
  ),
  participant_profile_ids as (
    select distinct sp.profile_id
    from public.session_participants sp
    join selected_sessions s on s.id = sp.session_id
    where sp.deleted_at is null
      and (v_actor_rank >= 50 or sp.profile_id = v_actor)
  )
  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'venue_key', s.venue_key,
        'owner_id', case when v_actor_rank >= 50 or s.owner_id = v_actor then s.owner_id else null end,
        'session_type', s.session_type,
        'name', case when v_actor_rank >= 20 or s.owner_id = v_actor then s.name else 'Reserved' end,
        'date', s.date,
        'start_time', s.start_time,
        'duration_minutes', s.duration_minutes,
        'max_players', s.max_players,
        'arena_count', s.arena_count,
        'game_options', s.game_options,
        'confirmed_game_id', s.confirmed_game_id,
        'visibility', s.visibility,
        'status', s.status,
        'rounds_per_match', s.rounds_per_match,
        'seeded', s.seeded,
        'seed_label', s.seed_label,
        'booking_type', case when s.booking_type = 'ticket' or v_actor_rank >= 50 or s.owner_id = v_actor then s.booking_type else null end,
        'ticket_type', case when s.booking_type = 'ticket' or v_actor_rank >= 50 or s.owner_id = v_actor then s.ticket_type else null end,
        'ticket_player_count', s.ticket_player_count,
        'session_participants', coalesce(pr.session_participants, '[]'::jsonb)
      )
      order by s.date asc, s.start_time asc, s.id asc
    ), '[]'::jsonb),
    coalesce((
      select jsonb_object_agg(p.id::text, coalesce(p.score_adjustment, 0))
      from public.profiles p
      join participant_profile_ids ids on ids.profile_id = p.id
      where p.deleted_at is null
    ), '{}'::jsonb)
  into v_sessions, v_score_adjustments
  from selected_sessions s
  left join participant_rows pr on pr.session_id = s.id;

  if p_end_date is not null then
    select exists (
      select 1
      from public.sessions s
      where s.deleted_at is null
      and (not v_scoped or s.venue_key = any(v_allowed_venues))
        and s.status <> 'cancelled'
        and s.date > p_end_date
    )
    into v_has_more_after;
  end if;

  if p_include_blocked_times and v_actor_rank >= 50
    and (not v_scoped or 'ha-do-centrosa' = any(v_allowed_venues)) then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'date', bt.date,
        'start_time', bt.start_time,
        'end_time', bt.end_time,
        'arenas_used', bt.arenas_used
      )
      order by bt.date asc, bt.start_time asc
    ), '[]'::jsonb)
    into v_blocked_times
    from public.blocked_times bt
    where (p_start_date is null or bt.date >= p_start_date)
      and (p_end_date is null or bt.date <= p_end_date);
  end if;

  return jsonb_build_object(
    'sessions', coalesce(v_sessions, '[]'::jsonb),
    'scoreAdjustments', coalesce(v_score_adjustments, '{}'::jsonb),
    'blockedTimes', coalesce(v_blocked_times, '[]'::jsonb),
    'hasMoreAfter', coalesce(v_has_more_after, false),
    'limit', v_limit,
    'offset', v_offset
  );
end;
$function$
;

revoke all on function private.calendar_slots from public, anon, authenticated, service_role;
do $$
declare
  src text := pg_get_functiondef('public.booking_calendar_list_page(date,date,integer,integer,boolean)'::regprocedure);
begin
  execute replace(src,'public.sessions_list_page(', 'private.calendar_slots(');
end $$;

-- Remove only the retired branches from shared profile, restore and reporting
-- functions. Abort on drift instead of leaving an invalid live function.
do $$
declare
  routine record;
  src text;
begin
  for routine in select p.oid, proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and proname in (
      'get_soft_deleted_records','get_soft_deleted_records_v2','soft_delete_record',
      'restore_soft_deleted_record','sync_profile_public_snapshot','staff_player_behavior_report'
    )
  loop
    src := pg_get_functiondef(routine.oid);
    case routine.proname
      when 'get_soft_deleted_records', 'get_soft_deleted_records_v2' then
        src := regexp_replace(src, $re$union all\s+select\s+'session_messages'::text,.*?where club_members.deleted_at is not null$re$, '');
      when 'soft_delete_record', 'restore_soft_deleted_record' then
        src := replace(src, $s$'session_messages', 'club_members', $s$, '');
        src := regexp_replace(src, $re$elsif v_table = 'session_messages' then.*?actor_membership.role in .*?\);$re$, '');
        src := replace(src,'v_club_id uuid;', '');
      when 'sync_profile_public_snapshot' then
        src := regexp_replace(src, $re$if to_regclass\('public.session_waitlist'\).*?where profile_id = p_profile_id;$re$, '');
        src := regexp_replace(src, $re$if to_regclass\('public.user_follows'\).*?where author_id = \$8.*?end if;$re$, '');
      when 'staff_player_behavior_report' then
        src := regexp_replace(src, 'social_summary as \(.*?summaries as \(', 'summaries as (');
        src := regexp_replace(src, $re$'messages', social.messages,.*?social.club_joins,\s+'latestSourceAt'$re$, $s$'latestSourceAt'$s$);
        src := replace(src, 'join social_summary social on social.range_key = activity.range_key','');
        src := replace(src, $s$, 'session_messages', 'club_members'$s$, '');
        src := replace(src, $s$, 'session messages', 'club joins'$s$, '');
    end case;
    if src ~* '(club_members|session_messages|user_follows|session_waitlist|session_invites|social_summary|social\.|public\.clubs)' then
      raise exception 'Unexpected shared function %',routine.proname;
    end if;
    execute src;
  end loop;
end $$;

drop trigger sessions_enqueue_club_push on public.sessions;
drop trigger session_participants_promote_waitlist_after_delete on public.session_participants;
drop trigger session_participants_promote_waitlist_after_soft_delete on public.session_participants;

drop policy if exists "club banner deletes by club managers" on storage.objects;
drop policy if exists "club banner reads by club managers" on storage.objects;
drop policy if exists "club banner updates by club managers" on storage.objects;
drop policy if exists "club banner uploads by club managers" on storage.objects;
update storage.buckets set public = false where id = 'club-banners';

-- Preserve client history without retaining any club, membership access,
-- club code or connection to a live account. No cascading drops.
drop view if exists staff_location_scope.session_invites;
drop view if exists staff_location_scope.session_messages;
drop view if exists staff_location_scope.session_waitlist;

do $$
declare
  rel regclass;
  item record;
begin
  foreach rel in array array[
    'public.club_members'::regclass, 'public.club_messages'::regclass,
    'public.session_messages'::regclass, 'public.session_invites'::regclass,
    'public.session_waitlist'::regclass, 'public.user_follows'::regclass,
    'public.message_translations'::regclass, 'public.profile_achievement_unlock_views'::regclass
  ] loop
    if exists(select from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = (select relname from pg_class where oid = rel)) then
      execute format('alter publication supabase_realtime drop table %s', rel);
    end if;
    execute format('alter table %s set schema retired_social_history', rel);
    execute format('revoke all on table %s from public, anon, authenticated, service_role', rel);
    execute format('alter table %s enable row level security', rel);
    for item in select polname from pg_policy where polrelid = rel loop
      execute format('drop policy %I on %s', item.polname, rel);
    end loop;
    for item in select tgname from pg_trigger where tgrelid = rel and not tgisinternal loop
      execute format('drop trigger %I on %s', item.tgname, rel);
    end loop;
    for item in select conname from pg_constraint where conrelid = rel and contype = 'f' loop
      execute format('alter table %s drop constraint %I', rel, item.conname);
    end loop;
  end loop;
end $$;

-- Historical references are inert. Keep the nullable field used by the
-- existing ticket/order writers, and forbid any new club association.
alter table public.sessions drop constraint sessions_club_id_fkey;
-- Validation also stops the release if a booking has linked to a club since preflight.
alter table public.sessions add constraint sessions_no_clubs check (club_id is null);
drop table public.clubs;

do $$
declare
  item record;
begin
  for item in select p.oid::regprocedure as signature from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and p.proname in (
        'get_leaderboard_players','get_leaderboard_players_page','get_leaderboard_players_page_session_only',
        'get_leaderboard_players_page_v2','get_leaderboard_players_page_v3',
        'clubs_list_page','club_member_role','can_view_club_private_content','transfer_club_ownership',
        'can_manage_club_banner_path','can_manage_club_settings','can_read_club_member_row',
        'can_manage_club_member','can_use_club_messages','can_insert_club_member_row',
        'refresh_club_member_count','refresh_club_member_count_trigger',
        'enqueue_club_admin_message_push','enqueue_club_session_push','enqueue_session_invite_push',
        'enqueue_waitlist_promotion_push','promote_waitlist_after_participant_departure',
        'promote_session_waitlist','promote_session_waitlist_internal','public_profile_search',
        'sync_challenge_invite_status','protect_session_invitation_identity','rate_limit_session_invites',
        'create_friend_challenge','can_join_session_row','join_private_session_with_code',
        'join_private_session_waitlist_with_code','session_detail','sessions_list_page',
        'profile_achievement_unlock_views_touch_updated_at'
      )
    order by (p.pronamespace = 'private'::regnamespace),p.proname
  loop
    execute format('drop function %s', item.signature);
  end loop;
end $$;

-- Verify the migration's own writes in this transaction, without exporting any
-- records. Concurrent bookings and staff activity in other sessions do not count.
do $$
begin
  if exists (
    select from pg_catalog.pg_stat_xact_user_tables
    where schemaname in ('public','private','retired_social_history')
      and (n_tup_ins > 0 or n_tup_upd > 0 or n_tup_del > 0)
  ) then
    raise exception 'Unexpected change to retained booking or history data';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
