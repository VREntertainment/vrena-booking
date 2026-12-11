begin;
-- Add the two January 1 sessions before the former 09:30 opening.
-- Existing slot revisions and reservations are preserved on repeat runs.
insert into private.centre_mall_slots (starts_at)
values (timestamp '2027-01-01 09:00'), (timestamp '2027-01-01 09:15')
on conflict (starts_at) do nothing;
commit;
