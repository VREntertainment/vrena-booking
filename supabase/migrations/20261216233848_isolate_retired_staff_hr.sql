begin;

-- Retain history outside the API, including outside the webapp's server role.
-- Do not copy rows, replace employee profiles or touch kiosk credentials.
set local lock_timeout = '5s';
create schema staff_hr_archive;
revoke all on schema staff_hr_archive from public, anon, authenticated, service_role;

do $$
declare
  source regclass;
  item record;
begin
  foreach source in array array[
    'public.staff_attendance_approvals'::regclass,
    'public.staff_attendance_logs'::regclass,
    'public.staff_attendance_settings'::regclass,
    'public.staff_check_in_locations'::regclass,
    'public.staff_leave_requests'::regclass,
    'public.staff_schedule_shifts'::regclass,
    'public.staff_zalo_settings'::regclass,
    'public.staff_zalo_attendance_events'::regclass,
    'public.staff_zalo_identities'::regclass
  ] loop
    execute format('alter table %s set schema staff_hr_archive', source);
    execute format('revoke all on table %s from public, anon, authenticated, service_role', source);
    execute format('alter table %s enable row level security', source);

    -- No operational policies or business triggers should survive retirement.
    for item in select polname from pg_policy where polrelid = source loop
      execute format('drop policy %I on %s', item.polname, source);
    end loop;
    for item in select tgname from pg_trigger where tgrelid = source and not tgisinternal loop
      execute format('drop trigger %I on %s', item.tgname, source);
    end loop;

    -- A future profile update/deletion must neither rewrite archived records
    -- nor be blocked by them. Keep relationships internal to the archive.
    for item in
      select conname from pg_constraint
      where conrelid = source and contype = 'f'
        and confrelid in ('public.profiles'::regclass, 'public.staff_employee_profiles'::regclass)
    loop
      execute format('alter table %s drop constraint %I', source, item.conname);
    end loop;
  end loop;
end $$;

-- The daily payroll job was retired earlier. Its draft builder still queries
-- work logs and leave. Keep historical payroll data and employee settings.
drop function public.staff_sync_payroll_draft(date, boolean);
drop function public.staff_approve_attendance_period(date, date);
drop function public.staff_zalo_attendance_clock(uuid, text, double precision, double precision, text, timestamptz);
drop function public.staff_zalo_attendance_clock(uuid, text, timestamptz);
drop function public.staff_attendance_apply_rules();
drop function public.can_read_staff_attendance_row(uuid);
drop function public.can_read_staff_attendance_settings();
drop function private.can_read_staff_attendance_row(uuid);
drop function private.can_read_staff_attendance_settings();

-- is_staff_attendance_editor and staff_attendance_touch_updated_at are
-- shared by live employee settings and profile updates.
notify pgrst, 'reload schema';
commit;
