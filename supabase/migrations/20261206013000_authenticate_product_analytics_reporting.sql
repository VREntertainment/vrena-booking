-- Keep anonymous product telemetry available for privacy-covered collection,
-- but prevent unauthenticated caller claims from entering authoritative staff metrics.
alter table public.app_analytics_events
  add column reporting_authenticity text not null default 'unverified_anonymous'
    constraint app_analytics_events_reporting_authenticity_check
    check (reporting_authenticity in ('authenticated_profile', 'unverified_anonymous'));

update public.app_analytics_events
set reporting_authenticity = 'authenticated_profile'
where profile_id is not null;

comment on column public.app_analytics_events.reporting_authenticity is
  'Whether server-validated profile authentication makes this event eligible for authoritative staff reporting.';

create index app_analytics_events_authenticated_created_idx
  on public.app_analytics_events (created_at desc)
  where reporting_authenticity = 'authenticated_profile';

do $migration$
declare
  v_definition text;
  v_updated text;
begin
  select pg_get_functiondef(
    'public.staff_product_analytics_report(date,date,date,date)'::regprocedure
  ) into v_definition;

  v_updated := replace(
    v_definition,
    'and not private.staff_report_profile_is_excluded(event.profile_id)',
    E'and not private.staff_report_profile_is_excluded(event.profile_id)\n      and event.reporting_authenticity = ''authenticated_profile'''
  );
  if v_updated = v_definition then
    raise exception 'Could not require authenticated events in staff_product_analytics_report';
  end if;

  v_definition := v_updated;
  v_updated := replace(
    v_updated,
    '(select min(created_at) from public.app_analytics_events)',
    '(select min(created_at) from public.app_analytics_events where reporting_authenticity = ''authenticated_profile'')'
  );
  if v_updated = v_definition then
    raise exception 'Could not scope product analytics collection start to authenticated events';
  end if;

  v_definition := v_updated;
  v_updated := replace(
    v_updated,
    '''consentModel'', ''privacy-policy-covered public analytics''',
    '''consentModel'', ''authenticated analytics; anonymous telemetry is unverified'''
  );
  if v_updated = v_definition then
    raise exception 'Could not label the product analytics trust model';
  end if;

  v_definition := v_updated;
  v_updated := replace(
    v_updated,
    '''aggregate staff reporting only''',
    '''unverified anonymous telemetry excluded from report metrics'',
        ''aggregate staff reporting only'''
  );
  if v_updated = v_definition then
    raise exception 'Could not document unverified telemetry exclusion';
  end if;

  execute v_updated;
end;
$migration$;

revoke all on function public.staff_product_analytics_report(date, date, date, date) from public;
revoke all on function public.staff_product_analytics_report(date, date, date, date) from anon;
grant execute on function public.staff_product_analytics_report(date, date, date, date) to authenticated, service_role;

notify pgrst, 'reload schema';
