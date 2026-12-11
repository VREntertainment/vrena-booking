begin;

-- Reserve the Thảo Điền arena through the shared public availability and overlap constraint.
insert into private.arena_reservations (event_hold_key, venue_key, arena_number, during)
values (
  'spatial-ops-2v2-tournament-2027-01-17',
  'cafe-des-stagiaires',
  1,
  tsrange(timestamp '2027-01-17 16:00', timestamp '2027-01-17 21:00', '[)')
);

commit;
