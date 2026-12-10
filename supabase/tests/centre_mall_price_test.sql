begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into auth.users(id,email) values ('a9100000-0000-4000-8000-000000000001','centre-price@example.invalid');
insert into public.profiles(id,full_name,role) values ('a9100000-0000-4000-8000-000000000001','Price test admin','admin') on conflict(id) do update set role='admin';
insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at) values ('a9100000-0000-4000-8000-000000000002','a9100000-0000-4000-8000-000000000001','totp','verified','LOCAL-TEST-ONLY',now(),now());
create temp table price_results(players integer, result jsonb);
grant all on price_results to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a9100000-0000-4000-8000-000000000001","aal":"aal2"}',true);
insert into price_results values
 (1,public.reserve_centre_mall_ticket('2027-01-01','09:30',1,'Price test one',null,null,true,'a9100000-0000-4000-8000-000000000011')),
 (8,public.reserve_centre_mall_ticket('2027-01-01','09:45',8,'Price test group',null,null,true,'a9100000-0000-4000-8000-000000000018'));
select is((select (result->>'ticket_total_price')::integer from price_results where players=1),140000,'One player costs 140,000 VND');
select is((select (result->>'ticket_total_price')::integer from price_results where players=8),1120000,'Eight players cost 1,120,000 VND');
select is((select count(*)::integer from price_results r join public.sessions s on s.id=(r.result->>'session_id')::uuid where s.ticket_unit_price=140000 and s.ticket_total_price=r.players*140000),2,'Sessions store the new unit price and total');
select is((select count(*)::integer from price_results r join public.staff_orders o on o.id=(r.result->>'order_id')::uuid where o.subtotal=r.players*140000 and o.total=r.players*140000 and o.payment_status='unpaid'),2,'Orders match the displayed total without recording a payment');
select is(public.reserve_centre_mall_ticket('2027-01-01','09:30',1,'Price test one',null,null,true,'a9100000-0000-4000-8000-000000000011'),(select result from price_results where players=1),'Retry returns the original reservation');
select * from finish();
rollback;
