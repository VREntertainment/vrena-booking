do $$
begin
  update private.arena_reservations
     set event_hold_key = 'laser-limbo-family-tournament-2027-01-24',
         during = tsrange(timestamp '2027-01-24 16:00', timestamp '2027-01-24 21:00', '[)')
   where event_hold_key = 'laser-limbo-family-tournament-2026-12-27'
     and venue_key = 'cafe-des-stagiaires' and arena_number = 1
     and during = tsrange(timestamp '2026-12-27 16:00', timestamp '2026-12-27 21:00', '[)');
  if not found and not exists (
    select 1 from private.arena_reservations
     where event_hold_key = 'laser-limbo-family-tournament-2027-01-24'
       and venue_key = 'cafe-des-stagiaires' and arena_number = 1
       and during = tsrange(timestamp '2027-01-24 16:00', timestamp '2027-01-24 21:00', '[)')
  ) then raise exception 'Unexpected family tournament hold'; end if;
end $$;
