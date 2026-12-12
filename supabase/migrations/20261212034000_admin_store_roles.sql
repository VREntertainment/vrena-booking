-- Existing Staff-only exceptions and their role constraint stay intact.
alter table public.staff_employee_profiles
  add column kiosk_manager_access_granted boolean not null default false,
  add constraint kiosk_manager_grant_role_check check (
    not kiosk_manager_access_granted or
    (not kiosk_staff_access_granted and kiosk_access_role is not distinct from 'manager')
  );

create or replace function private.guard_staff_kiosk_grant()
returns trigger language plpgsql security invoker set search_path = pg_catalog as $$
begin
  if current_user not in ('postgres','service_role') and (
    (tg_op = 'INSERT' and (new.kiosk_staff_access_granted or new.kiosk_manager_access_granted))
    or (tg_op = 'UPDATE' and (new.kiosk_staff_access_granted is distinct from old.kiosk_staff_access_granted
      or new.kiosk_manager_access_granted is distinct from old.kiosk_manager_access_granted))
  ) then
    raise exception 'Only the service administrator may change explicit store access grants.';
  end if;
  return new;
end;
$$;
drop trigger guard_staff_kiosk_grant on public.staff_employee_profiles;
create trigger guard_staff_kiosk_grant before insert or update of kiosk_staff_access_granted, kiosk_manager_access_granted
on public.staff_employee_profiles for each row execute function private.guard_staff_kiosk_grant();

CREATE OR REPLACE FUNCTION private.enforce_staff_kiosk_department_eligibility()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_was_eligible boolean;
  v_is_eligible boolean;
begin
  v_was_eligible := case when tg_op = 'UPDATE' then
    private.staff_kiosk_department_is_eligible(old.department) or old.kiosk_staff_access_granted or old.kiosk_manager_access_granted
    else false end;
  v_is_eligible := private.staff_kiosk_department_is_eligible(new.department) or new.kiosk_staff_access_granted or new.kiosk_manager_access_granted;

  -- Revoking an explicit grant also invalidates any sessions it authorized.
  if tg_op = 'UPDATE' and (
    (old.kiosk_staff_access_granted and not new.kiosk_staff_access_granted)
    or (old.kiosk_manager_access_granted and not new.kiosk_manager_access_granted)
  ) then
    update private.staff_kiosk_operator_sessions
    set revoked_at = now(), revoked_reason = 'explicit_store_access_revoked'
    where operator_profile_id = new.profile_id and revoked_at is null;
  end if;
  if v_is_eligible then return new; end if;
  if tg_op = 'UPDATE' and v_was_eligible then
    update private.staff_kiosk_operator_sessions
    set revoked_at = now(), revoked_reason = 'employee_group_not_kiosk_eligible'
    where operator_profile_id = new.profile_id and revoked_at is null;
    new.kiosk_access_role := null;
    new.kiosk_pin_configured_at := null;
    return new;
  end if;
  if new.kiosk_access_role is not null or new.kiosk_pin_configured_at is not null then
    raise exception 'Store PIN access requires an eligible department or an explicit store grant.';
  end if;
  return new;
end;
$function$
;
drop trigger enforce_staff_kiosk_department_eligibility on public.staff_employee_profiles;
create trigger enforce_staff_kiosk_department_eligibility before insert or update of
  department, kiosk_staff_access_granted, kiosk_manager_access_granted, kiosk_access_role, kiosk_pin_configured_at
on public.staff_employee_profiles for each row execute function private.enforce_staff_kiosk_department_eligibility();

do $$
declare
  definition text := pg_get_functiondef('public.staff_kiosk_verify_pin(uuid,text,text,text)'::regprocedure);
  marker constant text := '(private.staff_kiosk_department_is_eligible(employee.department) or employee.kiosk_staff_access_granted)';
begin
  if strpos(definition, marker) = 0 or strpos(definition, 'employee.kiosk_access_role = credential.access_role') = 0 then
    raise exception 'Unexpected PIN verifier definition';
  end if;
  execute replace(definition, marker, '(' || marker ||
    ' or (employee.kiosk_manager_access_granted and credential.access_role = ''manager''))');
