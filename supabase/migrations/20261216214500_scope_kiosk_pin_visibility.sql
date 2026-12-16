-- Keep Employee Access readable without exposing manager credentials to cashiers.
create or replace function public.staff_kiosk_reveal_pin(
  p_actor_user_id uuid,
  p_actor_profile_id uuid,
  p_operator_token_hash text,
  p_profile_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, vault
as $$
declare
  v_actor_email text;
  v_actor_role text;
  v_actor_rank integer;
  v_pin text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Service role required.';
  end if;

  select lower(users.email), profiles.role
  into v_actor_email, v_actor_role
  from auth.users as users
  left join public.profiles as profiles
    on profiles.id = users.id
   and profiles.deleted_at is null
  where users.id = p_actor_user_id;

  if v_actor_email is null or v_actor_email = 'contact@vre-vietnam.com' then
    raise exception 'An individual staff account is required.';
  end if;
  if p_actor_profile_id is distinct from p_actor_user_id then
    raise exception 'The PIN viewer identity is invalid.';
  end if;

  v_actor_rank := public.staff_role_rank(v_actor_role, v_actor_email);
  if v_actor_rank < 100 and (v_actor_rank < 20 or lower(btrim(coalesce(v_actor_role, ''))) <> 'cashier') then
    raise exception 'Owner, Admin, or Office Staff access required.';
  end if;

  select decrypted.decrypted_secret
  into v_pin
  from private.staff_kiosk_pin_credentials as credential
  join public.staff_employee_profiles as employee on employee.profile_id = credential.profile_id
  join vault.decrypted_secrets as decrypted on decrypted.id = credential.pin_secret_id
  where credential.profile_id = p_profile_id
    and employee.active = true
    and employee.deleted_at is null
    and (v_actor_rank >= 100 or (
      credential.access_role = 'staff'
      and employee.kiosk_access_role = 'staff'
      and employee.kiosk_manager_access_granted is false
    ));

  if v_pin is null then
    return jsonb_build_object('available', false);
  end if;

  insert into public.audit_logs (
    actor_user_id, auth_user_id, operator_role, action, entity_type, entity_id
  ) values (
    p_actor_user_id, p_actor_user_id,
    case
      when v_actor_rank >= 120 then 'owner'
      when v_actor_rank >= 100 then 'admin'
      else 'cashier'
    end,
    'kiosk_pin_revealed', 'staff_employee_profiles', p_profile_id
  );

  return jsonb_build_object('available', true, 'pin', v_pin);
end;
$$;
