begin;

-- Existing PINs were recoverable, so invalidate every credential and session.
-- Store-role and venue assignments remain available for an administrator to reset.
create temporary table retired_staff_kiosk_pin_secrets on commit drop as
select distinct pin_secret_id
from private.staff_kiosk_pin_credentials
where pin_secret_id is not null;

create or replace function public.staff_kiosk_configure_pin(
  p_actor_user_id uuid,
  p_actor_profile_id uuid,
  p_operator_token_hash text,
  p_profile_id uuid,
  p_pin text,
  p_access_role text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, extensions
as $$
declare
  v_actor_email text;
  v_actor_role text;
  v_actor_rank integer;
  v_duplicate_profile uuid;
  v_target_name text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Service role required.';
  end if;
  if p_pin !~ '^\d{6}$' then
    raise exception 'PIN must contain exactly six digits.';
  end if;
  if p_access_role not in ('manager', 'staff') then
    raise exception 'Choose Manager or Staff access.';
  end if;

  select lower(users.email), profiles.role
  into v_actor_email, v_actor_role
  from auth.users as users
  left join public.profiles as profiles
    on profiles.id = users.id
   and profiles.deleted_at is null
  where users.id = p_actor_user_id;

  if v_actor_email is null then
    raise exception 'Staff session required.';
  end if;
  if v_actor_email = 'contact@vre-vietnam.com' then
    raise exception 'Sign in with an individual Owner or Admin account to manage employee PINs.';
  end if;
  if p_actor_profile_id is distinct from p_actor_user_id then
    raise exception 'The PIN administrator identity is invalid.';
  end if;

  v_actor_rank := public.staff_role_rank(v_actor_role, v_actor_email);
  if v_actor_rank < 100 then
    raise exception 'Administrator access required.';
  end if;

  select coalesce(employee.legal_name, employee.employee_code, 'Employee')
  into v_target_name
  from public.staff_employee_profiles as employee
  where employee.profile_id = p_profile_id
    and employee.active = true
    and employee.deleted_at is null;

  if v_target_name is null then
    raise exception 'Choose an active employee HR file.';
  end if;

  select credential.profile_id
  into v_duplicate_profile
  from private.staff_kiosk_pin_credentials as credential
  where credential.profile_id <> p_profile_id
    and extensions.crypt(p_pin, credential.pin_hash) = credential.pin_hash
  limit 1;

  if v_duplicate_profile is not null then
    raise exception 'This PIN is already assigned to another employee.';
  end if;

  insert into private.staff_kiosk_pin_credentials (
    profile_id, pin_hash, access_role, failed_attempts,
    locked_until, configured_by, updated_at
  ) values (
    p_profile_id,
    extensions.crypt(p_pin, extensions.gen_salt('bf', 10)),
    p_access_role,
    0,
    null,
    p_actor_user_id,
    now()
  )
  on conflict (profile_id) do update
  set pin_hash = excluded.pin_hash,
      access_role = excluded.access_role,
      failed_attempts = 0,
      locked_until = null,
      configured_by = excluded.configured_by,
      updated_at = now();

  update public.staff_employee_profiles
  set kiosk_access_role = p_access_role,
      kiosk_pin_configured_at = now(),
      updated_at = now()
  where profile_id = p_profile_id;

  update private.staff_kiosk_operator_sessions
  set revoked_at = now(), revoked_reason = 'pin_changed'
  where operator_profile_id = p_profile_id and revoked_at is null;

  insert into public.audit_logs (
    actor_user_id, auth_user_id, operator_role, action, entity_type, entity_id, new_value
  ) values (
    p_actor_user_id, p_actor_user_id,
    case when v_actor_rank >= 120 then 'owner' else 'admin' end,
    'kiosk_pin_configured', 'staff_employee_profiles', p_profile_id,
    jsonb_build_object('access_role', p_access_role, 'pin_length', 6)
  );

  return jsonb_build_object(
    'profile_id', p_profile_id,
    'name', v_target_name,
    'access_role', p_access_role,
    'configured_at', now()
  );
end;
$$;

-- Extend the existing store-access save atomically so Owner/Admin editors can
-- maintain the sole server-selected destination for future PIN reset emails.
create or replace function public.staff_save_store_access(
  actor_id uuid,
  employee_id uuid,
  employee_name text,
  employee_personal_email text,
  contract_end date,
  access_level text,
  venues text[],
  new_pin text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personal_email text := nullif(lower(btrim(coalesce(employee_personal_email, ''))), '');
  v_target_id uuid;
begin
  if v_personal_email is not null and length(v_personal_email) > 254 then
    raise exception 'Email is too long.';
  end if;
  if v_personal_email is not null
     and v_personal_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Enter a valid email or leave it blank.';
  end if;

  -- The established function enforces service-role invocation, current
  -- Owner/Admin identity, active-employee/PIN rules, and venue validity.
  v_target_id := public.staff_save_store_access(
    actor_id,
    employee_id,
    employee_name,
    contract_end,
    access_level,
    venues,
    new_pin
  );

  update public.staff_employee_profiles
  set personal_email = v_personal_email,
      updated_at = now()
  where profile_id = v_target_id;

  insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, new_value)
  values (
    actor_id,
    'staff_personal_email_saved',
    'staff_employee_profiles',
    v_target_id,
    jsonb_build_object('personal_email_configured', v_personal_email is not null)
  );

  return v_target_id;
end;
$$;

update private.staff_kiosk_operator_sessions
set revoked_at = now(), revoked_reason = 'recoverable_pin_retired'
where revoked_at is null;

update public.staff_employee_profiles
set kiosk_pin_configured_at = null,
    updated_at = now()
where kiosk_pin_configured_at is not null;

delete from private.staff_kiosk_pin_credentials;

drop function if exists public.staff_kiosk_reveal_pin(uuid, uuid, text, uuid);

alter table private.staff_kiosk_pin_credentials
  drop column if exists pin_secret_id;

delete from vault.secrets as secret
where secret.id in (select pin_secret_id from retired_staff_kiosk_pin_secrets);

revoke all on function public.staff_kiosk_configure_pin(uuid, uuid, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.staff_kiosk_configure_pin(uuid, uuid, text, uuid, text, text)
  to service_role;

revoke all on function public.staff_save_store_access(uuid, uuid, text, text, date, text, text[], text)
  from public, anon, authenticated;
grant execute on function public.staff_save_store_access(uuid, uuid, text, text, date, text, text[], text)
  to service_role;

notify pgrst, 'reload schema';

commit;
