create or replace function public.staff_correct_order_payments(
  p_order_id uuid, p_expected_updated_at timestamptz, p_payments jsonb, p_reason text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_order public.staff_orders%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_before jsonb;
  v_paid bigint;
  v_status text;
  v_method text;
begin
  if v_actor is null or coalesce(public.current_staff_role_rank(), 0) < 50 then
    raise exception 'Staff access required.';
  end if;
  if length(v_reason) not between 3 and 1000 or jsonb_typeof(p_payments) is distinct from 'array' then
    raise exception 'Enter payment splits and a reason for the correction.';
  end if;
  if jsonb_array_length(p_payments) not between 1 and 10 then
    raise exception 'Enter between one and ten payment splits.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_payments) as e(id uuid, method text, amount integer)
    where e.id is null or e.amount is null or e.amount <= 0 or e.method is null
      or e.method not in ('cash','bank_transfer','card_manual','momo_manual','vnpay','loyalty_points')
  ) or (select count(distinct e->>'id') from jsonb_array_elements(p_payments) e) <> jsonb_array_length(p_payments) then
    raise exception 'Every payment needs a valid method, positive whole VND amount and unique reference.';
  end if;

  select * into v_order from staff_location_scope.staff_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if p_expected_updated_at is null or v_order.updated_at is distinct from p_expected_updated_at then
    raise exception 'This order has changed. Refresh it before saving.';
  end if;
  if v_order.order_status in ('draft','cancelled','refunded','no_show') or v_order.payment_status = 'refunded'
    or v_order.invoice_status = 'issued'
    or exists(select 1 from public.payment_vouchers where source_order_id = p_order_id)
    or exists(select 1 from private.deleted_payment_vouchers where source_order_id = p_order_id)
    or exists(select 1 from public.payment_voucher_redemptions where order_id = p_order_id)
    or exists(select 1 from public.staff_order_payments where order_id = p_order_id and payment_method in ('voucher','voucher_conversion')) then
    raise exception 'This order cannot be corrected in the payment editor.';
  end if;
  select jsonb_agg(to_jsonb(p) order by p.id) into v_before from public.staff_order_payments p where p.order_id = p_order_id;
  if v_before is null then raise exception 'There are no recorded payments to edit.'; end if;
  select sum(e.amount), case when count(distinct e.method) = 1 then min(e.method) else 'split' end
    into v_paid, v_method from jsonb_to_recordset(p_payments) as e(id uuid, method text, amount integer);
  if v_paid > v_order.total then raise exception 'Payments exceed the order total.'; end if;

  delete from public.staff_order_payments p where p.order_id = p_order_id
    and not exists(select 1 from jsonb_to_recordset(p_payments) as e(id uuid) where e.id = p.id);
  update public.staff_order_payments p set payment_method = e.method, amount = e.amount
    from jsonb_to_recordset(p_payments) as e(id uuid, method text, amount integer)
    where p.order_id = p_order_id and p.id = e.id and (p.payment_method,p.amount) is distinct from (e.method,e.amount);
  insert into public.staff_order_payments(id,order_id,payment_method,amount,created_by)
    -- created_by references profiles. PIN operators are tracked via the audit session.
    select e.id,p_order_id,e.method,e.amount,v_actor
    from jsonb_to_recordset(p_payments) as e(id uuid, method text, amount integer)
    where not exists(select 1 from public.staff_order_payments p where p.order_id = p_order_id and p.id = e.id);

  v_status := case when v_paid = v_order.total then 'paid' else 'partially_paid' end;
  update public.staff_orders set payment_method = v_method, payment_status = v_status,
    order_status = case when order_status in ('paid','partially_paid') then v_status else order_status end
    where id = p_order_id;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,old_value,new_value)
    values(public.current_staff_actor_profile_id(),'order_payments_corrected','staff_orders',p_order_id,
      jsonb_build_object('payments',v_before),
      jsonb_build_object('reason',v_reason,'payments',p_payments,'total_paid',v_paid));
end;
$$;

revoke all on function public.staff_correct_order_payments(uuid,timestamptz,jsonb,text) from public, anon;
grant execute on function public.staff_correct_order_payments(uuid,timestamptz,jsonb,text) to authenticated;
