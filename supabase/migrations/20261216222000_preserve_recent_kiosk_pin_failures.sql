-- Keep active kiosk sessions and successful unlock behavior unchanged.
-- Count unresolved recent failures independently of successful unlocks.
do $migration$
declare
  definition text := pg_get_functiondef('public.staff_kiosk_verify_pin(uuid,text,text,text)'::regprocedure);
  old_counter constant text := $old$    v_next_attempts := v_attempt.failed_attempts + 1;$old$;
  new_counter constant text := $new$    v_next_attempts := case
      when v_attempt.updated_at <= now() - interval '15 minutes' then 1
      else v_attempt.failed_attempts + 1
    end;$new$;
  success_reset constant text := $reset$  update private.staff_kiosk_pin_attempts
  set failed_attempts = 0, locked_until = null, updated_at = now()
  where auth_user_id = p_actor_user_id and user_agent_hash = v_attempt_hash;$reset$;
begin
  if (length(definition) - length(replace(definition, old_counter, ''))) <> length(old_counter)
      or (length(definition) - length(replace(definition, success_reset, ''))) <> length(success_reset) then
    raise exception 'Kiosk attempt policy changed; review the current function before migration.';
  end if;
  execute replace(replace(definition, old_counter, new_counter), success_reset, '');
end;
$migration$;
