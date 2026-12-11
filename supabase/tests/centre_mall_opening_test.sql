begin;
select plan(5);
select is((select min(start_time) from public.centre_mall_availability('2027-01-01',false)),time '09:00','January 1 opens at 09:00');
select is((select count(*)::integer from public.centre_mall_availability('2027-01-01',false)),52,'January 1 has all 52 fifteen-minute sessions');
select is((select min(start_time) from public.centre_mall_availability('2027-01-02',false)),time '09:00','January 2 still opens at 09:00');
select is((select min(start_time) from public.centre_mall_availability('2027-01-03',false)),time '09:00','January 3 still opens at 09:00');
select is((select max(start_time) from public.centre_mall_availability('2027-01-01',false)),time '21:45','Final January 1 session remains 21:45');
select * from finish();
rollback;
