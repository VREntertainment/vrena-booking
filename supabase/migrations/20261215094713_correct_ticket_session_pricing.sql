begin;

-- Correct new quotations without rewriting stored reservations or orders.
do $migration$
declare
  signature regprocedure;
  definition text;
  previous text;
  old_expression text;
  changed integer := 0;
begin
  signature := 'public.ticket_tariff_unit_price(text,text,date,time without time zone)'::regprocedure;
  select pg_get_functiondef(signature) into definition;
  previous := definition;
  definition := replace(definition,
    $old$when p_venue_key = 'cafe-des-stagiaires' then 190000$old$,
    $new$when p_venue_key = 'cafe-des-stagiaires' and p_booking_date < date '2026-12-15' then 190000
    when p_venue_key = 'cafe-des-stagiaires' then 240000$new$);
  if definition = previous then raise exception 'Expected Thao Dien tariff missing'; end if;
  execute definition;

  -- Update the actual implementations, leaving delegating compatibility overloads intact.
  for signature in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in
      ('create_ticket_booking','create_guest_ticket_booking','create_cafe_ticket_booking_request')
      and p.prosrc like '%v_duration_blocks%'
  loop
    select pg_get_functiondef(signature) into definition;
    previous := definition;
    definition := replace(definition,
      $old$(case when p_date < date '2026-08-31' then p_player_count else v_charged_player_spots end)$old$,
      'p_player_count');
    definition := replace(definition,
      $old$(v_duration_blocks * public.ticket_billed_players_per_block('cafe-des-stagiaires', p_date, p_player_count, p_arena_count)) between$old$,
      'p_player_count between');
    definition := replace(definition, 'built-in billed-slot discount', 'built-in per-session group discount');
    if definition = previous then raise exception 'Expected group eligibility missing in %', signature; end if;
    execute definition;
    changed := changed + 1;
  end loop;
  if changed <> 3 then raise exception 'Expected three booking implementations, found %', changed; end if;

  -- Quoting and claiming must use the same per-session headcount. Keep all
  -- existing offer conditions, best-offer selection, locks and usage limits.
  foreach signature in array array[
    'public.ticket_automatic_discount_quote(date,integer,integer,text,integer,time without time zone,text)'::regprocedure,
    'public.claim_ticket_automatic_discount(uuid,date,integer,integer,text,integer,time without time zone,text,uuid)'::regprocedure
  ] loop
    select pg_get_functiondef(signature) into definition;
    old_expression := substring(definition from 'case when p_booking_date >= date ''2026-08-31'' and p_unit_price > 0.*?then v_subtotal / p_unit_price else p_player_count end');
    if old_expression is null then raise exception 'Expected group quote eligibility missing in %', signature; end if;
    definition := replace(definition, old_expression, 'p_player_count');
    execute definition;
  end loop;
end;
$migration$;

notify pgrst, 'reload schema';
commit;
