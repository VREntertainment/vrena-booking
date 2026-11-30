alter table public.staff_orders
  drop constraint staff_orders_payment_method_check,
  add constraint staff_orders_payment_method_check
    check (payment_method in ('cash', 'bank_transfer', 'split', 'momo_manual', 'card_manual', 'vnpay', 'loyalty_points', 'voucher', 'free_ticket', 'unpaid'));

alter table public.staff_order_payments
  drop constraint staff_order_payments_payment_method_check,
  add constraint staff_order_payments_payment_method_check
    check (payment_method in ('cash', 'bank_transfer', 'card_manual', 'momo_manual', 'vnpay', 'loyalty_points', 'voucher', 'voucher_conversion'));

-- Update the existing payment entry points while retaining their role, venue,
-- balance, idempotency and order-level locking checks.
do $migration$
declare
  entry record;
  patched text;
  tender_list constant text := $list$'cash', 'bank_transfer', 'card_manual', 'momo_manual', 'vnpay'$list$;
  order_list constant text := $list$'cash', 'bank_transfer', 'momo_manual', 'card_manual', 'vnpay', 'voucher'$list$;
  patched_count integer := 0;
begin
  for entry in
    select p.oid, n.nspname, p.proname, pg_get_functiondef(p.oid) as definition
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('create_staff_order', 'create_staff_order_with_payments', 'staff_record_order_payment'))
      or (n.nspname = 'private' and p.proname ~ '^create_staff_reserved_order(_with_payments)?(_v[23])?$')
  loop
    patched := replace(entry.definition, tender_list, tender_list || ', ''loyalty_points''');
    patched := replace(patched, order_list, replace(order_list, '''voucher''', '''loyalty_points'', ''voucher'''));
    if patched = entry.definition then
      raise exception 'Payment validation did not match in %.%', entry.nspname, entry.proname;
    end if;
    execute patched;
    patched_count := patched_count + 1;
  end loop;
  if patched_count <> 9 then
    raise exception 'Expected nine staff payment validators, found %', patched_count;
  end if;

  -- Points settle the balance but do not add newly collected money to revenue.
  select pg_get_functiondef('public.staff_business_net_sales(date,date)'::regprocedure) into patched;
  if position($match$where p.payment_method not in ('voucher', 'voucher_conversion')$match$ in patched) = 0 then
    raise exception 'Collected-revenue filter did not match';
  end if;
  patched := replace(patched, $match$where p.payment_method not in ('voucher', 'voucher_conversion')$match$,
    $match$where p.payment_method not in ('voucher', 'voucher_conversion', 'loyalty_points')$match$);
  patched := replace(patched, 'o.total, o.payment_status,', 'o.total, o.payment_status, o.payment_method,');
  execute replace(patched, $match$where o.payment_status = 'paid'$match$,
    $match$where o.payment_status = 'paid' and o.payment_method <> 'loyalty_points'$match$);

  -- Points are already redeemed and must not be issued again as voucher credit.
  select pg_get_functiondef('private.convert_payment_to_voucher(uuid,uuid,uuid,integer,text,integer,text[])'::regprocedure) into patched;
  if position($match$  if not found or p.amount<=0 then raise exception 'Select a positive recorded receipt.'; end if;$match$ in patched) = 0 then
    raise exception 'Voucher receipt validation did not match';
  end if;
  execute replace(patched,
    $match$  if not found or p.amount<=0 then raise exception 'Select a positive recorded receipt.'; end if;$match$,
    $match$  if not found or p.amount<=0 or p.payment_method='loyalty_points' then raise exception 'Select a positive recorded receipt eligible for voucher conversion.'; end if;$match$);

  select pg_get_functiondef('public.staff_resolve_booking_payment(uuid,timestamptz,text,text,text)'::regprocedure) into patched;
  if position('v_remaining := v_paid;' in patched) = 0 or position('and p.amount > 0' in patched) = 0 then
    raise exception 'Cancellation voucher calculation did not match';
  end if;
  patched := replace(patched, 'v_remaining := v_paid;', $patch$v_remaining := v_paid - coalesce((
        select sum(p.amount) from public.staff_order_payments p
        where p.order_id = v_order.id and p.payment_method = 'loyalty_points'
      ), 0);
      if v_remaining <= 0 then raise exception 'This order has no collected payment eligible for voucher conversion.'; end if;$patch$);
  execute replace(patched, 'and p.amount > 0', 'and p.amount > 0 and p.payment_method <> ''loyalty_points''');
end
$migration$;
