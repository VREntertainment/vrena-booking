begin;

-- Retire these browser/legacy attendance surfaces without changing historical
-- records. Preserve trusted service archive access for retention and accounting.
revoke all privileges on table
  public.staff_attendance_approvals,
  public.staff_attendance_logs,
  public.staff_attendance_settings,
  public.staff_check_in_locations,
  public.staff_leave_requests,
  public.staff_schedule_shifts,
  public.staff_zalo_settings
from public, anon, authenticated;

-- These operations were specific to attendance approval and Zalo clocking.
-- Keep their definitions for history/rollback, but retire direct execution.
revoke execute on function
  public.staff_approve_attendance_period(date,date),
  public.staff_zalo_attendance_clock(uuid,text,timestamp with time zone),
  public.staff_zalo_attendance_clock(uuid,text,double precision,double precision,text,timestamp with time zone)
from public, anon, authenticated, service_role;

-- A retained HR setup option rename must still update the employee and option
-- records, but must no longer change the labels in historical shift records.
create or replace function public.staff_update_hr_setup_option(p_option_id uuid, p_name text)
returns public.staff_hr_setup_options
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_option public.staff_hr_setup_options%rowtype;
  v_result public.staff_hr_setup_options%rowtype;
  v_name text := trim(coalesce(p_name, ''));
  v_old_token text;
  v_new_token text;
begin
  if not private.is_staff_attendance_editor() then
    raise exception 'HR settings access required.';
  end if;
  if length(v_name) = 0 then
    raise exception 'Option name is required.';
  end if;

  select * into v_option
  from public.staff_hr_setup_options
  where id = p_option_id and deleted_at is null
  for update;

  if v_option.id is null then
    raise exception 'HR option not found.';
  end if;

  v_old_token := lower(regexp_replace(trim(v_option.name), '[[:space:]-]+', '_', 'g'));
  v_new_token := lower(regexp_replace(v_name, '[[:space:]-]+', '_', 'g'));

  if v_option.option_type = 'contract_status'
    and v_new_token not in ('active', 'probation', 'suspended', 'ended', 'draft')
  then
    raise exception 'Contract status must be Active, Probation, Suspended, Ended, or Draft.';
  end if;
  if v_option.option_type = 'employment_type'
    and v_new_token not in ('full_time', 'part_time', 'probation_full_time', 'probation_part_time', 'contractor', 'intern')
  then
    raise exception 'Employment type is not supported by payroll.';
  end if;

  case v_option.option_type
    when 'department' then
      update public.staff_employee_profiles set department = v_name
      where department = v_option.name and deleted_at is null;
    when 'job_title' then
      update public.staff_employee_profiles set job_title = v_name
      where job_title = v_option.name and deleted_at is null;
    when 'location' then
      update public.staff_employee_profiles
      set main_work_location = case when main_work_location = v_option.name then v_name else main_work_location end,
          payroll_location = case when payroll_location = v_option.name then v_name else payroll_location end
      where (main_work_location = v_option.name or payroll_location = v_option.name)
        and deleted_at is null;
    when 'contract_status' then
      update public.staff_employee_profiles set contract_status = v_new_token
      where contract_status = v_old_token and deleted_at is null;
    when 'contract_type' then
      update public.staff_employee_profiles set contract_type = v_name
      where contract_type = v_option.name and deleted_at is null;
    when 'employment_type' then
      update public.staff_employee_profiles set employment_type = v_new_token
      where employment_type = v_old_token and deleted_at is null;
    else
      null;
  end case;

  update public.staff_hr_setup_options
  set name = v_name, active = true, updated_at = now()
  where id = p_option_id
  returning * into v_result;

  return v_result;
end;
$$;

notify pgrst, 'reload schema';
commit;
