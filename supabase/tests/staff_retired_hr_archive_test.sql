begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);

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

select is(
  (select count(*)::integer from retirement_archive
   where to_regclass('public.' || name) is null
     and to_regclass('staff_hr_archive.' || name) is not null),
  9, 'all retired records exist only outside the public API'
);
select ok(not exists (
  select 1 from retirement_archive
  cross join (values ('anon'), ('authenticated'), ('service_role')) r(role_name)
  where has_schema_privilege(r.role_name, 'staff_hr_archive', 'USAGE, CREATE')
     or has_table_privilege(r.role_name, 'staff_hr_archive.' || name, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     or has_any_column_privilege(r.role_name, 'staff_hr_archive.' || name, 'SELECT, INSERT, UPDATE, REFERENCES')
), 'neither browser nor application server roles can access the archive');
select ok(not exists (
  select 1 from pg_class c
  where c.relnamespace = 'staff_hr_archive'::regnamespace and c.relkind = 'r'
    and (not c.relrowsecurity or exists (select from pg_policy where polrelid = c.oid))
), 'the archive has row security and no permissive venue-wide policies');
select ok(not exists (
  select from pg_constraint
  where contype = 'f' and
    ((conrelid in (select oid from pg_class where relnamespace = 'staff_hr_archive'::regnamespace))
      <> (confrelid in (select oid from pg_class where relnamespace = 'staff_hr_archive'::regnamespace)))
), 'no live foreign keys can change the archive or block profile edits');
select ok(not exists (
  select from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where c.relnamespace = 'staff_hr_archive'::regnamespace and not t.tgisinternal
), 'clock rules and business triggers are gone');
select ok(not exists (
  select from pg_proc
  where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
    and (proname in ('staff_approve_attendance_period', 'staff_zalo_attendance_clock',
      'staff_attendance_apply_rules', 'staff_sync_payroll_draft',
      'can_read_staff_attendance_row', 'can_read_staff_attendance_settings')
      or prosrc ~ 'staff_(attendance_logs|schedule_shifts|leave_requests|zalo_attendance_events)')
), 'no approval, clock, shift, leave or payroll sync routines remain');
select ok(
  has_function_privilege('service_role', 'public.staff_kiosk_configure_pin(uuid,uuid,text,uuid,text,text)', 'EXECUTE')
  and to_regclass('private.staff_kiosk_pin_credentials') is not null,
  'the kiosk PIN store and server-side configuration remain available'
);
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
