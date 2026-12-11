begin;

-- Event holds occupy a real arena and use the same overlap constraint
-- and public availability feed as all other arena reservations.
alter table private.arena_reservations
  add column event_hold_key text unique,
  drop constraint arena_reservations_one_owner,
  add constraint arena_reservations_one_owner
    check (num_nonnulls(session_id, blocked_time_id, tournament_match_id, event_hold_key) = 1);

-- Arena reservation ranges use local Ho Chi Minh City wall-clock time.
insert into private.arena_reservations (event_hold_key, venue_key, arena_number, during)
values (
  'laser-limbo-family-tournament-2026-12-27',
  'cafe-des-stagiaires',
  1,
  tsrange(timestamp '2026-12-27 16:00', timestamp '2026-12-27 21:00', '[)')
);

commit;
