begin;

-- Keep every existing role/anonymous policy, but intersect it with a row boundary.
-- The HR administrator boundary is the existing owner/admin predicate, not a
-- new exemption for an unassigned manager, Office Staff account or kiosk PIN.
create function private.hr_employee_location_allowed(p_profile_id uuid, p_location text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_employee_locations target
    join public.staff_employee_profiles employee on employee.profile_id = target.profile_id
    where target.profile_id = p_profile_id
      and employee.active and employee.deleted_at is null
      and (case lower(btrim(coalesce(p_location, '')))
        when '' then true
        when 'vrena' then true
        when 'hado' then target.venue_key = 'ha-do-centrosa'
        when 'cs' then target.venue_key = 'cafe-des-stagiaires'
        else target.venue_key = p_location
      end)
      and private.staff_location_allowed(target.venue_key)
  );
$$;

create function private.hr_attendance_location_allowed(p_profile_id uuid, p_shift_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case when p_shift_id is null then
    private.hr_employee_location_allowed(p_profile_id, null)
  else exists (
    select 1 from public.staff_schedule_shifts shift
    where shift.id = p_shift_id
      and shift.staff_profile_id = p_profile_id
      and private.hr_employee_location_allowed(p_profile_id, shift.location)
  ) end;
$$;

revoke all on function private.hr_employee_location_allowed(uuid, text),
  private.hr_attendance_location_allowed(uuid, uuid) from public, anon;
grant execute on function private.hr_employee_location_allowed(uuid, text),
  private.hr_attendance_location_allowed(uuid, uuid) to authenticated;

do $$
declare
  table_name text;
  venue_check text;
begin
  for table_name, venue_check in values
    ('staff_schedule_shifts', 'private.hr_employee_location_allowed(staff_profile_id, location)'),
    ('staff_attendance_logs', 'private.hr_attendance_location_allowed(staff_profile_id, shift_id)'),
    ('staff_leave_requests', 'private.hr_employee_location_allowed(staff_profile_id, null)')
  loop
    execute format(
      'create policy hr_location_read on public.%I as restrictive for select to authenticated
        using ((select private.is_hr_administrator()) or staff_profile_id = (select public.current_staff_actor_profile_id()) or %s)',
      table_name, venue_check
    );
    execute format(
      'create policy hr_location_update on public.%I as restrictive for update to authenticated
        using ((select private.is_hr_administrator()) or %s)
        with check ((select private.is_hr_administrator()) or %s)',
      table_name, venue_check, venue_check
    );
    execute format(
      'create policy hr_location_insert on public.%I as restrictive for insert to authenticated
        with check ((select private.is_hr_administrator()) or %s)',
      table_name, venue_check
    );
    execute format(
      'create policy hr_location_delete on public.%I as restrictive for delete to authenticated
        using ((select private.is_hr_administrator()) or %s)',
      table_name, venue_check
    );
  end loop;
end
$$;

-- Approval summaries have one row per period, without a venue or employee key.
create policy hr_global_approval_read on public.staff_attendance_approvals
  as restrictive for select to authenticated using ((select private.is_hr_administrator()));

-- The global approval RPC has an existing owner/admin check. Match it on
-- direct attendance writes without blocking the attendance trigger's reset to pending.
create function private.hr_guard_attendance_approval_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' or private.is_hr_administrator() then
    return new;
  end if;
  if new.approval_status = 'pending' and new.approved_by is null and new.approved_at is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if row(new.approval_status, new.approved_by, new.approved_at)
         is not distinct from row(old.approval_status, old.approved_by, old.approved_at)
       and new.staff_profile_id is not distinct from old.staff_profile_id
       and new.work_date is not distinct from old.work_date then
      return new;
    end if;
  end if;
  raise exception 'Only an owner or administrator can approve attendance.' using errcode = '42501';
end;
$$;

revoke all on function private.hr_guard_attendance_approval_fields() from public, anon, authenticated;
create trigger staff_attendance_logs_guard_approval_fields
  before insert or update on public.staff_attendance_logs
  for each row execute function private.hr_guard_attendance_approval_fields();

-- Settings are operational constants used by an invoker attendance trigger.
-- Retain the existing read permission for calculations, but do not allow a
-- venue-scoped editor to change settings for all stores.
create policy hr_global_settings_update on public.staff_attendance_settings
  as restrictive for update to authenticated
  using ((select private.is_hr_administrator())) with check ((select private.is_hr_administrator()));
create policy hr_global_settings_insert on public.staff_attendance_settings
  as restrictive for insert to authenticated with check ((select private.is_hr_administrator()));
create policy hr_global_settings_delete on public.staff_attendance_settings
  as restrictive for delete to authenticated using ((select private.is_hr_administrator()));

commit;
