begin;

-- Match the Staff Console order-creation boundary. Rank 20 is read-only.
do $$
declare
  definition text := pg_get_functiondef('public.reserve_centre_mall_ticket(date,time,integer,text,text,text,boolean,uuid)'::regprocedure);
  patched text;
begin
  patched := replace(definition, 'coalesce(public.current_staff_role_rank(),0)<20', 'coalesce(public.current_staff_role_rank(),0)<50');
  if patched=definition then raise exception 'Centre Mall staff rank base changed'; end if;
  execute patched;
end $$;

commit;
