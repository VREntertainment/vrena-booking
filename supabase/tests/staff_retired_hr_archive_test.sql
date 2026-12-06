begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(7);

create temporary table retirement_archive(name text primary key);
insert into retirement_archive values
  ('staff_attendance_approvals'),
  ('staff_attendance_logs'),
  ('staff_attendance_settings'),
  ('staff_check_in_locations'),
  ('staff_leave_requests'),
  ('staff_schedule_shifts'),
  ('staff_zalo_settings'),
  ('staff_zalo_attendance_events'),
  ('staff_zalo_identities');

create temporary table retirement_operations(name text primary key);
insert into retirement_operations values
  ('staff_approve_attendance_period(date,date)'),
  ('staff_zalo_attendance_clock(uuid,text,timestamp with time zone)'),
  ('staff_zalo_attendance_clock(uuid,text,double precision,double precision,text,timestamp with time zone)');

select is(
  (select count(*)::integer from retirement_archive where to_regclass('public.' || name) is not null),
  9, 'all historical attendance, shift, leave and Zalo attendance relations still exist'
);
select ok(not exists (
  select 1
  from retirement_archive
  cross join (values ('anon'), ('authenticated')) r(role_name)
  where has_table_privilege(r.role_name, 'public.' || name, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     or has_any_column_privilege(r.role_name, 'public.' || name, 'SELECT, INSERT, UPDATE, REFERENCES')
), 'browser roles no longer have direct privileges to retired HR data');
select ok(not exists (
  select 1 from retirement_archive
  where not has_table_privilege('service_role', 'public.' || name, 'SELECT')
), 'trusted service archive reads remain available for historical use');
select ok(not exists (
  select 1
  from retirement_operations
  cross join (values ('anon'), ('authenticated'), ('service_role')) r(role_name)
  where has_function_privilege(r.role_name, 'public.' || name, 'EXECUTE')
), 'only the owner can execute retired approval or Zalo clock operations');
select ok(
  has_function_privilege('authenticated', 'public.staff_set_employee_locations(uuid,text[])', 'EXECUTE')
  and has_function_privilege('service_role', 'public.staff_set_employee_locations(uuid,text[])', 'EXECUTE')
  and has_table_privilege('service_role', 'public.staff_employee_profiles', 'SELECT'),
  'retained Employee Access can still read profiles and manage assigned venues'
);
select ok(
  has_function_privilege('authenticated', 'public.staff_update_hr_setup_option(uuid,text)', 'EXECUTE')
  and position('update public.staff_employee_profiles' in pg_get_functiondef('public.staff_update_hr_setup_option(uuid,text)'::regprocedure)) > 0,
  'retained HR setup options can still rename employee fields'
);
select ok(
  position('public.staff_schedule_shifts' in pg_get_functiondef('public.staff_update_hr_setup_option(uuid,text)'::regprocedure)) = 0
  and position('public.staff_attendance_settings' in pg_get_functiondef('public.staff_update_hr_setup_option(uuid,text)'::regprocedure)) = 0,
  'retained HR option updates do not mutate the archived shift or attendance settings data'
);

select * from finish();
rollback;
