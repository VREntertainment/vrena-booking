create table private.vrena_receipts (
  venue_key text not null check (venue_key in ('ha-do-centrosa','cafe-des-stagiaires')),
  sale_date date not null, invoice text not null check (length(invoice)>0), sold_at time not null,
  gross bigint not null check(gross>=0), vr integer not null check(vr>=0),
  racing integer not null check(racing>=0), merchandise bigint not null check(merchandise between 0 and gross),
  order_refs text[] not null, match_basis text not null, review boolean not null,
  primary key(venue_key,invoice)
);
create table private.vrena_closes (
  venue_key text not null check (venue_key in ('ha-do-centrosa','cafe-des-stagiaires')),
  sale_date date not null, invoice_count integer not null check(invoice_count>=0),
  gross bigint not null check(gross>=0), tenders jsonb not null check(jsonb_typeof(tenders)='object'),
  discounts bigint not null check(discounts>=0), vat_factor numeric not null check(vat_factor between 1 and 2),
  recorded_at timestamptz not null default now(), primary key(venue_key,sale_date)
);
revoke all on private.vrena_receipts, private.vrena_closes from public, anon, authenticated;

-- Require a full, balanced close before replacing a venue-day. Keep the original booking ledger intact.
create view private.vrena_balanced_days as
select c.sale_date,c.venue_key,c.gross gross_sales,
  (c.gross-coalesce((c.tenders->>'loyalty_points')::bigint,0))/c.vat_factor net_sales,
  c.tenders,c.discounts,coalesce(sum(r.vr+r.racing),0) tickets,coalesce(sum(r.racing),0) racing,
  coalesce(sum(r.merchandise),0) merchandise,
  coalesce(array_agg(r.order_refs[1]) filter(where r.merchandise=r.gross and r.gross>0 and cardinality(r.order_refs)=1),'{}') merchandise_orders,
  coalesce(array_agg(r.invoice order by r.invoice) filter(where r.review),'{}') pending
from private.vrena_closes c left join private.vrena_receipts r using(venue_key,sale_date)
where c.gross=(select coalesce(sum(value::bigint),0) from jsonb_each_text(c.tenders))
and not exists(select from jsonb_each_text(c.tenders) where value::bigint<0 or key not in
 ('cash','bank_transfer','card_manual','momo_manual','vnpay','loyalty_points'))
group by c.sale_date,c.venue_key
having count(r.invoice)=c.invoice_count and coalesce(sum(r.gross),0)=c.gross;
revoke all on private.vrena_balanced_days from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.staff_business_net_sales(p_start_date date, p_end_date date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with access as (
    select public.is_staff_console_user(20) as staff
  ),
  eligible_orders as (
    select o.id, o.booking_date as sale_date, o.total, o.payment_status, o.payment_method,
           coalesce(s.venue_key, case
             when o.arena_id = 'cafe:arena-1' then 'cafe-des-stagiaires'
             when o.arena_id in ('arena-1', 'arena-2', 'sim-racing-1', 'sim-racing-2') then 'ha-do-centrosa'
             else 'other' end) as venue_key
    from staff_location_scope.staff_orders o
    left join public.sessions s on s.id = o.session_id
    where (select staff from access)
      and s.deleted_at is null
      and o.order_status not in ('draft', 'cancelled', 'refunded')
      and o.payment_status <> 'refunded'
      -- Back-entered payments belong to the booking period.
      and o.booking_date between p_start_date and p_end_date
  ),
  posted as (
    select o.sale_date, o.venue_key, p.amount, p.payment_method
    from eligible_orders o
    join public.staff_order_payments p on p.order_id = o.id
    -- A voucher transfers an existing payment without recording a new receipt.
    where p.payment_method not in ('voucher', 'voucher_conversion')
    union all
    select o.sale_date, o.venue_key, o.total, o.payment_method
    from eligible_orders o
    where o.payment_status = 'paid'
      and not exists (select 1 from public.staff_order_payments p where p.order_id = o.id)
  ),
  daily as (
    select p.sale_date, p.venue_key, sum(p.amount)::bigint as gross_sales,
           coalesce(sum(p.amount) filter (where p.payment_method <> 'loyalty_points'), 0)::bigint as collected_sales
    from posted p
    group by p.sale_date, p.venue_key
  ),
  historical_pos as (
    select p.sale_date, p.venue_key, p.gross_sales,
           p.net_sales::numeric / 1.08 as net_sales
    from private.staff_pos_daily_sales p
    where (select staff from access)
      and p.sale_date between greatest(p_start_date, date '2026-04-01')
                          and least(p_end_date, date '2026-09-30')
      and private.staff_location_allowed(p.venue_key)
  ),
  sales as (
    -- KiotViet supplies the full daily balance for the historical import window.
    -- Existing orders remain available for the other report metrics.
    select sale_date, venue_key, gross_sales, net_sales from historical_pos
    union all
    select d.sale_date, d.venue_key, d.gross_sales,
           -- Keep precision through aggregation. The report formats the final VND values.
           d.collected_sales::numeric / 1.08 as net_sales
    from daily d
    where not exists (
      select 1 from historical_pos p
      where p.sale_date = d.sale_date and p.venue_key = d.venue_key
    )
  ),
  closed as (
    select * from private.vrena_balanced_days c
    where (select staff from access) and c.sale_date between p_start_date and p_end_date
      and private.staff_location_allowed(c.venue_key)
  ),
  reconciled as (
    select sale_date,venue_key,to_jsonb(c) payload from closed c
    union all
    select sale_date,venue_key,to_jsonb(s) from sales s
    where not exists(select from closed c where c.sale_date=s.sale_date and c.venue_key=s.venue_key)
  )
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(s.payload order by s.sale_date, s.venue_key) from reconciled s), '[]'::jsonb),
    -- Kept for staff report pages loaded before the VAT calculation was deployed.
    'posThrough', case when (select staff from access) then p_end_date end
  );
$function$;

