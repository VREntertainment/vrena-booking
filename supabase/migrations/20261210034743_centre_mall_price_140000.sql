begin;
-- Change only new Centre Mall reservation prices; retain current guards and history.
do $migration$
declare
  definition text := pg_get_functiondef('public.reserve_centre_mall_ticket(date,time,integer,text,text,text,boolean,uuid)'::regprocedure);
  total_marker constant text := 'v_total integer := 170000*p_players;';
  unit_marker constant text := 'p_players,170000,v_total,';
begin
  if length(definition)-length(replace(definition,total_marker,'')) <> length(total_marker)
    or length(definition)-length(replace(definition,unit_marker,'')) <> length(unit_marker) then
    raise exception 'Centre Mall pricing definition changed; review before updating.';
  end if;
  execute replace(replace(definition,total_marker,'v_total integer := 140000*p_players;'),unit_marker,'p_players,140000,v_total,');
end;
$migration$;
notify pgrst, 'reload schema';
commit;
