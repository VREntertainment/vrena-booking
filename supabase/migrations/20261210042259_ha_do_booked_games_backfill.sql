-- Retain provenance without attributing imported records to a staff confirmation.
alter table public.staff_session_games_played alter column confirmed_by drop not null;
alter table public.staff_session_games_played add column recording_source text not null default 'staff_confirmation'
 check (recording_source in ('staff_confirmation','booked_game_backfill'));
alter table public.staff_session_games_played add constraint games_played_confirmation_actor
 check (confirmed_by is not null or recording_source='booked_game_backfill');
-- Existing staff confirmations, including empty selections, must never be replaced.
create function private.backfill_ha_do_booked_games(p_cutoff date)
returns integer language plpgsql set search_path='' as $$
declare inserted integer;
begin
 insert into public.staff_session_games_played(session_id,game_ids,confirmed_by,recording_source)
 select s.id, picked.ids, null, 'booked_game_backfill'
 from public.sessions s
 cross join lateral (
   select array_agg(distinct g.id order by g.id) ids
   from unnest(array[s.confirmed_game_id] || coalesce(s.game_options,'{}'::text[])) chosen(id)
   join public.staff_playable_games g on g.id=chosen.id and g.kind='game'
 ) picked
 where s.venue_key='ha-do-centrosa' and s.booking_type='ticket'
 and s.deleted_at is null and s.status in ('open','completed')
 and s.date <= p_cutoff and s.game_selection_explicit is true
 and s.confirmed_game_id is distinct from 'sim-racing' and cardinality(picked.ids)>0
 and not exists(select 1 from public.staff_orders o where o.session_id=s.id and o.order_status in ('cancelled','no_show','refunded'))
 and not exists(select 1 from public.staff_session_games_played existing where existing.session_id=s.id)
 on conflict(session_id) do nothing;
 get diagnostics inserted = row_count;
 return inserted;
end $$;
revoke all on function private.backfill_ha_do_booked_games(date) from public,anon,authenticated;
select private.backfill_ha_do_booked_games('2026-12-09');
-- A subsequent explicit staff confirmation supersedes the import provenance.
do $migration$
declare definition text := pg_get_functiondef('private.staff_confirm_games_played(uuid,text[],timestamptz)'::regprocedure);
 marker constant text := 'confirmed_by=excluded.confirmed_by,updated_at=excluded.updated_at';
begin
 if position(marker in definition)=0 then raise exception 'Review games-played confirmation function before updating.'; end if;
 execute replace(definition,marker,marker||',recording_source=''staff_confirmation''');
end $migration$;
notify pgrst, 'reload schema';
