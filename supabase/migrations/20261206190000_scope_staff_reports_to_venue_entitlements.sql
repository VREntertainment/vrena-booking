begin;

-- Unattributed website analytics and club joins are not venue-level data.
-- Only the existing group-wide entitlement permits access to an unknown venue.
do $report_scope$
declare
  v_product regprocedure := 'public.staff_product_analytics_report(date,date,date,date)'::regprocedure;
  v_players regprocedure := 'public.staff_player_behavior_report(date,date,date,date,integer)'::regprocedure;
  v_definition text;
  v_updated text;
begin
  v_definition := pg_get_functiondef(v_product);
  v_updated := replace(
    v_definition,
    E'  if not public.is_staff_console_user(20) then\n    raise exception ''Staff Console access required'';\n  end if;',
    E'  if not public.is_staff_console_user(20) then\n    raise exception ''Staff Console access required'';\n  end if;\n  if not private.staff_location_allowed(null) then\n    raise exception using errcode = ''42501'', message = ''All-venue report access required.'';\n  end if;'
  );
  if v_updated = v_definition then
    raise exception 'Could not apply all-venue permission to %', v_product;
  end if;
  execute v_updated;

  v_definition := pg_get_functiondef(v_players);
  v_updated := replace(
    v_definition,
    E'        from public.club_members member\n        join staff_location_scope.profiles profile on profile.id = member.profile_id\n        where member.deleted_at is null',
    E'        from public.club_members member\n        join staff_location_scope.profiles profile on profile.id = member.profile_id\n        where private.staff_location_allowed(null)\n          and member.deleted_at is null'
  );
  if v_updated = v_definition then
    raise exception 'Could not scope unattributed club activity in %', v_players;
  end if;
  execute v_updated;
end;
$report_scope$;

commit;