end $$;

create or replace function public.staff_save_store_access(
  actor_id uuid, employee_id uuid, employee_name text, contract_end date,
  access_level text, venues text[], new_pin text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee public.staff_employee_profiles;
  target_id uuid := coalesce(employee_id, gen_random_uuid());
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' or not exists (
    select 1 from auth.users u join public.profiles p on p.id = u.id
    where u.id = actor_id and p.deleted_at is null and u.deleted_at is null and not coalesce(u.is_anonymous, false)
      and lower(u.email) <> 'contact@vre-vietnam.com'
      and public.staff_role_rank(p.role, u.email) >= 100
  ) then
    raise exception 'Administrator access required.';
  end if;

  if nullif(btrim(employee_name), '') is null or length(employee_name) > 120
     or access_level is null or access_level not in ('manager', 'staff')
     or (new_pin is not null and new_pin !~ '^[0-9]{6}$') then
    raise exception 'Check the name, access level and PIN.';
  end if;
  if venues is null or exists (
    select 1 from unnest(venues) v where not exists (
      select 1 from public.staff_locations l where l.venue_key = v and l.active
    )
  ) then
    raise exception 'Choose valid stores.';
  end if;

  if employee_id is null then
    insert into public.staff_employee_profiles(profile_id, legal_name, department, contract_end_date, created_by)
    values (target_id, btrim(employee_name), 'VRena', contract_end, actor_id);
  else
    select * into employee from public.staff_employee_profiles p
    where p.profile_id = target_id and p.active and p.deleted_at is null
    for update;
    if not found then
      raise exception 'Active employee not found.';
    end if;
    if access_level = 'manager' and new_pin is null and employee.kiosk_pin_configured_at is null then
      raise exception 'Set a six-digit PIN to enable Manager access.';
    end if;
    update public.staff_employee_profiles
    set legal_name = btrim(employee_name), contract_end_date = contract_end
    where profile_id = target_id;
    if (new_pin is not null or employee.kiosk_pin_configured_at is not null)
       and (employee.kiosk_staff_access_granted or employee.kiosk_manager_access_granted
            or not private.staff_kiosk_department_is_eligible(employee.department)) then
      update public.staff_employee_profiles
      set kiosk_staff_access_granted = access_level = 'staff',
          kiosk_manager_access_granted = access_level = 'manager',
          kiosk_access_role = access_level
      where profile_id = target_id;
    end if;
  end if;

  if new_pin is not null then
    -- Serialize duplicate checks for the store-access form.
    perform pg_advisory_xact_lock(314509710);
    perform public.staff_kiosk_configure_pin(actor_id, actor_id, null, target_id, new_pin, access_level);
  elsif employee.kiosk_pin_configured_at is not null then
    if employee.kiosk_access_role is distinct from access_level then
      update private.staff_kiosk_pin_credentials
      set access_role = access_level where profile_id = target_id;
      if not found then raise exception 'Set a new PIN to change the access level.'; end if;
      update private.staff_kiosk_operator_sessions
      set revoked_at = now(), revoked_reason = 'access_level_changed'
      where operator_profile_id = target_id and revoked_at is null;
    end if;
  else
    if employee_id is null then
      raise exception 'A new employee needs a six-digit PIN.';
    end if;
  end if;

  if new_pin is not null or employee.kiosk_pin_configured_at is not null then
    update public.staff_employee_profiles set kiosk_access_role = access_level where profile_id = target_id;
  end if;
  delete from public.staff_employee_locations where profile_id = target_id and not (venue_key = any(venues));
  insert into public.staff_employee_locations(profile_id, venue_key)
    select target_id, v from unnest(venues) v on conflict do nothing;
  insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, new_value)
    values (actor_id, 'staff_store_access_saved', 'staff_employee_profiles', target_id,
      jsonb_build_object('contract_end_date', contract_end, 'access_level', access_level, 'venue_keys', venues));
  return target_id;
end;
$$;

notify pgrst, 'reload schema';