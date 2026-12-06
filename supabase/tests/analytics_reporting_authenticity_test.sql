begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(4);

select ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'app_analytics_events'
      and column_name = 'reporting_authenticity'
      and is_nullable = 'NO'
      and column_default = '''unverified_anonymous''::text'
  ),
  'analytics rows default to an explicit unverified classification'
);

select ok(
  exists (
    select 1
    from pg_constraint constraints
    where constraints.conrelid = 'public.app_analytics_events'::regclass
      and constraints.conname = 'app_analytics_events_reporting_authenticity_check'
      and pg_get_constraintdef(constraints.oid) like '%authenticated_profile%unverified_anonymous%'
  ),
  'analytics reporting authenticity accepts only reviewed classifications'
);

select ok(
  position(
    'event.reporting_authenticity = ''authenticated_profile'''
    in pg_get_functiondef('public.staff_product_analytics_report(date,date,date,date)'::regprocedure)
  ) > 0,
  'staff product analytics aggregate only authenticated events'
);

select ok(
  position(
    'unverified anonymous telemetry excluded from report metrics'
    in pg_get_functiondef('public.staff_product_analytics_report(date,date,date,date)'::regprocedure)
  ) > 0
  and position(
    'where reporting_authenticity = ''authenticated_profile'''
    in pg_get_functiondef('public.staff_product_analytics_report(date,date,date,date)'::regprocedure)
  ) > 0,
  'staff report labels unverified telemetry and derives collection freshness from authenticated events'
);

select * from finish();
rollback;
